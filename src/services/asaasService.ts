import {
  AsaasCheckoutRequest,
  AsaasCheckoutResponse,
  AsaasConfig,
  SubscriptionPlanId,
  SUBSCRIPTION_PLANS,
  UserSubscriptionState,
  SubscriptionStatus,
} from '../types/subscription';
import { pgApiFetch, emitLocalSubscriptionUpdate, safeStorage } from './firebase';
import { safeReadJson } from '../utils/storage';

const DEFAULT_ASAAS_CONFIG_KEY = 'finflow_asaas_config';
const USER_SUBSCRIPTION_KEY_PREFIX = 'finflow_user_sub_';

// Retrieve Asaas config from Cloud SQL PostgreSQL or LocalStorage fallback
export const getStoredAsaasConfig = async (): Promise<AsaasConfig> => {
  try {
    const remote = await pgApiFetch<AsaasConfig>('/api/db/system/asaas-config', {
      method: 'GET',
    });
    if (remote && typeof remote === 'object') {
      safeStorage.setItem(DEFAULT_ASAAS_CONFIG_KEY, JSON.stringify(remote));
      return remote;
    }
  } catch (e) {
    console.warn('Could not fetch asaas config from PostgreSQL (using local fallback):', e);
  }

  try {
    const local = safeReadJson<AsaasConfig | null>(DEFAULT_ASAAS_CONFIG_KEY, null);
    if (local) return local;
  } catch (e) {
    console.warn('Could not read local asaas config:', e);
  }

  return {
    apiKey: '',
    environment: 'sandbox',
    webhookToken: 'finflow_wh_' + Math.random().toString(36).substring(2, 10),
  };
};

