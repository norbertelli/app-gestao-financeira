import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.ts';
import { SUPER_ADMIN_EMAIL, updateUserProfile } from '../db/users.ts';
import {
  ALLOWED_COLLECTIONS,
  type CollectionKey,
  getUserBootstrapData,
  listCollection,
  upsertCollectionItem,
  upsertCollectionBatch,
  deleteCollectionItem,
  clearCollection,
  clearBankTransactionsByAccount,
  clearCardTransactionsByCard,
  clearInvestmentTransactionsByInvestment,
  clearStressTransactions,
  upsertNotificationSettings,
  seedUserInitialData,
  zeroUserFinancialRecords,
  getSubscriptionForUser,
  upsertSubscriptionForUser,
  getSystemSetting,
  setSystemSetting,
  listAllSubscribers,
  adminCreateSubscriber,
  adminUpdateSubscriber,
  adminDeleteSubscriber,
} from '../db/repository.ts';

const router = Router();

function isCollectionKey(value: string): value is CollectionKey {
  return ALLOWED_COLLECTIONS.has(value as CollectionKey);
}

// ==========================================
// System Settings
// ==========================================
router.get('/system/admin-support', async (_req, res) => {
  try {
    const setting = await getSystemSetting<{ phone?: string }>('admin_support');
    return res.json({ phone: setting?.phone || '5511932058703' });
  } catch (err) {
    console.error('GET /api/db/system/admin-support error:', err);
    return res.status(500).json({ error: 'Não foi possível carregar o contato de suporte.' });
  }
});

router.put('/system/admin-support', requireAuth, requireAdmin, async (req, res) => {
  try {
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    if (rawPhone.length < 10 || rawPhone.length > 15) {
      return res.status(400).json({ error: 'Número de telefone inválido.' });
    }
    const saved = await setSystemSetting('admin_support', { phone: rawPhone });
    return res.json(saved);
  } catch (err) {
    console.error('PUT /api/db/system/admin-support error:', err);
    return res.status(500).json({ error: 'Não foi possível salvar o telefone de suporte.' });
  }
});

router.get('/system/asaas-config', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const config = await getSystemSetting('asaas_config');
    return res.json(config || { apiKey: '', environment: 'sandbox', webhookToken: '' });
  } catch (err) {
    console.error('GET /api/db/system/asaas-config error:', err);
    return res.status(500).json({ error: 'Não foi possível carregar a configuração do gateway.' });
  }
});

router.put('/system/asaas-config', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { apiKey, environment, walletId, webhookToken } = req.body || {};
    const saved = await setSystemSetting('asaas_config', {
      apiKey: typeof apiKey === 'string' ? apiKey.trim() : '',
      environment: environment === 'production' ? 'production' : 'sandbox',
      walletId: typeof walletId === 'string' ? walletId.trim() : '',
      webhookToken: typeof webhookToken === 'string' ? webhookToken.trim() : '',
    });
    return res.json(saved);
  } catch (err) {
    console.error('PUT /api/db/system/asaas-config error:', err);
    return res.status(500).json({ error: 'Não foi possível salvar a configuração do gateway.' });
  }
});

// ==========================================
// Bootstrap & Profile
// ==========================================
router.get('/bootstrap', requireAuth, async (req, res) => {
  try {
    const data = await getUserBootstrapData(req.user!.uid);
    return res.json(data);
  } catch (err) {
    console.error('GET /api/db/bootstrap error:', err);
    return res.status(500).json({ error: 'Erro ao carregar os dados financeiros.' });
  }
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { displayName, photoURL, phone } = req.body || {};
    const updated = await updateUserProfile(req.user!.uid, {
      displayName: typeof displayName === 'string' ? displayName.slice(0, 120) : undefined,
      photoURL: typeof photoURL === 'string' ? photoURL.slice(0, 500) : undefined,
      phone: typeof phone === 'string' ? phone.trim().slice(0, 30) : undefined,
    });
    return res.json({
      profile: updated
        ? {
            uid: updated.uid,
            email: updated.email,
            displayName: updated.displayName,
            photoURL: updated.photoURL,
            phone: updated.phone,
            role: updated.role,
            hasInitializedData: updated.hasInitializedData,
            lastSeededAt: updated.lastSeededAt,
            lastZeroedAt: updated.lastZeroedAt,
          }
        : null,
    });
  } catch (err) {
    console.error('PUT /api/db/profile error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar o perfil.' });
  }
});

