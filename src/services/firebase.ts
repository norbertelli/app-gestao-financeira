import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
  setPersistence,
  browserLocalPersistence,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BankAccount,
  BankTransaction,
  CreditCard,
  CardTransaction,
  Debt,
  Investment,
  InvestmentTransaction,
  FuturePayment,
  OpenFinanceConnection,
  CategoryItem,
  NotificationSettings,
  NotificationLog,
  AuditLogItem,
} from '../types';
import { UserSubscriptionState } from '../types/subscription';

// ==========================================
// Safe Storage Wrapper (iframe-resilient)
// ==========================================
const memoryStorage = new Map<string, string>();

export const safeStorage = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Fallback to in-memory storage if third-party storage is blocked
    }
    return memoryStorage.has(key) ? memoryStorage.get(key)! : null;
  },
  setItem: (key: string, value: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
        return;
      }
    } catch {
      // Fallback to in-memory storage
    }
    memoryStorage.set(key, value);
  },
  removeItem: (key: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
    memoryStorage.delete(key);
  },
};

// ==========================================
// Firebase App & Auth Initialization
// (Data persistence is powered by Cloud SQL PostgreSQL via /api/db/*)
// ==========================================
export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Could not enforce browserLocalPersistence:', err);
});

export const DEFAULT_ADMIN_SUPPORT_PHONE = '5511932058703';

// ==========================================
// In-Memory Local Session (PostgreSQL Email/Password Auth)
// Stored strictly in JS memory — never persisted to localStorage/sessionStorage
// ==========================================
interface LocalAuthProfile {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
  phone?: string | null;
  role?: string;
}

interface LocalAuthSession {
  token: string;
  user: User;
}

let localAuthSession: LocalAuthSession | null = null;
const localAuthListeners = new Set<(user: User | null) => void>();

function createLocalUserObject(profile: LocalAuthProfile, token: string): User {
  const email = profile.email || '';
  const displayName = profile.displayName || email.split('@')[0] || 'Usuário FinFlow';
  const photoURL = profile.photoURL || null;
  const phoneNumber = profile.phone || null;

  return {
    uid: profile.uid,
    email,
    displayName,
    photoURL,
    phoneNumber,
    emailVerified: true,
    isAnonymous: false,
    providerId: 'password',
    tenantId: null,
    refreshToken: '',
    metadata: {},
    providerData: [
      {
        providerId: 'password',
        uid: email || profile.uid,
        displayName,
        email,
        phoneNumber,
        photoURL,
      },
    ],
    delete: async () => {},
    getIdToken: async () => token,
    getIdTokenResult: async () => ({
      token,
      authTime: new Date().toISOString(),
      issuedAtTime: new Date().toISOString(),
      expirationTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      signInProvider: 'password',
      signInSecondFactor: null,
      claims: { role: profile.role || 'user' },
    }),
    reload: async () => {},
    toJSON: () => ({
      uid: profile.uid,
      email,
      displayName,
      photoURL,
      phoneNumber,
    }),
  } as unknown as User;
}

function notifyLocalAuthListeners(activeUser: User | null) {
  localAuthListeners.forEach((cb) => {
    try {
      cb(activeUser);
    } catch (err) {
      console.error('Error in auth state listener:', err);
    }
  });
}

function setLocalAuthSession(session: LocalAuthSession | null) {
  const prevUid = localAuthSession?.user.uid || null;
  const nextUid = session?.user.uid || null;
  localAuthSession = session;
  if (prevUid !== nextUid) {
    resetLocalStore();
  }
  notifyLocalAuthListeners(session?.user || auth.currentUser || null);
}

export function getActiveAuthUser(): User | null {
  return localAuthSession?.user || auth.currentUser || null;
}

// ==========================================
// Authenticated Cloud SQL PostgreSQL Fetch Helper
// ==========================================
export async function pgApiFetch<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, skipAuth = false } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!skipAuth) {
    let token: string | null = localAuthSession?.token || null;
    if (!token) {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Usuário não autenticado. Faça login novamente.');
      }
      token = await currentUser.getIdToken();
    }
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed: any = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }

  if (!response.ok) {
    const errorMsg =
      parsed?.error || parsed?.message || `Erro HTTP ${response.status} em ${path}`;
    const err: any = new Error(errorMsg);
    if (parsed?.code) err.code = parsed.code;
    throw err;
  }

  return parsed as T;
}

