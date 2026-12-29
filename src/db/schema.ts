import {
  pgTable,
  text,
  doublePrecision,
  integer,
  boolean,
  timestamp,
  jsonb,
  primaryKey,
  index,
} from 'drizzle-orm/pg-core';

// 1. Users (keyed by Firebase UID)
export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull().default(''),
  passwordHash: text('password_hash'),
  displayName: text('display_name'),
  photoURL: text('photo_url'),
  phone: text('phone'),
  role: text('role').notNull().default('user'),
  hasInitializedData: boolean('has_initialized_data').notNull().default(false),
  lastSeededAt: text('last_seeded_at'),
  lastZeroedAt: text('last_zeroed_at'),
  subscriptionPlan: text('subscription_plan').notNull().default('FREE'),
  subscriptionStatus: text('subscription_status').notNull().default('ACTIVE'),
  subscriptionExpiresAt: text('subscription_expires_at'),
  subscriptionUpdatedAt: text('subscription_updated_at'),
  isPro: boolean('is_pro').notNull().default(false),
  asaasCustomerId: text('asaas_customer_id'),
  asaasPaymentId: text('asaas_payment_id'),
  lastPaymentAmount: doublePrecision('last_payment_amount'),
  paymentMethod: text('payment_method'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Bank Accounts
export const bankAccounts = pgTable(
  'bank_accounts',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    bankCode: text('bank_code').notNull().default('000'),
    bankName: text('bank_name').notNull(),
    agency: text('agency').notNull().default(''),
    accountNumber: text('account_number').notNull().default(''),
    type: text('type').notNull().default('Corrente'),
    initialBalance: doublePrecision('initial_balance').notNull().default(0),
    overdraftLimit: doublePrecision('overdraft_limit'),
    color: text('color').notNull().default('#3B82F6'),
    icon: text('icon'),
    openFinanceConnected: boolean('open_finance_connected'),
    lastSyncAt: text('last_sync_at'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_bank_accounts_user').on(table.userUid),
  ]
);

// 3. Bank Transactions
export const bankTransactions = pgTable(
  'bank_transactions',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    date: text('date').notNull(),
    description: text('description').notNull(),
    amount: doublePrecision('amount').notNull(),
    category: text('category').notNull().default('Outros'),
    type: text('type').notNull().default('Outros'),
    status: text('status').notNull().default('Concluído'),
    notes: text('notes'),
    currentInstallment: integer('current_installment'),
    totalInstallments: integer('total_installments'),
    installmentGroupId: text('installment_group_id'),
    isStressTest: boolean('is_stress_test'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_bank_tx_user_account').on(table.userUid, table.accountId),
    index('idx_bank_tx_user_date').on(table.userUid, table.date),
  ]
);

// 4. Credit Cards
export const creditCards = pgTable(
  'credit_cards',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    bankId: text('bank_id'),
    bankName: text('bank_name').notNull().default(''),
    totalLimit: doublePrecision('total_limit').notNull().default(0),
    closingDay: integer('closing_day').notNull().default(1),
    dueDay: integer('due_day').notNull().default(10),
    brand: text('brand').notNull().default('mastercard'),
    lastFourDigits: text('last_four_digits').notNull().default('0000'),
    color: text('color').notNull().default('#1E293B'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_credit_cards_user').on(table.userUid),
  ]
);

// 5. Card Transactions
export const cardTransactions = pgTable(
  'card_transactions',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    cardId: text('card_id').notNull(),
    date: text('date').notNull(),
    purchaseDate: text('purchase_date'),
    description: text('description').notNull(),
    amount: doublePrecision('amount').notNull(),
    category: text('category').notNull().default('Outros'),
    currentInstallment: integer('current_installment').notNull().default(1),
    totalInstallments: integer('total_installments').notNull().default(1),
    invoiceMonth: text('invoice_month').notNull(),
    status: text('status').notNull().default('Aberto'),
    purchaseGroupId: text('purchase_group_id'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_card_tx_user_card').on(table.userUid, table.cardId),
  ]
);

// 6. Debts & Loans
export const debts = pgTable(
  'debts',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    creditor: text('creditor').notNull(),
    loanAmount: doublePrecision('loan_amount').notNull().default(0),
    dueDate: text('due_date').notNull().default(''),
    totalInstallments: integer('total_installments').notNull().default(1),
    currentInstallment: integer('current_installment'),
    installmentAmount: doublePrecision('installment_amount').notNull().default(0),
    category: text('category'),
    status: text('status').default('Ativo'),
    startDate: text('start_date'),
    interestRate: text('interest_rate'),
    notes: text('notes'),
    createdAt: text('created_at'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_debts_user').on(table.userUid),
  ]
);

// 7. Investments
export const investments = pgTable(
  'investments',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    institution: text('institution').notNull(),
    assetName: text('asset_name').notNull(),
    assetType: text('asset_type').notNull().default('Renda Fixa'),
    initialBalance: doublePrecision('initial_balance').notNull().default(0),
    color: text('color').notNull().default('#10B981'),
    notes: text('notes'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_investments_user').on(table.userUid),
  ]
);

// 8. Investment Transactions
export const investmentTransactions = pgTable(
  'investment_transactions',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    investmentId: text('investment_id').notNull(),
    date: text('date').notNull(),
    type: text('type').notNull(),
    amount: doublePrecision('amount').notNull(),
    notes: text('notes'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_inv_tx_user_inv').on(table.userUid, table.investmentId),
  ]
);

// 9. Future Payments (Contas a Pagar / Receber)
export const futurePayments = pgTable(
  'future_payments',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    dueDate: text('due_date').notNull(),
    description: text('description').notNull(),
    expectedAmount: doublePrecision('expected_amount').notNull().default(0),
    category: text('category').notNull().default('Outros'),
    type: text('type'),
    paymentType: text('payment_type'),
    notes: text('notes'),
    status: text('status').notNull().default('Pendente'),
    paymentDate: text('payment_date'),
    paidAmount: doublePrecision('paid_amount'),
    paidBankAccountId: text('paid_bank_account_id'),
    currentInstallment: integer('current_installment'),
    totalInstallments: integer('total_installments'),
    installmentGroupId: text('installment_group_id'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_future_payments_user').on(table.userUid),
  ]
);

// 10. Open Finance Connections
export const openFinanceConnections = pgTable(
  'open_finance_connections',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    institutionCode: text('institution_code').notNull(),
    institutionName: text('institution_name').notNull(),
    logoColor: text('logo_color').notNull().default('#2563EB'),
    status: text('status').notNull().default('CONECTADO'),
    lastSync: text('last_sync').notNull().default(''),
    accountsLinkedCount: integer('accounts_linked_count').notNull().default(0),
    consentExpiresAt: text('consent_expires_at').notNull().default(''),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_open_finance_user').on(table.userUid),
  ]
);

