import { pgApiFetch } from './firebase';
import { SubscriptionPlanId, SubscriptionStatus } from '../types/subscription';

export interface SubscriberUser {
  userId: string;
  displayName: string;
  email: string;
  phone?: string;
  role?: 'admin' | 'user';
  subscriptionPlan: SubscriptionPlanId;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt?: string;
  subscriptionUpdatedAt?: string;
  createdAt?: string;
  asaasCustomerId?: string;
  asaasPaymentId?: string;
  lastPaymentAmount?: number;
  paymentMethod?: string;
}

export const fetchAllSubscribers = async (): Promise<SubscriberUser[]> => {
  try {
    const res = await pgApiFetch<{ subscribers: SubscriberUser[] }>('/api/db/admin/subscribers', {
      method: 'GET',
    });
    if (res?.subscribers) {
      return res.subscribers;
    }
  } catch (error) {
    console.warn('Could not fetch subscribers from PostgreSQL:', error);
  }
  return [];
};

export const updateSubscriberPlan = async (
  userId: string,
  planId: SubscriptionPlanId,
  status: SubscriptionStatus = 'ACTIVE'
): Promise<void> => {
  await pgApiFetch(`/api/db/admin/subscribers/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: {
      subscriptionPlan: planId,
      subscriptionStatus: status,
    },
  });
};

export const updateSubscriberPhone = async (userId: string, phone: string): Promise<void> => {
  await pgApiFetch(`/api/db/admin/subscribers/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: { phone: phone.trim() },
  });
};

export const deleteSubscriber = async (userId: string): Promise<void> => {
  await pgApiFetch(`/api/db/admin/subscribers/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
};

export const updateSubscriberRole = async (
  userId: string,
  role: 'admin' | 'user'
): Promise<void> => {
  await pgApiFetch(`/api/db/admin/subscribers/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: { role },
  });
};

export const createSubscriberUser = async (userData: {
  displayName: string;
  email: string;
  phone?: string;
  role: 'admin' | 'user';
  subscriptionPlan: SubscriptionPlanId;
}): Promise<SubscriberUser> => {
  const res = await pgApiFetch<{ subscriber: SubscriberUser }>('/api/db/admin/subscribers', {
    method: 'POST',
    body: userData,
  });
  if (!res?.subscriber) {
    throw new Error('Não foi possível criar o assinante.');
  }
  return res.subscriber;
};

export const getWhatsAppDirectUrl = (
  phone: string,
  clientName: string,
  planName?: string
): string => {
  const cleanPhone = phone.replace(/\D/g, '');
  const greeting = `Olá, ${clientName || 'Cliente'}! Aqui é o suporte oficial do FinFlow Gestão Financeira.${
    planName ? ` Notamos seu interesse no plano ${planName}.` : ''
  } Como podemos ajudar você hoje?`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(greeting)}`;
};