// ==========================================
// User Collections CRUD
// ==========================================
router.get('/collection/:name', requireAuth, async (req, res) => {
  const { name } = req.params;
  if (!isCollectionKey(name)) {
    return res.status(400).json({ error: 'Coleção inválida.' });
  }
  try {
    const items = await listCollection(req.user!.uid, name);
    return res.json({ items });
  } catch (err) {
    console.error(`GET /api/db/collection/${name} error:`, err);
    return res.status(500).json({ error: 'Erro ao consultar registros.' });
  }
});

router.put('/collection/:name', requireAuth, async (req, res) => {
  const { name } = req.params;
  if (!isCollectionKey(name)) {
    return res.status(400).json({ error: 'Coleção inválida.' });
  }
  const item = req.body;
  if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()) {
    return res.status(400).json({ error: 'Registro inválido: campo id é obrigatório.' });
  }
  try {
    const saved = await upsertCollectionItem(req.user!.uid, name, item);
    return res.json({ item: saved });
  } catch (err) {
    console.error(`PUT /api/db/collection/${name} error:`, err);
    return res.status(500).json({ error: 'Erro ao salvar registro.' });
  }
});

router.post('/collection/:name/batch', requireAuth, async (req, res) => {
  const { name } = req.params;
  if (!isCollectionKey(name)) {
    return res.status(400).json({ error: 'Coleção inválida.' });
  }
  const items = req.body?.items;
  if (!Array.isArray(items) || items.length > 2000) {
    return res.status(400).json({ error: 'Lote inválido (máximo de 2000 registros por chamada).' });
  }
  try {
    const result = await upsertCollectionBatch(req.user!.uid, name, items);
    return res.json(result);
  } catch (err) {
    console.error(`POST /api/db/collection/${name}/batch error:`, err);
    return res.status(500).json({ error: 'Erro ao salvar lote de registros.' });
  }
});

router.delete('/collection/:name/:id', requireAuth, async (req, res) => {
  const { name, id } = req.params;
  if (!isCollectionKey(name)) {
    return res.status(400).json({ error: 'Coleção inválida.' });
  }
  if (!id || !id.trim()) {
    return res.status(400).json({ error: 'Identificador inválido.' });
  }
  try {
    const result = await deleteCollectionItem(req.user!.uid, name, id);
    return res.json(result);
  } catch (err) {
    console.error(`DELETE /api/db/collection/${name}/${id} error:`, err);
    return res.status(500).json({ error: 'Erro ao excluir registro.' });
  }
});

router.delete('/collection/:name', requireAuth, async (req, res) => {
  const { name } = req.params;
  if (!isCollectionKey(name)) {
    return res.status(400).json({ error: 'Coleção inválida.' });
  }
  if (req.query.confirm !== 'all') {
    return res.status(400).json({ error: 'Confirmação explícita (?confirm=all) obrigatória para limpar toda a coleção.' });
  }
  try {
    const result = await clearCollection(req.user!.uid, name);
    return res.json(result);
  } catch (err) {
    console.error(`DELETE /api/db/collection/${name} error:`, err);
    return res.status(500).json({ error: 'Erro ao limpar registros.' });
  }
});

// ==========================================
// Scoped Clearing Endpoints
// ==========================================
router.delete('/accounts/:accountId/transactions', requireAuth, async (req, res) => {
  try {
    const result = await clearBankTransactionsByAccount(req.user!.uid, req.params.accountId);
    return res.json(result);
  } catch (err) {
    console.error('DELETE account transactions error:', err);
    return res.status(500).json({ error: 'Erro ao limpar lançamentos da conta.' });
  }
});

router.delete('/cards/:cardId/transactions', requireAuth, async (req, res) => {
  try {
    const result = await clearCardTransactionsByCard(req.user!.uid, req.params.cardId);
    return res.json(result);
  } catch (err) {
    console.error('DELETE card transactions error:', err);
    return res.status(500).json({ error: 'Erro ao limpar lançamentos do cartão.' });
  }
});

router.delete('/investments/:investmentId/transactions', requireAuth, async (req, res) => {
  try {
    const result = await clearInvestmentTransactionsByInvestment(
      req.user!.uid,
      req.params.investmentId
    );
    return res.json(result);
  } catch (err) {
    console.error('DELETE investment transactions error:', err);
    return res.status(500).json({ error: 'Erro ao limpar movimentações do investimento.' });
  }
});

router.post('/clear-stress', requireAuth, async (req, res) => {
  try {
    const result = await clearStressTransactions(req.user!.uid);
    return res.json(result);
  } catch (err) {
    console.error('POST /api/db/clear-stress error:', err);
    return res.status(500).json({ error: 'Erro ao remover dados de teste de carga.' });
  }
});

