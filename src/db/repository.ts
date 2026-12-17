import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  users,
  bankAccounts,
  bankTransactions,
  creditCards,
  cardTransactions,
  debts,
  investments,
  investmentTransactions,
  futurePayments,
  openFinanceConnections,
  categories,
  notificationSettings,
  notificationLogs,
  auditLogs,
  userSubscriptions,
  systemSettings,
} from './schema.ts';
import { updateUserProfile } from './users.ts';

export type CollectionKey =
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

export const ALLOWED_COLLECTIONS: ReadonlySet<CollectionKey> = new Set([
  'accounts',
  'bankTransactions',
  'cards',
  'cardTransactions',
  'debts',
  'investments',
  'investmentTransactions',
  'futurePayments',
  'openFinanceConnections',
  'categories',
  'notificationLogs',
  'auditLogs',
]);

function stripUserUid<T extends Record<string, any>>(row: T): Omit<T, 'userUid'> {
  const { userUid: _ignored, ...rest } = row;
  // Remove null optional fields so frontend interfaces remain clean
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(rest)) {
    if (val !== null) {
      clean[key] = val;
    }
  }
  return clean as Omit<T, 'userUid'>;
}

const nowIso = () => new Date().toISOString();

// ==========================================
// Bootstrap: Fetch all user collections in one roundtrip
// ==========================================
export async function getUserBootstrapData(userUid: string) {
  try {
    const [
      userRows,
      accs,
      bankTxs,
      crds,
      cardTxs,
      dbtRows,
      invs,
      invTxs,
      futPays,
      ofConns,
      cats,
      notifSetRows,
      notifLogRows,
      auditLogRows,
      subRows,
    ] = await Promise.all([
      db.select().from(users).where(eq(users.uid, userUid)).limit(1),
      db.select().from(bankAccounts).where(eq(bankAccounts.userUid, userUid)),
      db.select().from(bankTransactions).where(eq(bankTransactions.userUid, userUid)),
      db.select().from(creditCards).where(eq(creditCards.userUid, userUid)),
      db.select().from(cardTransactions).where(eq(cardTransactions.userUid, userUid)),
      db.select().from(debts).where(eq(debts.userUid, userUid)),
      db.select().from(investments).where(eq(investments.userUid, userUid)),
      db.select().from(investmentTransactions).where(eq(investmentTransactions.userUid, userUid)),
      db.select().from(futurePayments).where(eq(futurePayments.userUid, userUid)),
      db.select().from(openFinanceConnections).where(eq(openFinanceConnections.userUid, userUid)),
      db.select().from(categories).where(eq(categories.userUid, userUid)),
      db.select().from(notificationSettings).where(eq(notificationSettings.userUid, userUid)).limit(1),
      db.select().from(notificationLogs).where(eq(notificationLogs.userUid, userUid)),
      db.select().from(auditLogs).where(eq(auditLogs.userUid, userUid)).orderBy(desc(auditLogs.timestamp)),
      db.select().from(userSubscriptions).where(eq(userSubscriptions.userUid, userUid)).limit(1),
    ]);

    const userRow = userRows[0] || null;

    return {
      profile: userRow
        ? {
            uid: userRow.uid,
            email: userRow.email,
            displayName: userRow.displayName,
            photoURL: userRow.photoURL,
            phone: userRow.phone,
            role: userRow.role,
            hasInitializedData: userRow.hasInitializedData,
            lastSeededAt: userRow.lastSeededAt,
            lastZeroedAt: userRow.lastZeroedAt,
          }
        : null,
      accounts: accs.map(stripUserUid),
      bankTransactions: bankTxs.map(stripUserUid),
      cards: crds.map(stripUserUid),
      cardTransactions: cardTxs.map(stripUserUid),
      debts: dbtRows.map(stripUserUid),
      investments: invs.map(stripUserUid),
      investmentTransactions: invTxs.map(stripUserUid),
      futurePayments: futPays.map(stripUserUid),
      openFinanceConnections: ofConns.map(stripUserUid),
      categories: cats.map(stripUserUid),
      notificationSettings: notifSetRows[0] ? stripUserUid(notifSetRows[0]) : null,
      notificationLogs: notifLogRows.map(stripUserUid),
      auditLogs: auditLogRows.map(stripUserUid),
      subscription: subRows[0]
        ? {
            userId: subRows[0].userUid,
            ...stripUserUid(subRows[0]),
          }
        : null,
    };
  } catch (error) {
    throw new Error('Failed to load user financial data', { cause: error });
  }
}