// ==========================================
// Connection Health Check
// ==========================================
export const testConnection = async (): Promise<boolean> => {
  try {
    const res = await fetch('/api/health');
    return res.ok;
  } catch (err) {
    console.warn('API health check failed:', err);
    return false;
  }
};

// ==========================================
// Authentication Helpers
// ==========================================
export const loginWithGoogle = async (): Promise<User> => {
  const result = await signInWithPopup(auth, googleProvider);
  localAuthSession = null;
  return result.user;
};

export const loginWithEmail = async (email: string, password: string): Promise<User> => {
  const cleanEmail = email.trim().toLowerCase();
  const data = await pgApiFetch<{ token: string; user: LocalAuthProfile }>('/api/auth/login', {
    method: 'POST',
    skipAuth: true,
    body: { email: cleanEmail, password },
  });

  if (!data?.token || !data?.user?.uid) {
    throw new Error('Resposta inválida do servidor ao realizar login.');
  }

  const localUser = createLocalUserObject(data.user, data.token);
  setLocalAuthSession({ token: data.token, user: localUser });
  return localUser;
};

export const registerWithEmail = async (
  email: string,
  password: string,
  displayName?: string,
  phone?: string
): Promise<User> => {
  const cleanEmail = email.trim().toLowerCase();
  const data = await pgApiFetch<{ token: string; user: LocalAuthProfile }>('/api/auth/register', {
    method: 'POST',
    skipAuth: true,
    body: {
      email: cleanEmail,
      password,
      displayName: displayName?.trim() || undefined,
      phone: phone?.trim() || undefined,
    },
  });

  if (!data?.token || !data?.user?.uid) {
    throw new Error('Resposta inválida do servidor ao criar conta.');
  }

  const localUser = createLocalUserObject(data.user, data.token);
  setLocalAuthSession({ token: data.token, user: localUser });
  return localUser;
};

export const loginAsAdmin = async (email?: string, password?: string): Promise<User> => {
  if (!email || !email.trim() || !password) {
    throw new Error('Informe o e-mail e a senha administrativa para entrar.');
  }
  return loginWithEmail(email, password);
};

export const logoutUser = async (): Promise<void> => {
  localAuthSession = null;
  resetLocalStore();
  notifyLocalAuthListeners(null);
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('Firebase signOut warning:', err);
  }
};

export const onAuthChange = (callback: (user: User | null) => void) => {
  localAuthListeners.add(callback);

  const unsubscribeFirebase = onAuthStateChanged(auth, (firebaseUser) => {
    if (firebaseUser) {
      localAuthSession = null;
      callback(firebaseUser);
      return;
    }

    // Do not wipe out an active in-memory PostgreSQL email/password session when Firebase emits null
    if (localAuthSession?.user) {
      callback(localAuthSession.user);
      return;
    }

    resetLocalStore();
    callback(null);
  });

  return () => {
    localAuthListeners.delete(callback);
    unsubscribeFirebase();
  };
};

export const sendResetPasswordEmail = async (email: string): Promise<void> => {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Informe um e-mail válido para recuperação de senha.');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
};