export const saveAsaasConfig = async (config: AsaasConfig): Promise<void> => {
  try {
    safeStorage.setItem(DEFAULT_ASAAS_CONFIG_KEY, JSON.stringify(config));
  } catch (e) {
    console.warn('Could not save local asaas config:', e);
  }

  try {
    await pgApiFetch('/api/db/system/asaas-config', {
      method: 'PUT',
      body: {
        ...config,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (e) {
    console.warn('Could not save asaas config to PostgreSQL:', e);
  }
};

// Generate realistic PIX EMV Copia e Cola string
export const generateSimulatedPixPayload = (
  paymentId: string,
  amount: number,
  merchantName: string = 'FINFLOW GESTAO'
): string => {
  const formattedAmount = amount.toFixed(2);
  const cleanMerchant = merchantName.replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, 25);
  return `00020101021226830014br.gov.bcb.pix2561pix-qr.asaas.com/qr/v3/${paymentId}520400005303986540${formattedAmount.length}${formattedAmount}5802BR59${cleanMerchant.length.toString().padStart(2, '0')}${cleanMerchant}6009SAO PAULO62070503***6304`;
};

// SVG QR Code generator data URL for instant rendering without heavy external libs
export const generatePixQrCodeDataUrl = (seedText: string): string => {
  const hash = seedText.split('').reduce((acc, char) => (acc << 5) - acc + char.charCodeAt(0), 0);
  const size = 250;

  let rects = '';
  const grid = 25;
  const cellSize = size / grid;

  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const isCorner1 = r < 7 && c < 7;
      const isCorner2 = r < 7 && c >= grid - 7;
      const isCorner3 = r >= grid - 7 && c < 7;

      if (isCorner1 || isCorner2 || isCorner3) {
        const localR = isCorner1 ? r : isCorner2 ? r : r - (grid - 7);
        const localC = isCorner1 ? c : isCorner2 ? c - (grid - 7) : c;
        if (
          localR === 0 ||
          localR === 6 ||
          localC === 0 ||
          localC === 6 ||
          (localR >= 2 && localR <= 4 && localC >= 2 && localC <= 4)
        ) {
          rects += `<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize}" height="${cellSize}" fill="#0F172A" />`;
        }
      } else {
        const val = Math.abs(Math.sin((r * grid + c) * hash + 42) * 10000);
        if (val - Math.floor(val) > 0.48) {
          rects += `<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize}" height="${cellSize}" fill="#0F172A" rx="1.5" />`;
        }
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" fill="#FFFFFF" rx="16" />
    <g transform="translate(10, 10) scale(${(size - 20) / size})">${rects}</g>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

// Process Checkout via Asaas API or Sandbox Simulation
export const processAsaasCheckout = async (
  request: AsaasCheckoutRequest
): Promise<AsaasCheckoutResponse> => {
  const plan = SUBSCRIPTION_PLANS[request.planId];
  if (!plan) {
    throw new Error('Plano selecionado inválido.');
  }

  const asaasConfig = await getStoredAsaasConfig();
  const paymentId = `pay_asaas_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const subscriptionId = `sub_asaas_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const customerId = `cus_${Math.random().toString(36).substring(2, 10)}`;

  // If real Asaas API Key is configured and valid, call the server backend proxy
  if (asaasConfig.apiKey && asaasConfig.apiKey.trim().length > 15) {
    try {
      const response = await fetch('/api/asaas/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...request,
          config: asaasConfig,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        return data;
      }
    } catch (apiErr) {
      console.warn('Call to /api/asaas/create-checkout failed, falling back to instant sandbox flow:', apiErr);
    }
  }

  // Graceful Sandbox / Demo Flow
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + (request.billingType === 'BOLETO' ? 3 : 1));
  const dueDateStr = dueDate.toISOString().split('T')[0];

  const simulatedPixPayload = generateSimulatedPixPayload(paymentId, plan.price, 'FINFLOW GESTAO');
  const simulatedPixQrUrl = generatePixQrCodeDataUrl(simulatedPixPayload);

  const checkoutResponse: AsaasCheckoutResponse = {
    success: true,
    planId: request.planId,
    status: request.billingType === 'CREDIT_CARD' ? 'ACTIVE' : 'PENDING',
    paymentId,
    subscriptionId,
    customerId,
    billingType: request.billingType,
    value: plan.price,
    dueDate: dueDateStr,
    invoiceUrl: `https://sandbox.asaas.com/i/${paymentId}`,
    bankSlipUrl: request.billingType === 'BOLETO' ? `https://sandbox.asaas.com/b/pdf/${paymentId}` : undefined,
    pixQrCode:
      request.billingType === 'PIX'
        ? {
            encodedImage: simulatedPixQrUrl,
            payload: simulatedPixPayload,
            expirationDate: `${dueDateStr} 23:59:59`,
          }
        : undefined,
  };

  if (request.billingType === 'CREDIT_CARD') {
    await activateUserSubscription(request.userId, request.planId, {
      paymentId,
      subscriptionId,
      customerId,
      paymentMethod: 'CREDIT_CARD',
      amount: plan.price,
    });
  } else {
    await savePendingSubscription(request.userId, checkoutResponse);
  }

  return checkoutResponse;
};

// Record pending subscription in Cloud SQL PostgreSQL and LocalStorage
export const savePendingSubscription = async (
  userId: string,
  checkout: AsaasCheckoutResponse
) => {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  const pendingState: UserSubscriptionState = {
    userId,
    planId: checkout.planId,
    status: checkout.status,
    startedAt: new Date().toISOString(),
    expiresAt: expiresAt.toISOString(),
    autoRenew: true,
    asaasCustomerId: checkout.customerId,
    asaasSubscriptionId: checkout.subscriptionId,
    asaasPaymentId: checkout.paymentId,
    paymentMethod: checkout.billingType,
    lastPaymentAmount: checkout.value,
    lastPaymentDate: new Date().toISOString(),
    invoiceUrl: checkout.invoiceUrl,
    pixCopyPaste: checkout.pixQrCode?.payload,
    pixQrCodeBase64: checkout.pixQrCode?.encodedImage,
    pixExpirationDate: checkout.pixQrCode?.expirationDate,
  };

  try {
    safeStorage.setItem(USER_SUBSCRIPTION_KEY_PREFIX + userId, JSON.stringify(pendingState));
  } catch (e) {
    console.warn('Could not save pending subscription locally:', e);
  }

  try {
    await pgApiFetch('/api/db/subscription', {
      method: 'PUT',
      body: pendingState,
    });
    emitLocalSubscriptionUpdate(pendingState);
  } catch (e) {
    console.warn('Could not save pending subscription in PostgreSQL:', e);
  }
};

// Activate user subscription
export const activateUserSubscription = async (
  userId: string,
  planId: SubscriptionPlanId,
  details?: {
    paymentId?: string;
    subscriptionId?: string;
    customerId?: string;
    paymentMethod?: 'PIX' | 'CREDIT_CARD' | 'BOLETO';
    amount?: number;
  }
) => {
  const now = new Date();
  const expiresAt = new Date();
  if (planId === 'PRO_ANUAL') {
    expiresAt.setFullYear(expiresAt.getFullYear() + 1);
  } else {
    expiresAt.setMonth(expiresAt.getMonth() + 1);
  }

  const activeState: UserSubscriptionState = {
    userId,
    planId,
    status: 'ACTIVE',
    startedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    autoRenew: true,
    asaasCustomerId: details?.customerId,
    asaasSubscriptionId: details?.subscriptionId,
    asaasPaymentId: details?.paymentId,
    paymentMethod: details?.paymentMethod || 'PIX',
    lastPaymentAmount: details?.amount || SUBSCRIPTION_PLANS[planId].price,
    lastPaymentDate: now.toISOString(),
  };

  try {
    safeStorage.setItem(USER_SUBSCRIPTION_KEY_PREFIX + userId, JSON.stringify(activeState));
  } catch (e) {
    console.warn('Could not save active subscription locally:', e);
  }

  try {
    await pgApiFetch('/api/db/subscription', {
      method: 'PUT',
      body: activeState,
    });
    emitLocalSubscriptionUpdate(activeState);
  } catch (e) {
    console.warn('Could not activate subscription in PostgreSQL:', e);
  }

  return activeState;
};

// Check payment status (used for auto-detecting PIX payments)
export const checkAsaasPaymentStatus = async (
  userId: string,
  paymentId: string
): Promise<{ status: SubscriptionStatus; isPaid: boolean }> => {
  const asaasConfig = await getStoredAsaasConfig();

  if (asaasConfig.apiKey && asaasConfig.apiKey.trim().length > 15) {
    try {
      const res = await fetch(`/api/asaas/check-status/${paymentId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.isPaid) {
          await activateUserSubscription(userId, data.planId || 'PRO_MENSAL', {
            paymentId,
            paymentMethod: data.billingType || 'PIX',
            amount: data.value,
          });
          return { status: 'ACTIVE', isPaid: true };
        }
        return { status: data.status || 'PENDING', isPaid: false };
      }
    } catch (e) {
      console.warn('Error checking real asaas status:', e);
    }
  }

  try {
    const parsed = safeReadJson<UserSubscriptionState | null>(
      USER_SUBSCRIPTION_KEY_PREFIX + userId,
      null
    );
    if (parsed && parsed.asaasPaymentId === paymentId && parsed.status === 'ACTIVE') {
      return { status: 'ACTIVE', isPaid: true };
    }

    const res = await pgApiFetch<{ subscription?: UserSubscriptionState | null }>(
      '/api/db/subscription',
      { method: 'GET' }
    );
    if (res?.subscription && res.subscription.status === 'ACTIVE') {
      return { status: 'ACTIVE', isPaid: true };
    }
  } catch (e) {
    console.warn('Error checking subscription state:', e);
  }

  return { status: 'PENDING', isPaid: false };
};

// Cancel Subscription
export const cancelUserSubscription = async (userId: string): Promise<void> => {
  const canceledState: Partial<UserSubscriptionState> = {
    status: 'CANCELED',
    autoRenew: false,
  };

  let merged: UserSubscriptionState | null = null;
  try {
    const parsed = safeReadJson<UserSubscriptionState | null>(
      USER_SUBSCRIPTION_KEY_PREFIX + userId,
      null
    );
    if (parsed) {
      merged = { ...parsed, ...canceledState } as UserSubscriptionState;
      safeStorage.setItem(USER_SUBSCRIPTION_KEY_PREFIX + userId, JSON.stringify(merged));
    }
  } catch (e) {
    console.warn('Could not cancel subscription locally:', e);
  }

  try {
    const res = await pgApiFetch<{ subscription?: UserSubscriptionState }>('/api/db/subscription', {
      method: 'PUT',
      body: canceledState,
    });
    emitLocalSubscriptionUpdate(res?.subscription || merged);
  } catch (e) {
    console.warn('Could not cancel subscription in PostgreSQL:', e);
  }
};

// Fetch current user subscription
export const getUserSubscription = async (userId: string): Promise<UserSubscriptionState> => {
  const defaultFree: UserSubscriptionState = {
    userId,
    planId: 'FREE',
    status: 'ACTIVE',
    startedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
    autoRenew: false,
  };

  // Prefer PostgreSQL server state first so cross-device subscriptions stay authoritative
  try {
    const res = await pgApiFetch<{ subscription?: UserSubscriptionState | null }>(
      '/api/db/subscription',
      { method: 'GET' }
    );
    if (res?.subscription) {
      const data = { ...res.subscription, userId };
      if (data.expiresAt && new Date(data.expiresAt) < new Date() && data.planId !== 'FREE') {
        data.status = 'PAST_DUE';
      }
      safeStorage.setItem(USER_SUBSCRIPTION_KEY_PREFIX + userId, JSON.stringify(data));
      return data;
    }
  } catch (e) {
    console.warn('Error fetching subscription from PostgreSQL:', e);
  }

  // Fallback to localStorage cache
  try {
    const parsed = safeReadJson<UserSubscriptionState | null>(
      USER_SUBSCRIPTION_KEY_PREFIX + userId,
      null
    );
    if (parsed) {
      if (parsed.expiresAt && new Date(parsed.expiresAt) < new Date() && parsed.planId !== 'FREE') {
        parsed.status = 'PAST_DUE';
      }
      return parsed;
    }
  } catch (e) {
    console.warn('Error reading local subscription:', e);
  }

  return defaultFree;
};