// ==========================================
// List a single collection
// ==========================================
export async function listCollection(userUid: string, collection: CollectionKey) {
  try {
    switch (collection) {
      case 'accounts':
        return (await db.select().from(bankAccounts).where(eq(bankAccounts.userUid, userUid))).map(stripUserUid);
      case 'bankTransactions':
        return (await db.select().from(bankTransactions).where(eq(bankTransactions.userUid, userUid))).map(stripUserUid);
      case 'cards':
        return (await db.select().from(creditCards).where(eq(creditCards.userUid, userUid))).map(stripUserUid);
      case 'cardTransactions':
        return (await db.select().from(cardTransactions).where(eq(cardTransactions.userUid, userUid))).map(stripUserUid);
      case 'debts':
        return (await db.select().from(debts).where(eq(debts.userUid, userUid))).map(stripUserUid);
      case 'investments':
        return (await db.select().from(investments).where(eq(investments.userUid, userUid))).map(stripUserUid);
      case 'investmentTransactions':
        return (await db.select().from(investmentTransactions).where(eq(investmentTransactions.userUid, userUid))).map(stripUserUid);
      case 'futurePayments':
        return (await db.select().from(futurePayments).where(eq(futurePayments.userUid, userUid))).map(stripUserUid);
      case 'openFinanceConnections':
        return (await db.select().from(openFinanceConnections).where(eq(openFinanceConnections.userUid, userUid))).map(stripUserUid);
      case 'categories':
        return (await db.select().from(categories).where(eq(categories.userUid, userUid))).map(stripUserUid);
      case 'notificationLogs':
        return (await db.select().from(notificationLogs).where(eq(notificationLogs.userUid, userUid))).map(stripUserUid);
      case 'auditLogs':
        return (
          await db
            .select()
            .from(auditLogs)
            .where(eq(auditLogs.userUid, userUid))
            .orderBy(desc(auditLogs.timestamp))
        ).map(stripUserUid);
    }
  } catch (error) {
    throw new Error(`Failed to list ${collection}`, { cause: error });
  }
}