// ==========================================
// Notification Settings
// ==========================================
router.put('/notification-settings', requireAuth, async (req, res) => {
  try {
    const saved = await upsertNotificationSettings(req.user!.uid, req.body || {});
    return res.json({ settings: saved });
  } catch (err) {
    console.error('PUT /api/db/notification-settings error:', err);
    return res.status(500).json({ error: 'Erro ao salvar configurações de alertas.' });
  }
});

// ==========================================
// Seed & Zero Financial Data
// ==========================================
router.post('/seed', requireAuth, async (req, res) => {
  try {
    const { initialData, force } = req.body || {};
    if (!initialData || typeof initialData !== 'object') {
      return res.status(400).json({ error: 'Dados iniciais ausentes.' });
    }
    const result = await seedUserInitialData(req.user!.uid, initialData, Boolean(force));
    return res.json(result);
  } catch (err) {
    console.error('POST /api/db/seed error:', err);
    return res.status(500).json({ error: 'Erro ao inicializar dados do usuário.' });
  }
});

router.post('/zero', requireAuth, async (req, res) => {
  try {
    const requestedUid = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    const isAdmin =
      req.user!.role === 'admin' ||
      req.user!.role === 'super_admin' ||
      req.user!.email.toLowerCase() === SUPER_ADMIN_EMAIL;

    const targetUid = requestedUid && isAdmin ? requestedUid : req.user!.uid;
    const result = await zeroUserFinancialRecords(targetUid);
    return res.json(result);
  } catch (err) {
    console.error('POST /api/db/zero error:', err);
    return res.status(500).json({ error: 'Erro ao zerar dados financeiros.' });
  }
});

// ==========================================
// Subscriptions
// ==========================================
router.get('/subscription', requireAuth, async (req, res) => {
  try {
    const subscription = await getSubscriptionForUser(req.user!.uid);
    return res.json({ subscription });
  } catch (err) {
    console.error('GET /api/db/subscription error:', err);
    return res.status(500).json({ error: 'Erro ao carregar assinatura.' });
  }
});

router.put('/subscription', requireAuth, async (req, res) => {
  try {
    const subscription = await upsertSubscriptionForUser(req.user!.uid, req.body || {});
    return res.json({ subscription });
  } catch (err) {
    console.error('PUT /api/db/subscription error:', err);
    return res.status(500).json({ error: 'Erro ao salvar assinatura.' });
  }
});

// ==========================================
// Admin Subscribers Management
// ==========================================
router.get('/admin/subscribers', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const subscribers = await listAllSubscribers();
    return res.json({ subscribers });
  } catch (err) {
    console.error('GET /api/db/admin/subscribers error:', err);
    return res.status(500).json({ error: 'Erro ao listar assinantes.' });
  }
});

router.post('/admin/subscribers', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { displayName, email, phone, role, subscriptionPlan } = req.body || {};
    if (!displayName || !email) {
      return res.status(400).json({ error: 'Nome e e-mail são obrigatórios.' });
    }
    const created = await adminCreateSubscriber({
      displayName: String(displayName),
      email: String(email),
      phone: typeof phone === 'string' ? phone : '',
      role: role === 'admin' ? 'admin' : 'user',
      subscriptionPlan: typeof subscriptionPlan === 'string' ? subscriptionPlan : 'FREE',
    });
    return res.status(201).json({ subscriber: created });
  } catch (err) {
    console.error('POST /api/db/admin/subscribers error:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar assinante.' });
  }
});

router.patch('/admin/subscribers/:uid', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { role, phone, subscriptionPlan, subscriptionStatus } = req.body || {};
    const result = await adminUpdateSubscriber(req.params.uid, {
      role: role === 'admin' || role === 'user' ? role : undefined,
      phone: typeof phone === 'string' ? phone : undefined,
      subscriptionPlan: typeof subscriptionPlan === 'string' ? subscriptionPlan : undefined,
      subscriptionStatus: typeof subscriptionStatus === 'string' ? subscriptionStatus : undefined,
    });
    return res.json(result);
  } catch (err) {
    console.error('PATCH /api/db/admin/subscribers error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar assinante.' });
  }
});

router.delete('/admin/subscribers/:uid', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (req.params.uid === req.user!.uid) {
      return res.status(400).json({ error: 'Não é possível excluir a própria conta administrativa.' });
    }
    const result = await adminDeleteSubscriber(req.params.uid);
    return res.json(result);
  } catch (err) {
    console.error('DELETE /api/db/admin/subscribers error:', err);
    return res.status(500).json({ error: 'Erro ao excluir assinante.' });
  }
});

export default router;
