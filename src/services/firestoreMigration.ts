import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  app,
  safeStorage,
  zeroUserFinancialData,
  seedInitialUserData,
  InitialUserDataPayload,
} from './firebase';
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
} from '../types';
import { INITIAL_NOTIFICATION_SETTINGS } from '../data/initialData';

import type { Firestore } from 'firebase/firestore';

let cachedLegacyFirestore: Firestore | null = null;
function getLegacyFirestore(): Firestore {
  if (!cachedLegacyFirestore) {
    cachedLegacyFirestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
  return cachedLegacyFirestore;
}

const DEFAULT_DEMO_ACCOUNT_IDS = new Set(['acc_itau', 'acc_nubank', 'acc_bb', 'acc_inter']);
const DEFAULT_DEMO_CARD_IDS = new Set(['card_itau_black', 'card_nubank_uv', 'card_bb_visa']);

function normalizeFirestoreValue(val: any): any {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object') {
    if (typeof val.toDate === 'function') {
      try {
        return val.toDate().toISOString();
      } catch {
        return new Date().toISOString();
      }
    }
    if (Array.isArray(val)) {
      return val.map(normalizeFirestoreValue);
    }
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      cleaned[k] = normalizeFirestoreValue(v);
    }
    return cleaned;
  }
  return val;
}

async function readLegacySubcollection<T>(userId: string, subName: string): Promise<T[]> {
  try {
    const snap = await getDocs(collection(getLegacyFirestore(), 'users', userId, subName));
    return snap.docs.map((d) => {
      const raw = normalizeFirestoreValue(d.data());
      return { ...raw, id: raw?.id || d.id } as T;
    });
  } catch (err) {
    console.warn(`Could not read legacy Firestore collection users/${userId}/${subName}:`, err);
    return [];
  }
}

async function readLegacyNotificationSettings(userId: string): Promise<NotificationSettings | null> {
  try {
    const snap = await getDoc(doc(getLegacyFirestore(), 'users', userId, 'settings', 'notifications'));
    if (!snap.exists()) return null;
    return normalizeFirestoreValue(snap.data()) as NotificationSettings;
  } catch {
    return null;
  }
}

export function isCloudSqlStillDefaultSeed(
  accounts: BankAccount[],
  cards: CreditCard[]
): boolean {
  const accountsAreDefault =
    accounts.length === 0 ||
    (accounts.length <= DEFAULT_DEMO_ACCOUNT_IDS.size &&
      accounts.every((a) => DEFAULT_DEMO_ACCOUNT_IDS.has(a.id)));
  const cardsAreDefault =
    cards.length === 0 ||
    (cards.length <= DEFAULT_DEMO_CARD_IDS.size &&
      cards.every((c) => DEFAULT_DEMO_CARD_IDS.has(c.id)));
  return accountsAreDefault && cardsAreDefault;
}

export interface LegacyFirestoreImportSummary {
  imported: boolean;
  totalRecords: number;
  counts: {
    accounts: number;
    bankTransactions: number;
    cards: number;
    cardTransactions: number;
    debts: number;
    investments: number;
    investmentTransactions: number;
    futurePayments: number;
    categories: number;
  };
  message: string;
}

export async function importUserDataFromLegacyFirestore(
  userId: string,
  options: { replaceExisting?: boolean } = { replaceExisting: true }
): Promise<LegacyFirestoreImportSummary> {
  if (!userId) {
    throw new Error('Usuário não autenticado para importar dados do Firestore.');
  }

  const [
    accounts,
    bankTransactions,
    cards,
    cardTransactions,
    debts,
    investments,
    investmentTransactions,
    futurePayments,
    openFinanceConnections,
    categories,
    notificationLogs,
    notificationSettings,
  ] = await Promise.all([
    readLegacySubcollection<BankAccount>(userId, 'accounts'),
    readLegacySubcollection<BankTransaction>(userId, 'bankTransactions'),
    readLegacySubcollection<CreditCard>(userId, 'cards'),
    readLegacySubcollection<CardTransaction>(userId, 'cardTransactions'),
    readLegacySubcollection<Debt>(userId, 'debts'),
    readLegacySubcollection<Investment>(userId, 'investments'),
    readLegacySubcollection<InvestmentTransaction>(userId, 'investmentTransactions'),
    readLegacySubcollection<FuturePayment>(userId, 'futurePayments'),
    readLegacySubcollection<OpenFinanceConnection>(userId, 'openFinanceConnections'),
    readLegacySubcollection<CategoryItem>(userId, 'categories'),
    readLegacySubcollection<NotificationLog>(userId, 'notificationLogs'),
    readLegacyNotificationSettings(userId),
  ]);

  const counts = {
    accounts: accounts.length,
    bankTransactions: bankTransactions.length,
    cards: cards.length,
    cardTransactions: cardTransactions.length,
    debts: debts.length,
    investments: investments.length,
    investmentTransactions: investmentTransactions.length,
    futurePayments: futurePayments.length,
    categories: categories.length,
  };

  const totalFinancialRecords =
    counts.accounts +
    counts.bankTransactions +
    counts.cards +
    counts.cardTransactions +
    counts.debts +
    counts.investments +
    counts.investmentTransactions +
    counts.futurePayments;

  if (totalFinancialRecords === 0) {
    return {
      imported: false,
      totalRecords: 0,
      counts,
      message:
        'Nenhum registro financeiro anterior foi encontrado no Firebase Firestore para esta conta Google.',
    };
  }

  // Clear demo seed rows first so default sample records do not mix with real Firestore records
  if (options.replaceExisting !== false) {
    await zeroUserFinancialData(userId);
  }

  const payload: InitialUserDataPayload = {
    accounts,
    bankTransactions,
    cards,
    cardTransactions,
    debts,
    investments,
    investmentTransactions,
    futurePayments,
    openFinanceConnections,
    categories,
    notificationSettings: notificationSettings || INITIAL_NOTIFICATION_SETTINGS,
    notificationLogs,
  };

  await seedInitialUserData(userId, payload);
  safeStorage.setItem(`finflow_firestore_migrated_${userId}`, new Date().toISOString());

  return {
    imported: true,
    totalRecords: totalFinancialRecords,
    counts,
    message: `Importação concluída: ${counts.accounts} conta(s), ${counts.cards} cartão(ões), ${counts.bankTransactions + counts.cardTransactions} lançamento(s), ${counts.debts} dívida(s) e ${counts.futurePayments} conta(s) a pagar/receber transferidos do Firebase para o Cloud SQL!`,
  };
}

export function hasCompletedLegacyFirestoreMigration(userId: string): boolean {
  return Boolean(safeStorage.getItem(`finflow_firestore_migrated_${userId}`));
}