// ==========================================
// Upsert single item into a collection
// ==========================================
export async function upsertCollectionItem(
  userUid: string,
  collection: CollectionKey,
  item: Record<string, any>
) {
  if (!item || typeof item.id !== 'string' || !item.id.trim()) {
    throw new Error('Item ID is required');
  }
  const ts = nowIso();

  try {
    switch (collection) {
      case 'accounts': {
        const values = {
          id: item.id,
          userUid,
          bankCode: String(item.bankCode ?? '000'),
          bankName: String(item.bankName ?? 'Banco'),
          agency: String(item.agency ?? ''),
          accountNumber: String(item.accountNumber ?? ''),
          type: String(item.type ?? 'Corrente'),
          initialBalance: Number(item.initialBalance ?? 0),
          overdraftLimit: item.overdraftLimit !== undefined ? Number(item.overdraftLimit) : null,
          color: String(item.color ?? '#3B82F6'),
          icon: item.icon ?? null,
          openFinanceConnected: item.openFinanceConnected ?? null,
          lastSyncAt: item.lastSyncAt ?? null,
          updatedAt: ts,
        };
        await db
          .insert(bankAccounts)
          .values(values)
          .onConflictDoUpdate({
            target: [bankAccounts.userUid, bankAccounts.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'bankTransactions': {
        const values = {
          id: item.id,
          userUid,
          accountId: String(item.accountId ?? ''),
          date: String(item.date ?? ''),
          description: String(item.description ?? ''),
          amount: Number(item.amount ?? 0),
          category: String(item.category ?? 'Outros'),
          type: String(item.type ?? 'Outros'),
          status: String(item.status ?? 'Concluído'),
          notes: item.notes ?? null,
          currentInstallment: item.currentInstallment !== undefined ? Number(item.currentInstallment) : null,
          totalInstallments: item.totalInstallments !== undefined ? Number(item.totalInstallments) : null,
          installmentGroupId: item.installmentGroupId ?? null,
          isStressTest: item.isStressTest !== undefined ? Boolean(item.isStressTest) : null,
          updatedAt: ts,
        };
        await db
          .insert(bankTransactions)
          .values(values)
          .onConflictDoUpdate({
            target: [bankTransactions.userUid, bankTransactions.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'cards': {
        const values = {
          id: item.id,
          userUid,
          name: String(item.name ?? 'Cartão'),
          bankId: item.bankId ?? null,
          bankName: String(item.bankName ?? ''),
          totalLimit: Number(item.totalLimit ?? 0),
          closingDay: Number(item.closingDay ?? 1),
          dueDay: Number(item.dueDay ?? 10),
          brand: String(item.brand ?? 'mastercard'),
          lastFourDigits: String(item.lastFourDigits ?? '0000'),
          color: String(item.color ?? '#1E293B'),
          updatedAt: ts,
        };
        await db
          .insert(creditCards)
          .values(values)
          .onConflictDoUpdate({
            target: [creditCards.userUid, creditCards.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'cardTransactions': {
        const values = {
          id: item.id,
          userUid,
          cardId: String(item.cardId ?? ''),
          date: String(item.date ?? ''),
          purchaseDate: item.purchaseDate ?? null,
          description: String(item.description ?? ''),
          amount: Number(item.amount ?? 0),
          category: String(item.category ?? 'Outros'),
          currentInstallment: Number(item.currentInstallment ?? 1),
          totalInstallments: Number(item.totalInstallments ?? 1),
          invoiceMonth: String(item.invoiceMonth ?? ''),
          status: String(item.status ?? 'Aberto'),
          purchaseGroupId: item.purchaseGroupId ?? null,
          updatedAt: ts,
        };
        await db
          .insert(cardTransactions)
          .values(values)
          .onConflictDoUpdate({
            target: [cardTransactions.userUid, cardTransactions.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'debts': {
        const values = {
          id: item.id,
          userUid,
          creditor: String(item.creditor ?? ''),
          loanAmount: Number(item.loanAmount ?? 0),
          dueDate: String(item.dueDate ?? ''),
          totalInstallments: Number(item.totalInstallments ?? 1),
          currentInstallment: item.currentInstallment !== undefined ? Number(item.currentInstallment) : null,
          installmentAmount: Number(item.installmentAmount ?? 0),
          category: item.category ?? null,
          status: item.status ?? 'Ativo',
          startDate: item.startDate ?? null,
          interestRate: item.interestRate ?? null,
          notes: item.notes ?? null,
          createdAt: item.createdAt ?? ts,
          updatedAt: ts,
        };
        await db
          .insert(debts)
          .values(values)
          .onConflictDoUpdate({
            target: [debts.userUid, debts.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'investments': {
        const values = {
          id: item.id,
          userUid,
          institution: String(item.institution ?? ''),
          assetName: String(item.assetName ?? ''),
          assetType: String(item.assetType ?? 'Renda Fixa'),
          initialBalance: Number(item.initialBalance ?? 0),
          color: String(item.color ?? '#10B981'),
          notes: item.notes ?? null,
          updatedAt: ts,
        };
        await db
          .insert(investments)
          .values(values)
          .onConflictDoUpdate({
            target: [investments.userUid, investments.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'investmentTransactions': {
        const values = {
          id: item.id,
          userUid,
          investmentId: String(item.investmentId ?? ''),
          date: String(item.date ?? ''),
          type: String(item.type ?? 'Aporte'),
          amount: Number(item.amount ?? 0),
          notes: item.notes ?? null,
          updatedAt: ts,
        };
        await db
          .insert(investmentTransactions)
          .values(values)
          .onConflictDoUpdate({
            target: [investmentTransactions.userUid, investmentTransactions.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'futurePayments': {
        const values = {
          id: item.id,
          userUid,
          dueDate: String(item.dueDate ?? ''),
          description: String(item.description ?? ''),
          expectedAmount: Number(item.expectedAmount ?? 0),
          category: String(item.category ?? 'Outros'),
          type: item.type ?? null,
          paymentType: item.paymentType ?? null,
          notes: item.notes ?? null,
          status: String(item.status ?? 'Pendente'),
          paymentDate: item.paymentDate ?? null,
          paidAmount: item.paidAmount !== undefined ? Number(item.paidAmount) : null,
          paidBankAccountId: item.paidBankAccountId ?? null,
          currentInstallment: item.currentInstallment !== undefined ? Number(item.currentInstallment) : null,
          totalInstallments: item.totalInstallments !== undefined ? Number(item.totalInstallments) : null,
          installmentGroupId: item.installmentGroupId ?? null,
          updatedAt: ts,
        };
        await db
          .insert(futurePayments)
          .values(values)
          .onConflictDoUpdate({
            target: [futurePayments.userUid, futurePayments.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'openFinanceConnections': {
        const values = {
          id: item.id,
          userUid,
          institutionCode: String(item.institutionCode ?? ''),
          institutionName: String(item.institutionName ?? ''),
          logoColor: String(item.logoColor ?? '#2563EB'),
          status: String(item.status ?? 'CONECTADO'),
          lastSync: String(item.lastSync ?? ts),
          accountsLinkedCount: Number(item.accountsLinkedCount ?? 0),
          consentExpiresAt: String(item.consentExpiresAt ?? ''),
          updatedAt: ts,
        };
        await db
          .insert(openFinanceConnections)
          .values(values)
          .onConflictDoUpdate({
            target: [openFinanceConnections.userUid, openFinanceConnections.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'categories': {
        const values = {
          id: item.id,
          userUid,
          name: String(item.name ?? ''),
          type: String(item.type ?? 'Despesa'),
          color: String(item.color ?? '#64748B'),
          description: item.description ?? null,
          isSystem: item.isSystem !== undefined ? Boolean(item.isSystem) : false,
          updatedAt: ts,
        };
        await db
          .insert(categories)
          .values(values)
          .onConflictDoUpdate({
            target: [categories.userUid, categories.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'notificationLogs': {
        const values = {
          id: item.id,
          userUid,
          timestamp: String(item.timestamp ?? ts),
          channel: String(item.channel ?? 'in_app'),
          recipient: String(item.recipient ?? ''),
          title: String(item.title ?? ''),
          message: String(item.message ?? ''),
          paymentsCount: Number(item.paymentsCount ?? 0),
          totalAmount: Number(item.totalAmount ?? 0),
          status: String(item.status ?? 'success'),
          httpStatus: item.httpStatus !== undefined ? Number(item.httpStatus) : null,
          responseMessage: item.responseMessage ?? null,
          details: item.details ?? null,
          updatedAt: ts,
        };
        await db
          .insert(notificationLogs)
          .values(values)
          .onConflictDoUpdate({
            target: [notificationLogs.userUid, notificationLogs.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
      case 'auditLogs': {
        const values = {
          id: item.id,
          userUid,
          timestamp: String(item.timestamp ?? ts),
          userEmail: item.userEmail ?? null,
          action: String(item.action ?? ''),
          category: String(item.category ?? 'SYSTEM'),
          severity: String(item.severity ?? 'INFO'),
          details: String(item.details ?? ''),
          ipAddress: item.ipAddress ?? null,
          metadata: item.metadata ?? null,
          updatedAt: ts,
        };
        await db
          .insert(auditLogs)
          .values(values)
          .onConflictDoUpdate({
            target: [auditLogs.userUid, auditLogs.id],
            set: { ...values },
          });
        return stripUserUid(values);
      }
    }
  } catch (error) {
    throw new Error(`Failed to save item in ${collection}`, { cause: error });
  }
}

// ==========================================
// Batch upsert items (used for statement import & stress tests)
// ==========================================
export async function upsertCollectionBatch(
  userUid: string,
  collection: CollectionKey,
  items: Record<string, any>[]
) {
  if (!Array.isArray(items) || items.length === 0) return { count: 0 };
  try {
    for (const item of items) {
      await upsertCollectionItem(userUid, collection, item);
    }
    return { count: items.length };
  } catch (error) {
    throw new Error(`Failed batch save for ${collection}`, { cause: error });
  }
}

// ==========================================
// Delete single item from collection
// ==========================================
export async function deleteCollectionItem(
  userUid: string,
  collection: CollectionKey,
  id: string
) {
  try {
    switch (collection) {
      case 'accounts':
        await db.delete(bankAccounts).where(and(eq(bankAccounts.userUid, userUid), eq(bankAccounts.id, id)));
        break;
      case 'bankTransactions':
        await db.delete(bankTransactions).where(and(eq(bankTransactions.userUid, userUid), eq(bankTransactions.id, id)));
        break;
      case 'cards':
        await db.delete(creditCards).where(and(eq(creditCards.userUid, userUid), eq(creditCards.id, id)));
        break;
      case 'cardTransactions':
        await db.delete(cardTransactions).where(and(eq(cardTransactions.userUid, userUid), eq(cardTransactions.id, id)));
        break;
      case 'debts':
        await db.delete(debts).where(and(eq(debts.userUid, userUid), eq(debts.id, id)));
        break;
      case 'investments':
        await db.delete(investments).where(and(eq(investments.userUid, userUid), eq(investments.id, id)));
        break;
      case 'investmentTransactions':
        await db.delete(investmentTransactions).where(and(eq(investmentTransactions.userUid, userUid), eq(investmentTransactions.id, id)));
        break;
      case 'futurePayments':
        await db.delete(futurePayments).where(and(eq(futurePayments.userUid, userUid), eq(futurePayments.id, id)));
        break;
      case 'openFinanceConnections':
        await db.delete(openFinanceConnections).where(and(eq(openFinanceConnections.userUid, userUid), eq(openFinanceConnections.id, id)));
        break;
      case 'categories':
        await db.delete(categories).where(and(eq(categories.userUid, userUid), eq(categories.id, id)));
        break;
      case 'notificationLogs':
        await db.delete(notificationLogs).where(and(eq(notificationLogs.userUid, userUid), eq(notificationLogs.id, id)));
        break;
      case 'auditLogs':
        await db.delete(auditLogs).where(and(eq(auditLogs.userUid, userUid), eq(auditLogs.id, id)));
        break;
    }
    return { deleted: true };
  } catch (error) {
    throw new Error(`Failed to delete item from ${collection}`, { cause: error });
  }
}

// ==========================================
// Clear entire collection for a user
// ==========================================
export async function clearCollection(userUid: string, collection: CollectionKey) {
  try {
    let deletedRows: any[] = [];
    switch (collection) {
      case 'accounts':
        deletedRows = await db.delete(bankAccounts).where(eq(bankAccounts.userUid, userUid)).returning({ id: bankAccounts.id });
        break;
      case 'bankTransactions':
        deletedRows = await db.delete(bankTransactions).where(eq(bankTransactions.userUid, userUid)).returning({ id: bankTransactions.id });
        break;
      case 'cards':
        deletedRows = await db.delete(creditCards).where(eq(creditCards.userUid, userUid)).returning({ id: creditCards.id });
        break;
      case 'cardTransactions':
        deletedRows = await db.delete(cardTransactions).where(eq(cardTransactions.userUid, userUid)).returning({ id: cardTransactions.id });
        break;
      case 'debts':
        deletedRows = await db.delete(debts).where(eq(debts.userUid, userUid)).returning({ id: debts.id });
        break;
      case 'investments':
        deletedRows = await db.delete(investments).where(eq(investments.userUid, userUid)).returning({ id: investments.id });
        break;
      case 'investmentTransactions':
        deletedRows = await db.delete(investmentTransactions).where(eq(investmentTransactions.userUid, userUid)).returning({ id: investmentTransactions.id });
        break;
      case 'futurePayments':
        deletedRows = await db.delete(futurePayments).where(eq(futurePayments.userUid, userUid)).returning({ id: futurePayments.id });
        break;
      case 'openFinanceConnections':
        deletedRows = await db.delete(openFinanceConnections).where(eq(openFinanceConnections.userUid, userUid)).returning({ id: openFinanceConnections.id });
        break;
      case 'categories':
        deletedRows = await db.delete(categories).where(eq(categories.userUid, userUid)).returning({ id: categories.id });
        break;
      case 'notificationLogs':
        deletedRows = await db.delete(notificationLogs).where(eq(notificationLogs.userUid, userUid)).returning({ id: notificationLogs.id });
        break;
      case 'auditLogs':
        deletedRows = await db.delete(auditLogs).where(eq(auditLogs.userUid, userUid)).returning({ id: auditLogs.id });
        break;
    }
    return { deletedCount: deletedRows.length };
  } catch (error) {
    throw new Error(`Failed to clear ${collection}`, { cause: error });
  }
}

// ==========================================
// Scoped clear helpers (by account, card, investment, stress test)
// ==========================================
export async function clearBankTransactionsByAccount(userUid: string, accountId: string) {
  try {
    const deleted = await db
      .delete(bankTransactions)
      .where(and(eq(bankTransactions.userUid, userUid), eq(bankTransactions.accountId, accountId)))
      .returning({ id: bankTransactions.id });
    return { deletedCount: deleted.length };
  } catch (error) {
    throw new Error('Failed to clear account transactions', { cause: error });
  }
}

export async function clearCardTransactionsByCard(userUid: string, cardId: string) {
  try {
    const deleted = await db
      .delete(cardTransactions)
      .where(and(eq(cardTransactions.userUid, userUid), eq(cardTransactions.cardId, cardId)))
      .returning({ id: cardTransactions.id });
    return { deletedCount: deleted.length };
  } catch (error) {
    throw new Error('Failed to clear card transactions', { cause: error });
  }
}

export async function clearInvestmentTransactionsByInvestment(userUid: string, investmentId: string) {
  try {
    const deleted = await db
      .delete(investmentTransactions)
      .where(
        and(
          eq(investmentTransactions.userUid, userUid),
          eq(investmentTransactions.investmentId, investmentId)
        )
      )
      .returning({ id: investmentTransactions.id });
    return { deletedCount: deleted.length };
  } catch (error) {
    throw new Error('Failed to clear investment transactions', { cause: error });
  }
}

export async function clearStressTransactions(userUid: string) {
  try {
    const deleted = await db
      .delete(bankTransactions)
      .where(
        and(
          eq(bankTransactions.userUid, userUid),
          or(
            eq(bankTransactions.isStressTest, true),
            ilike(bankTransactions.id, 'stress_tx_%'),
            ilike(bankTransactions.description, '%[TESTE-MASSIVO]%'),
            ilike(bankTransactions.description, '%Operação Carga%'),
            ilike(bankTransactions.description, '%[STRESS-TEST]%'),
            ilike(bankTransactions.notes, '%[STRESS-TEST]%')
          )
        )
      )
      .returning({ id: bankTransactions.id });
    return { deletedCount: deleted.length };
  } catch (error) {
    throw new Error('Failed to clear stress test data', { cause: error });
  }
}

// ==========================================
// Notification Settings
// ==========================================
export async function upsertNotificationSettings(userUid: string, settings: Record<string, any>) {
  try {
    const values = {
      userUid,
      enabled: Boolean(settings.enabled ?? true),
      anticipationDays: Number(settings.anticipationDays ?? 3),
      alertOverdue: Boolean(settings.alertOverdue ?? true),
      alertCardInvoices: Boolean(settings.alertCardInvoices ?? true),
      emailEnabled: Boolean(settings.emailEnabled ?? false),
      emailAddress: String(settings.emailAddress ?? ''),
      emailSecondary: settings.emailSecondary ?? null,
      emailFrequency: String(settings.emailFrequency ?? 'on_open'),
      webhookEnabled: Boolean(settings.webhookEnabled ?? false),
      webhookUrl: String(settings.webhookUrl ?? ''),
      webhookFormat: String(settings.webhookFormat ?? 'generic_json'),
      webhookAuthToken: settings.webhookAuthToken ?? null,
      browserPushEnabled: Boolean(settings.browserPushEnabled ?? true),
      inAppSoundEnabled: Boolean(settings.inAppSoundEnabled ?? true),
      autoCheckOnAppOpen: Boolean(settings.autoCheckOnAppOpen ?? true),
      checkIntervalMinutes: Number(settings.checkIntervalMinutes ?? 60),
      lastCheckAt: settings.lastCheckAt ?? null,
      updatedAt: nowIso(),
    };

    await db
      .insert(notificationSettings)
      .values(values)
      .onConflictDoUpdate({
        target: notificationSettings.userUid,
        set: { ...values },
      });

    return stripUserUid(values);
  } catch (error) {
    throw new Error('Failed to save notification settings', { cause: error });
  }
}

// ==========================================
// Seed Initial Data (idempotent — only runs if never initialized and empty)
// ==========================================
export async function seedUserInitialData(
  userUid: string,
  initialData: {
    accounts?: any[];
    bankTransactions?: any[];
    cards?: any[];
    cardTransactions?: any[];
    debts?: any[];
    investments?: any[];
    investmentTransactions?: any[];
    futurePayments?: any[];
    openFinanceConnections?: any[];
    categories?: any[];
    notificationSettings?: any;
    notificationLogs?: any[];
  },
  force = false
) {
  try {
    if (!force) {
      const [userRow] = await db.select().from(users).where(eq(users.uid, userUid)).limit(1);
      if (userRow?.hasInitializedData) {
        return { seeded: false };
      }

      // Check if any user financial table already has rows
      const [hasAcc, hasTx, hasCard, hasCat] = await Promise.all([
        db.select({ id: bankAccounts.id }).from(bankAccounts).where(eq(bankAccounts.userUid, userUid)).limit(1),
        db.select({ id: bankTransactions.id }).from(bankTransactions).where(eq(bankTransactions.userUid, userUid)).limit(1),
        db.select({ id: creditCards.id }).from(creditCards).where(eq(creditCards.userUid, userUid)).limit(1),
        db.select({ id: categories.id }).from(categories).where(eq(categories.userUid, userUid)).limit(1),
      ]);

      if (hasAcc.length || hasTx.length || hasCard.length || hasCat.length) {
        await updateUserProfile(userUid, { hasInitializedData: true, lastSeededAt: nowIso() });
        return { seeded: false };
      }
    }

    if (initialData.accounts?.length) await upsertCollectionBatch(userUid, 'accounts', initialData.accounts);
    if (initialData.bankTransactions?.length) await upsertCollectionBatch(userUid, 'bankTransactions', initialData.bankTransactions);
    if (initialData.cards?.length) await upsertCollectionBatch(userUid, 'cards', initialData.cards);
    if (initialData.cardTransactions?.length) await upsertCollectionBatch(userUid, 'cardTransactions', initialData.cardTransactions);
    if (initialData.debts?.length) await upsertCollectionBatch(userUid, 'debts', initialData.debts);
    if (initialData.investments?.length) await upsertCollectionBatch(userUid, 'investments', initialData.investments);
    if (initialData.investmentTransactions?.length) await upsertCollectionBatch(userUid, 'investmentTransactions', initialData.investmentTransactions);
    if (initialData.futurePayments?.length) await upsertCollectionBatch(userUid, 'futurePayments', initialData.futurePayments);
    if (initialData.openFinanceConnections?.length) await upsertCollectionBatch(userUid, 'openFinanceConnections', initialData.openFinanceConnections);
    if (initialData.categories?.length) await upsertCollectionBatch(userUid, 'categories', initialData.categories);
    if (initialData.notificationSettings) await upsertNotificationSettings(userUid, initialData.notificationSettings);
    if (initialData.notificationLogs?.length) await upsertCollectionBatch(userUid, 'notificationLogs', initialData.notificationLogs);

    await updateUserProfile(userUid, { hasInitializedData: true, lastSeededAt: nowIso() });
    return { seeded: true };
  } catch (error) {
    throw new Error('Failed to seed initial user data', { cause: error });
  }
}

// ==========================================
// Zero User Financial Data (preserves user record and categories!)
// ==========================================
export async function zeroUserFinancialRecords(userUid: string) {
  const collectionsToZero: CollectionKey[] = [
    'futurePayments',
    'accounts',
    'bankTransactions',
    'cards',
    'cardTransactions',
    'debts',
    'investments',
    'investmentTransactions',
    'openFinanceConnections',
    'notificationLogs',
  ];

  let totalDeleted = 0;
  const breakdown: Record<string, number> = {};

  try {
    for (const coll of collectionsToZero) {
      const { deletedCount } = await clearCollection(userUid, coll);
      breakdown[coll] = deletedCount;
      totalDeleted += deletedCount;
    }

    await updateUserProfile(userUid, {
      hasInitializedData: true,
      lastZeroedAt: nowIso(),
    });

    return { totalDeleted, breakdown };
  } catch (error) {
    throw new Error('Failed to zero financial data', { cause: error });
  }
}

// ==========================================
// Subscriptions
// ==========================================
export async function getSubscriptionForUser(userUid: string) {
  try {
    const [sub] = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.userUid, userUid))
      .limit(1);

    if (sub) {
      return {
        userId: sub.userUid,
        ...stripUserUid(sub),
      };
    }

    const [userRow] = await db.select().from(users).where(eq(users.uid, userUid)).limit(1);
    return {
      userId: userUid,
      planId: userRow?.subscriptionPlan || 'FREE',
      status: userRow?.subscriptionStatus || 'ACTIVE',
      startedAt: userRow?.subscriptionUpdatedAt || nowIso(),
      expiresAt:
        userRow?.subscriptionExpiresAt ||
        new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
      autoRenew: false,
    };
  } catch (error) {
    throw new Error('Failed to load subscription', { cause: error });
  }
}

export async function upsertSubscriptionForUser(userUid: string, payload: Record<string, any>) {
  try {
    const ts = nowIso();
    const existing = await getSubscriptionForUser(userUid);
    const merged = {
      userUid,
      planId: String(payload.planId ?? existing.planId ?? 'FREE'),
      status: String(payload.status ?? existing.status ?? 'ACTIVE'),
      startedAt: String(payload.startedAt ?? existing.startedAt ?? ts),
      expiresAt: String(
        payload.expiresAt ??
          existing.expiresAt ??
          new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()
      ),
      autoRenew: Boolean(payload.autoRenew ?? existing.autoRenew ?? false),
      asaasCustomerId: payload.asaasCustomerId ?? (existing as any).asaasCustomerId ?? null,
      asaasSubscriptionId: payload.asaasSubscriptionId ?? (existing as any).asaasSubscriptionId ?? null,
      asaasPaymentId: payload.asaasPaymentId ?? (existing as any).asaasPaymentId ?? null,
      paymentMethod: payload.paymentMethod ?? (existing as any).paymentMethod ?? null,
      lastPaymentAmount:
        payload.lastPaymentAmount !== undefined
          ? Number(payload.lastPaymentAmount)
          : (existing as any).lastPaymentAmount ?? null,
      lastPaymentDate: payload.lastPaymentDate ?? (existing as any).lastPaymentDate ?? null,
      invoiceUrl: payload.invoiceUrl ?? (existing as any).invoiceUrl ?? null,
      pixQrCodeBase64: payload.pixQrCodeBase64 ?? (existing as any).pixQrCodeBase64 ?? null,
      pixCopyPaste: payload.pixCopyPaste ?? (existing as any).pixCopyPaste ?? null,
      pixExpirationDate: payload.pixExpirationDate ?? (existing as any).pixExpirationDate ?? null,
      updatedAt: ts,
    };

    await db
      .insert(userSubscriptions)
      .values(merged)
      .onConflictDoUpdate({
        target: userSubscriptions.userUid,
        set: { ...merged },
      });

    await db
      .update(users)
      .set({
        subscriptionPlan: merged.planId,
        subscriptionStatus: merged.status,
        subscriptionExpiresAt: merged.expiresAt,
        subscriptionUpdatedAt: ts,
        isPro: merged.planId !== 'FREE' && (merged.status === 'ACTIVE' || merged.status === 'TRIAL'),
        asaasCustomerId: merged.asaasCustomerId,
        asaasPaymentId: merged.asaasPaymentId,
        lastPaymentAmount: merged.lastPaymentAmount,
        paymentMethod: merged.paymentMethod,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, userUid));

    return {
      userId: userUid,
      ...stripUserUid(merged),
    };
  } catch (error) {
    throw new Error('Failed to save subscription', { cause: error });
  }
}

// ==========================================
// System Settings (admin_support, asaas_config)
// ==========================================
export async function getSystemSetting<T = any>(key: string): Promise<T | null> {
  try {
    const [row] = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, key))
      .limit(1);
    return row ? (row.value as T) : null;
  } catch (error) {
    throw new Error(`Failed to load system setting ${key}`, { cause: error });
  }
}

export async function setSystemSetting(key: string, value: Record<string, any>) {
  try {
    const ts = nowIso();
    await db
      .insert(systemSettings)
      .values({ key, value, updatedAt: ts })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { value, updatedAt: ts },
      });
    return value;
  } catch (error) {
    throw new Error(`Failed to save system setting ${key}`, { cause: error });
  }
}

// ==========================================
// Admin Subscribers Management
// ==========================================
export async function listAllSubscribers() {
  try {
    const rows = await db.select().from(users).orderBy(desc(users.createdAt));
    return rows.map((u) => ({
      userId: u.uid,
      displayName: u.displayName || 'Sem nome',
      email: u.email || 'sem-email@app.com',
      phone: u.phone || '',
      role: (u.role === 'admin' ? 'admin' : 'user') as 'admin' | 'user',
      subscriptionPlan: u.subscriptionPlan || 'FREE',
      subscriptionStatus: u.subscriptionStatus || 'ACTIVE',
      subscriptionExpiresAt: u.subscriptionExpiresAt || undefined,
      subscriptionUpdatedAt: u.subscriptionUpdatedAt || u.updatedAt?.toISOString(),
      createdAt: u.createdAt?.toISOString(),
      asaasCustomerId: u.asaasCustomerId || undefined,
      asaasPaymentId: u.asaasPaymentId || undefined,
      lastPaymentAmount: u.lastPaymentAmount ?? undefined,
      paymentMethod: u.paymentMethod || undefined,
    }));
  } catch (error) {
    throw new Error('Failed to list subscribers', { cause: error });
  }
}

export async function adminCreateSubscriber(input: {
  displayName: string;
  email: string;
  phone?: string;
  role: 'admin' | 'user';
  subscriptionPlan: string;
}) {
  try {
    const cleanEmail = input.email.trim().toLowerCase();
    const uid =
      'usr_' +
      Math.abs(cleanEmail.split('').reduce((a, b) => (a << 5) - a + b.charCodeAt(0), 0)).toString(36) +
      '_' +
      Date.now().toString(36);
    const ts = nowIso();
    const expiresAt = new Date();
    if (input.subscriptionPlan === 'PRO_ANUAL') {
      expiresAt.setFullYear(expiresAt.getFullYear() + 1);
    } else {
      expiresAt.setMonth(expiresAt.getMonth() + 1);
    }

    await db.insert(users).values({
      uid,
      email: cleanEmail,
      displayName: input.displayName.trim(),
      phone: input.phone?.trim() || '',
      role: input.role,
      subscriptionPlan: input.subscriptionPlan,
      subscriptionStatus: 'ACTIVE',
      subscriptionExpiresAt: expiresAt.toISOString(),
      subscriptionUpdatedAt: ts,
      isPro: input.subscriptionPlan !== 'FREE',
    });

    return {
      userId: uid,
      displayName: input.displayName.trim(),
      email: cleanEmail,
      phone: input.phone?.trim() || '',
      role: input.role,
      subscriptionPlan: input.subscriptionPlan,
      subscriptionStatus: 'ACTIVE',
      createdAt: ts,
      subscriptionUpdatedAt: ts,
    };
  } catch (error) {
    throw new Error('Failed to create subscriber', { cause: error });
  }
}

export async function adminUpdateSubscriber(
  targetUid: string,
  updates: {
    role?: 'admin' | 'user';
    phone?: string;
    subscriptionPlan?: string;
    subscriptionStatus?: string;
  }
) {
  try {
    const ts = nowIso();
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (updates.role !== undefined) patch.role = updates.role;
    if (updates.phone !== undefined) patch.phone = updates.phone.trim();

    if (updates.subscriptionPlan !== undefined || updates.subscriptionStatus !== undefined) {
      const expiresAt = new Date();
      if (updates.subscriptionPlan === 'PRO_ANUAL') {
        expiresAt.setFullYear(expiresAt.getFullYear() + 1);
      } else {
        expiresAt.setMonth(expiresAt.getMonth() + 1);
      }
      if (updates.subscriptionPlan) {
        patch.subscriptionPlan = updates.subscriptionPlan;
        patch.isPro = updates.subscriptionPlan !== 'FREE';
      }
      if (updates.subscriptionStatus) {
        patch.subscriptionStatus = updates.subscriptionStatus;
      }
      patch.subscriptionExpiresAt = expiresAt.toISOString();
      patch.subscriptionUpdatedAt = ts;

      await upsertSubscriptionForUser(targetUid, {
        planId: updates.subscriptionPlan,
        status: updates.subscriptionStatus || 'ACTIVE',
        expiresAt: expiresAt.toISOString(),
        autoRenew: true,
      });
    }

    await db.update(users).set(patch).where(eq(users.uid, targetUid));
    return { updated: true };
  } catch (error) {
    throw new Error('Failed to update subscriber', { cause: error });
  }
}

export async function adminDeleteSubscriber(targetUid: string) {
  try {
    await db.delete(users).where(eq(users.uid, targetUid));
    return { deleted: true };
  } catch (error) {
    throw new Error('Failed to delete subscriber', { cause: error });
  }
}