export const changeUserPassword = async (newPassword: string): Promise<void> => {
  const activeUser = getActiveAuthUser();
  if (!activeUser) {
    throw new Error('Nenhum usuário autenticado no momento.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
  }

  // Persist password hash securely in Cloud SQL PostgreSQL (supports both email/password & Google users)
  await pgApiFetch('/api/auth/password', {
    method: 'PUT',
    body: { newPassword },
  });

  // Best-effort sync if user also has a Firebase password credential
  if (auth.currentUser) {
    const hasPasswordProvider = (auth.currentUser.providerData || []).some(
      (p) => p?.providerId === 'password'
    );
    if (hasPasswordProvider) {
      try {
        await updatePassword(auth.currentUser, newPassword);
      } catch (err) {
        console.warn('Could not mirror password update to Firebase Auth:', err);
      }
    }
  }
};

export const saveUserProfile = async (
  user: User,
  _role?: string,
  phone?: string
): Promise<{
  uid?: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  phone?: string;
  role?: string;
} | null> => {
  if (!user?.uid) return null;
  try {
    const res = await pgApiFetch<{ profile?: any }>('/api/db/profile', {
      method: 'PUT',
      body: {
        displayName: user.displayName || user.email?.split('@')[0] || 'Usuário',
        photoURL: user.photoURL || undefined,
        phone: phone || undefined,
      },
    });
    return res?.profile || null;
  } catch (err) {
    console.warn('Could not sync user profile with PostgreSQL:', err);
    return null;
  }
};

// ==========================================
// System Settings (Admin WhatsApp Support)
// ==========================================
export const getAdminSupportPhone = async (): Promise<string> => {
  try {
    const res = await pgApiFetch<{ phone?: string }>('/api/db/system/admin-support', {
      method: 'GET',
      skipAuth: true,
    });
    if (res?.phone) {
      safeStorage.setItem('finflow_admin_support_phone', res.phone);
      return res.phone;
    }
  } catch (err) {
    console.warn('Could not fetch admin support phone from API:', err);
  }
  return safeStorage.getItem('finflow_admin_support_phone') || DEFAULT_ADMIN_SUPPORT_PHONE;
};

export const saveAdminSupportPhone = async (phone: string): Promise<void> => {
  const cleanPhone = phone.replace(/\D/g, '');
  safeStorage.setItem('finflow_admin_support_phone', cleanPhone);
  await pgApiFetch('/api/db/system/admin-support', {
    method: 'PUT',
    body: { phone: cleanPhone },
  });
};

// ==========================================
// Reactive In-Memory Store Backed by Cloud SQL PostgreSQL
// ==========================================
export type StoreCollectionKey =
  | 'accounts'
  | 'bankTransactions'
  | 'cards'
  | 'cardTransactions'
  | 'debts'
  | 'investments'
  | 'investmentTransactions'
  | 'futurePayments'
  | 'openFinanceConnections'
  | 'categories'
  | 'notificationLogs'
  | 'auditLogs';

interface StoreState {
  userUid: string | null;
  loaded: boolean;
  loadingPromise: Promise<void> | null;
  accounts: BankAccount[];
  bankTransactions: BankTransaction[];
  cards: CreditCard[];
  cardTransactions: CardTransaction[];
  debts: Debt[];
  investments: Investment[];
  investmentTransactions: InvestmentTransaction[];
  futurePayments: FuturePayment[];
  openFinanceConnections: OpenFinanceConnection[];
  categories: CategoryItem[];
  notificationSettings: NotificationSettings | null;
  notificationLogs: NotificationLog[];
  auditLogs: AuditLogItem[];
  subscription: UserSubscriptionState | null;
}

const createEmptyStoreState = (): StoreState => ({
  userUid: null,
  loaded: false,
  loadingPromise: null,
  accounts: [],
  bankTransactions: [],
  cards: [],
  cardTransactions: [],
  debts: [],
  investments: [],
  investmentTransactions: [],
  futurePayments: [],
  openFinanceConnections: [],
  categories: [],
  notificationSettings: null,
  notificationLogs: [],
  auditLogs: [],
  subscription: null,
});

let storeState: StoreState = createEmptyStoreState();

type ListenerKey = StoreCollectionKey | 'notificationSettings' | 'subscription';
const listeners: Record<ListenerKey, Set<(data: any) => void>> = {
  accounts: new Set(),
  bankTransactions: new Set(),
  cards: new Set(),
  cardTransactions: new Set(),
  debts: new Set(),
  investments: new Set(),
  investmentTransactions: new Set(),
  futurePayments: new Set(),
  openFinanceConnections: new Set(),
  categories: new Set(),
  notificationLogs: new Set(),
  auditLogs: new Set(),
  notificationSettings: new Set(),
  subscription: new Set(),
};

function notifyKey(key: ListenerKey) {
  const payload = storeState[key];
  listeners[key].forEach((cb) => {
    try {
      cb(payload);
    } catch (err) {
      console.error(`Error in reactive listener for ${key}:`, err);
    }
  });
}

function notifyAll() {
  (Object.keys(listeners) as ListenerKey[]).forEach((key) => notifyKey(key));
}

function resetLocalStore() {
  storeState = createEmptyStoreState();
}

export async function refreshBootstrapData(userId: string, force = false): Promise<void> {
  if (!userId) return;

  if (storeState.userUid === userId && storeState.loaded && !force) {
    return;
  }

  if (storeState.userUid === userId && storeState.loadingPromise && !force) {
    return storeState.loadingPromise;
  }

  if (storeState.userUid !== userId) {
    storeState = createEmptyStoreState();
    storeState.userUid = userId;
  }

  const promise = (async () => {
    try {
      const data = await pgApiFetch<any>('/api/db/bootstrap', { method: 'GET' });
      if (storeState.userUid !== userId) return;

      storeState.accounts = Array.isArray(data?.accounts) ? data.accounts : [];
      storeState.bankTransactions = Array.isArray(data?.bankTransactions) ? data.bankTransactions : [];
      storeState.cards = Array.isArray(data?.cards) ? data.cards : [];
      storeState.cardTransactions = Array.isArray(data?.cardTransactions) ? data.cardTransactions : [];
      storeState.debts = Array.isArray(data?.debts) ? data.debts : [];
      storeState.investments = Array.isArray(data?.investments) ? data.investments : [];
      storeState.investmentTransactions = Array.isArray(data?.investmentTransactions)
        ? data.investmentTransactions
        : [];
      storeState.futurePayments = Array.isArray(data?.futurePayments) ? data.futurePayments : [];
      storeState.openFinanceConnections = Array.isArray(data?.openFinanceConnections)
        ? data.openFinanceConnections
        : [];
      storeState.categories = Array.isArray(data?.categories) ? data.categories : [];
      storeState.notificationSettings = data?.notificationSettings || null;
      storeState.notificationLogs = Array.isArray(data?.notificationLogs) ? data.notificationLogs : [];
      storeState.auditLogs = Array.isArray(data?.auditLogs) ? data.auditLogs : [];
      storeState.subscription = data?.subscription || null;
      storeState.loaded = true;
      notifyAll();
    } catch (err) {
      console.warn('Could not load PostgreSQL bootstrap data:', err);
    } finally {
      storeState.loadingPromise = null;
    }
  })();

  storeState.loadingPromise = promise;
  return promise;
}

function subscribeStoreKey<T>(
  userId: string,
  key: ListenerKey,
  callback: (data: T) => void
): () => void {
  listeners[key].add(callback);

  if (storeState.userUid === userId && storeState.loaded) {
    callback(storeState[key] as unknown as T);
  } else if (userId) {
    refreshBootstrapData(userId);
  }

  return () => {
    listeners[key].delete(callback);
  };
}

function updateLocalCollectionItem<T extends { id: string }>(
  col: StoreCollectionKey,
  item: T
) {
  // Never emit partial optimistic mutations before the full server state has loaded
  if (!storeState.loaded) return;
  const current = (storeState[col] as unknown as T[]) || [];
  const idx = current.findIndex((x) => x.id === item.id);
  if (idx >= 0) {
    const next = [...current];
    next[idx] = item;
    (storeState[col] as unknown as T[]) = next;
  } else {
    (storeState[col] as unknown as T[]) = [...current, item];
  }
  notifyKey(col);
}

function removeLocalCollectionItem(col: StoreCollectionKey, id: string) {
  if (!storeState.loaded) return;
  const current = (storeState[col] as unknown as Array<{ id: string }>) || [];
  (storeState[col] as unknown as Array<{ id: string }>) = current.filter((x) => x.id !== id);
  notifyKey(col);
}

export function emitLocalSubscriptionUpdate(sub: UserSubscriptionState | null) {
  storeState.subscription = sub;
  notifyKey('subscription');
}

export const subscribeUserSubscription = (
  userId: string,
  callback: (data: UserSubscriptionState | null) => void
) => subscribeStoreKey<UserSubscriptionState | null>(userId, 'subscription', callback);

async function saveCollectionDoc<T extends { id: string }>(
  userId: string,
  col: StoreCollectionKey,
  item: T
): Promise<void> {
  if (!userId || !item?.id) return;
  await pgApiFetch(`/api/db/collection/${col}`, {
    method: 'PUT',
    body: item,
  });
  updateLocalCollectionItem(col, item);
}

async function deleteCollectionDoc(
  userId: string,
  col: StoreCollectionKey,
  docId: string
): Promise<void> {
  if (!userId || !docId) return;
  await pgApiFetch(`/api/db/collection/${col}/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
  });
  removeLocalCollectionItem(col, docId);
}

async function saveCollectionBatch<T extends { id: string }>(
  userId: string,
  col: StoreCollectionKey,
  items: T[]
): Promise<void> {
  if (!userId || !Array.isArray(items) || items.length === 0) return;
  const CHUNK_SIZE = 500;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    await pgApiFetch(`/api/db/collection/${col}/batch`, {
      method: 'POST',
      body: { items: chunk },
    });
  }
  await refreshBootstrapData(userId, true);
}

// ==========================================
// Domain Subscriptions & CRUD Exports
// ==========================================

// Bank Accounts
export const subscribeBankAccounts = (
  userId: string,
  callback: (data: BankAccount[]) => void
) => subscribeStoreKey<BankAccount[]>(userId, 'accounts', callback);

export const saveBankAccountDoc = (userId: string, account: BankAccount) =>
  saveCollectionDoc(userId, 'accounts', account);

export const deleteBankAccountDoc = (userId: string, accountId: string) =>
  deleteCollectionDoc(userId, 'accounts', accountId);

// Bank Transactions
export const subscribeBankTransactions = (
  userId: string,
  callback: (data: BankTransaction[]) => void
) => subscribeStoreKey<BankTransaction[]>(userId, 'bankTransactions', callback);

export const saveBankTransactionDoc = (userId: string, tx: BankTransaction) =>
  saveCollectionDoc(userId, 'bankTransactions', tx);

export const deleteBankTransactionDoc = (userId: string, txId: string) =>
  deleteCollectionDoc(userId, 'bankTransactions', txId);

export const saveBankTransactionsBatch = (userId: string, txs: BankTransaction[]) =>
  saveCollectionBatch(userId, 'bankTransactions', txs);

// Credit Cards
export const subscribeCreditCards = (
  userId: string,
  callback: (data: CreditCard[]) => void
) => subscribeStoreKey<CreditCard[]>(userId, 'cards', callback);

export const saveCreditCardDoc = (userId: string, card: CreditCard) =>
  saveCollectionDoc(userId, 'cards', card);

export const deleteCreditCardDoc = (userId: string, cardId: string) =>
  deleteCollectionDoc(userId, 'cards', cardId);

// Card Transactions
export const subscribeCardTransactions = (
  userId: string,
  callback: (data: CardTransaction[]) => void
) => subscribeStoreKey<CardTransaction[]>(userId, 'cardTransactions', callback);

export const saveCardTransactionDoc = (userId: string, tx: CardTransaction) =>
  saveCollectionDoc(userId, 'cardTransactions', tx);

export const deleteCardTransactionDoc = (userId: string, txId: string) =>
  deleteCollectionDoc(userId, 'cardTransactions', txId);

export const saveCardTransactionsBatch = (userId: string, txs: CardTransaction[]) =>
  saveCollectionBatch(userId, 'cardTransactions', txs);

// Debts
export const subscribeDebts = (userId: string, callback: (data: Debt[]) => void) =>
  subscribeStoreKey<Debt[]>(userId, 'debts', callback);

export const saveDebtDoc = (userId: string, debt: Debt) =>
  saveCollectionDoc(userId, 'debts', debt);

export const deleteDebtDoc = (userId: string, debtId: string) =>
  deleteCollectionDoc(userId, 'debts', debtId);

// Investments
export const subscribeInvestments = (
  userId: string,
  callback: (data: Investment[]) => void
) => subscribeStoreKey<Investment[]>(userId, 'investments', callback);

export const saveInvestmentDoc = (userId: string, inv: Investment) =>
  saveCollectionDoc(userId, 'investments', inv);

export const deleteInvestmentDoc = (userId: string, invId: string) =>
  deleteCollectionDoc(userId, 'investments', invId);

// Investment Transactions
export const subscribeInvestmentTransactions = (
  userId: string,
  callback: (data: InvestmentTransaction[]) => void
) => subscribeStoreKey<InvestmentTransaction[]>(userId, 'investmentTransactions', callback);

export const saveInvestmentTransactionDoc = (
  userId: string,
  tx: InvestmentTransaction
) => saveCollectionDoc(userId, 'investmentTransactions', tx);

export const deleteInvestmentTransactionDoc = (userId: string, txId: string) =>
  deleteCollectionDoc(userId, 'investmentTransactions', txId);

// Future Payments
export const subscribeFuturePayments = (
  userId: string,
  callback: (data: FuturePayment[]) => void
) => subscribeStoreKey<FuturePayment[]>(userId, 'futurePayments', callback);

export const saveFuturePaymentDoc = (userId: string, pmt: FuturePayment) =>
  saveCollectionDoc(userId, 'futurePayments', pmt);

export const deleteFuturePaymentDoc = (userId: string, pmtId: string) =>
  deleteCollectionDoc(userId, 'futurePayments', pmtId);

// Open Finance Connections
export const subscribeOpenFinanceConnections = (
  userId: string,
  callback: (data: OpenFinanceConnection[]) => void
) => subscribeStoreKey<OpenFinanceConnection[]>(userId, 'openFinanceConnections', callback);

export const saveOpenFinanceConnectionDoc = (
  userId: string,
  conn: OpenFinanceConnection
) => saveCollectionDoc(userId, 'openFinanceConnections', conn);

export const deleteOpenFinanceConnectionDoc = (userId: string, connId: string) =>
  deleteCollectionDoc(userId, 'openFinanceConnections', connId);

// Categories
export const subscribeCategories = (
  userId: string,
  callback: (data: CategoryItem[]) => void
) => subscribeStoreKey<CategoryItem[]>(userId, 'categories', callback);

export const saveCategoryDoc = (userId: string, cat: CategoryItem) =>
  saveCollectionDoc(userId, 'categories', cat);

export const deleteCategoryDoc = (userId: string, catId: string) =>
  deleteCollectionDoc(userId, 'categories', catId);

// Notification Settings
export const subscribeNotificationSettings = (
  userId: string,
  callback: (data: NotificationSettings | null) => void
) => subscribeStoreKey<NotificationSettings | null>(userId, 'notificationSettings', callback);

export const saveNotificationSettingsDoc = async (
  userId: string,
  settings: NotificationSettings
): Promise<void> => {
  if (!userId) return;
  await pgApiFetch('/api/db/notification-settings', {
    method: 'PUT',
    body: settings,
  });
  storeState.notificationSettings = settings;
  notifyKey('notificationSettings');
};

// Notification Logs
export const subscribeNotificationLogs = (
  userId: string,
  callback: (data: NotificationLog[]) => void
) => subscribeStoreKey<NotificationLog[]>(userId, 'notificationLogs', callback);

export const saveNotificationLogDoc = (userId: string, log: NotificationLog) =>
  saveCollectionDoc(userId, 'notificationLogs', log);

// Audit Logs
export const subscribeAuditLogs = (
  userId: string,
  callback: (data: AuditLogItem[]) => void
) => subscribeStoreKey<AuditLogItem[]>(userId, 'auditLogs', callback);

export const saveAuditLogDoc = (userId: string, log: AuditLogItem) =>
  saveCollectionDoc(userId, 'auditLogs', log);

// ==========================================
// Scoped & Collection Clear Helpers
// ==========================================
export const clearUserTableCollection = async (
  userId: string,
  collectionName: StoreCollectionKey
): Promise<void> => {
  if (!userId) return;
  await pgApiFetch(`/api/db/collection/${collectionName}?confirm=all`, {
    method: 'DELETE',
  });
  if (storeState.loaded) {
    (storeState[collectionName] as any[]) = [];
    notifyKey(collectionName);
  }
};

export const clearAccountTransactions = async (
  userId: string,
  accountId: string
): Promise<void> => {
  if (!userId || !accountId) return;
  await pgApiFetch(`/api/db/accounts/${encodeURIComponent(accountId)}/transactions`, {
    method: 'DELETE',
  });
  if (storeState.loaded) {
    storeState.bankTransactions = storeState.bankTransactions.filter(
      (tx) => tx.accountId !== accountId
    );
    notifyKey('bankTransactions');
  }
};

export const clearCardTransactions = async (
  userId: string,
  cardId: string
): Promise<void> => {
  if (!userId || !cardId) return;
  await pgApiFetch(`/api/db/cards/${encodeURIComponent(cardId)}/transactions`, {
    method: 'DELETE',
  });
  if (storeState.loaded) {
    storeState.cardTransactions = storeState.cardTransactions.filter(
      (tx) => tx.cardId !== cardId
    );
    notifyKey('cardTransactions');
  }
};

export const clearInvestmentTransactions = async (
  userId: string,
  investmentId: string
): Promise<void> => {
  if (!userId || !investmentId) return;
  await pgApiFetch(`/api/db/investments/${encodeURIComponent(investmentId)}/transactions`, {
    method: 'DELETE',
  });
  if (storeState.loaded) {
    storeState.investmentTransactions = storeState.investmentTransactions.filter(
      (tx) => tx.investmentId !== investmentId
    );
    notifyKey('investmentTransactions');
  }
};

// ==========================================
// Seed, Zero & Stress Testing Helpers
// ==========================================
export interface InitialUserDataPayload {
  accounts: BankAccount[];
  bankTransactions: BankTransaction[];
  cards: CreditCard[];
  cardTransactions: CardTransaction[];
  debts: Debt[];
  investments: Investment[];
  investmentTransactions: InvestmentTransaction[];
  futurePayments: FuturePayment[];
  openFinanceConnections: OpenFinanceConnection[];
  categories: CategoryItem[];
  notificationSettings: NotificationSettings;
  notificationLogs: NotificationLog[];
}

export const seedInitialUserData = async (
  userId: string,
  initialData: InitialUserDataPayload,
  force = true
): Promise<void> => {
  if (!userId) return;
  await pgApiFetch('/api/db/seed', {
    method: 'POST',
    body: { initialData, force },
  });
  await refreshBootstrapData(userId, true);
};

export const checkAndSeedUserData = async (
  userId: string,
  initialData: InitialUserDataPayload
): Promise<void> => {
  if (!userId) return;
  try {
    await pgApiFetch('/api/db/seed', {
      method: 'POST',
      body: { initialData, force: false },
    });
  } catch (err) {
    console.warn('checkAndSeedUserData warning:', err);
  }
  await refreshBootstrapData(userId, true);
};

export const zeroUserFinancialData = async (
  userId: string,
  onProgress?: (collName: string, deletedCount: number) => void
): Promise<{ totalDeleted: number }> => {
  if (!userId) {
    throw new Error('ID de usuário obrigatório para zerar os dados.');
  }
  const result = await pgApiFetch<{ totalDeleted?: number }>('/api/db/zero', {
    method: 'POST',
    body: { targetUserId: userId },
  });
  const totalDeleted = typeof result?.totalDeleted === 'number' ? result.totalDeleted : 0;
  if (onProgress) {
    onProgress('all', totalDeleted);
  }
  if (getActiveAuthUser()?.uid === userId) {
    await refreshBootstrapData(userId, true);
  }
  return { totalDeleted };
};

export const insertMassiveStressData = async (
  userId: string,
  transactions: BankTransaction[],
  onProgress?: (progressPercent: number) => void
): Promise<{ success: boolean; durationMs: number; count: number }> => {
  const startTime = performance.now();
  const CHUNK_SIZE = 400;
  let inserted = 0;

  for (let i = 0; i < transactions.length; i += CHUNK_SIZE) {
    const chunk = transactions.slice(i, i + CHUNK_SIZE);
    await pgApiFetch('/api/db/collection/bankTransactions/batch', {
      method: 'POST',
      body: { items: chunk },
    });
    inserted += chunk.length;
    if (onProgress) {
      const pct = Math.min(100, Math.round((inserted / Math.max(1, transactions.length)) * 100));
      onProgress(pct);
    }
  }

  await refreshBootstrapData(userId, true);
  const durationMs = Math.round(performance.now() - startTime);
  return { success: true, durationMs, count: inserted };
};

export const clearStressTestDataFromFirestore = async (
  userId: string,
  onProgress?: (progressPercent: number) => void
): Promise<number> => {
  if (!userId) return 0;
  if (onProgress) onProgress(30);
  const res = await pgApiFetch<{ deletedCount?: number }>('/api/db/clear-stress', {
    method: 'POST',
  });
  if (onProgress) onProgress(100);
  await refreshBootstrapData(userId, true);
  return typeof res?.deletedCount === 'number' ? res.deletedCount : 0;
};