// 11. Categories
export const categories = pgTable(
  'categories',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').notNull().default('Despesa'),
    color: text('color').notNull().default('#64748B'),
    description: text('description'),
    isSystem: boolean('is_system').default(false),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_categories_user').on(table.userUid),
  ]
);

// 12. Notification Settings (1 per user)
export const notificationSettings = pgTable('notification_settings', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  enabled: boolean('enabled').notNull().default(true),
  anticipationDays: integer('anticipation_days').notNull().default(3),
  alertOverdue: boolean('alert_overdue').notNull().default(true),
  alertCardInvoices: boolean('alert_card_invoices').notNull().default(true),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  emailAddress: text('email_address').notNull().default(''),
  emailSecondary: text('email_secondary'),
  emailFrequency: text('email_frequency').notNull().default('on_open'),
  webhookEnabled: boolean('webhook_enabled').notNull().default(false),
  webhookUrl: text('webhook_url').notNull().default(''),
  webhookFormat: text('webhook_format').notNull().default('generic_json'),
  webhookAuthToken: text('webhook_auth_token'),
  browserPushEnabled: boolean('browser_push_enabled').notNull().default(true),
  inAppSoundEnabled: boolean('in_app_sound_enabled').notNull().default(true),
  autoCheckOnAppOpen: boolean('auto_check_on_app_open').notNull().default(true),
  checkIntervalMinutes: integer('check_interval_minutes').notNull().default(60),
  lastCheckAt: text('last_check_at'),
  updatedAt: text('updated_at'),
});

// 13. Notification Logs
export const notificationLogs = pgTable(
  'notification_logs',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    timestamp: text('timestamp').notNull(),
    channel: text('channel').notNull(),
    recipient: text('recipient').notNull().default(''),
    title: text('title').notNull(),
    message: text('message').notNull(),
    paymentsCount: integer('payments_count').notNull().default(0),
    totalAmount: doublePrecision('total_amount').notNull().default(0),
    status: text('status').notNull().default('success'),
    httpStatus: integer('http_status'),
    responseMessage: text('response_message'),
    details: jsonb('details'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_notif_logs_user').on(table.userUid),
  ]
);

// 14. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    timestamp: text('timestamp').notNull(),
    userEmail: text('user_email'),
    action: text('action').notNull(),
    category: text('category').notNull(),
    severity: text('severity').notNull().default('INFO'),
    details: text('details').notNull(),
    ipAddress: text('ip_address'),
    metadata: jsonb('metadata'),
    updatedAt: text('updated_at'),
  },
  (table) => [
    primaryKey({ columns: [table.userUid, table.id] }),
    index('idx_audit_logs_user').on(table.userUid),
  ]
);

// 15. User Subscriptions (1 per user)
export const userSubscriptions = pgTable('user_subscriptions', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  planId: text('plan_id').notNull().default('FREE'),
  status: text('status').notNull().default('ACTIVE'),
  startedAt: text('started_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  autoRenew: boolean('auto_renew').notNull().default(false),
  asaasCustomerId: text('asaas_customer_id'),
  asaasSubscriptionId: text('asaas_subscription_id'),
  asaasPaymentId: text('asaas_payment_id'),
  paymentMethod: text('payment_method'),
  lastPaymentAmount: doublePrecision('last_payment_amount'),
  lastPaymentDate: text('last_payment_date'),
  invoiceUrl: text('invoice_url'),
  pixQrCodeBase64: text('pix_qr_code_base64'),
  pixCopyPaste: text('pix_copy_paste'),
  pixExpirationDate: text('pix_expiration_date'),
  updatedAt: text('updated_at'),
});

// 16. System Settings (e.g., admin_support, asaas_config)
export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: text('updated_at'),
});
