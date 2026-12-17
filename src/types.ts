/**
 * Types and interfaces for Financial Management & Open Finance App
 */

export type EntityId = string;

export type AccountType = 'Corrente' | 'Poupança' | 'Pagamentos' | 'Salário' | 'Outra';

export interface BankAccount {
  id: string;
  bankCode: string; // e.g., '341', '260', '001', '033', '237', '077'
  bankName: string; // e.g., 'Itaú Unibanco', 'Nubank', 'Banco do Brasil'
  agency: string; // e.g., '1420'
  accountNumber: string; // e.g., '38491-2'
  type: AccountType;
  initialBalance: number; // Saldo Inicial
  overdraftLimit?: number; // Limite de Cheque Especial (LIS / Crédito em Conta)
  color: string;
  icon?: string;
  openFinanceConnected?: boolean;
  lastSyncAt?: string;
}

export type TransactionType = 'PIX' | 'TED' | 'Boleto' | 'Cartão' | 'Tarifa' | 'Rendimento' | 'Outros';

export type TransactionCategory =
  | 'Alimentação'
  | 'Transporte'
  | 'Moradia'
  | 'Saúde'
  | 'Lazer'
  | 'Educação'
  | 'Salário'
  | 'Serviços'
  | 'Tarifa/Imposto'
  | 'Investimentos'
  | 'Rendimento'
  | 'Transferência'
  | 'Outros'
  | string;

export interface BankTransaction {
  id: string;
  accountId: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // positive = credit/income, negative = debit/expense
  category: TransactionCategory;
  type: TransactionType;
  status: 'Concluído' | 'Pendente';
  notes?: string;
  currentInstallment?: number;
  totalInstallments?: number;
  installmentGroupId?: string;
}

export type CardBrand = 'mastercard' | 'visa' | 'elo' | 'amex' | 'outras';

export interface CreditCard {
  id: string;
  name: string; // e.g., 'Itaú Personnalité Black'
  bankId?: string; // Linked bank account id
  bankName: string; // e.g., 'Itaú'
  totalLimit: number;
  closingDay: number; // Melhor dia de compra / fechamento (1-31)
  dueDay: number; // Dia de vencimento da fatura (1-31)
  brand: CardBrand;
  lastFourDigits: string;
  color: string;
}

export interface CardTransaction {
  id: string;
  cardId: string;
  date: string; // YYYY-MM-DD (Data da Parcela / Vencimento no Mês)
  purchaseDate?: string; // YYYY-MM-DD (Data da Compra Original)
  description: string;
  amount: number; // Expense value (positive or negative)
  category: TransactionCategory;
  currentInstallment: number; // e.g., 2
  totalInstallments: number; // e.g., 10 (2/10)
  invoiceMonth: string; // YYYY-MM (e.g. "2026-08")
  status: 'Faturado' | 'Aberto' | 'Futuro';
  purchaseGroupId?: string; // Groups installments of the same purchase
}

export type AssetType = 'Renda Fixa' | 'Ações' | 'FIIs' | 'Fundos' | 'Tesouro Direto' | 'Cripto' | 'Outros';

export interface Investment {
  id: string;
  institution: string; // e.g., 'XP Investimentos', 'BTG Pactual'
  assetName: string; // e.g., 'CDB 110% CDI Itaú'
  assetType: AssetType;
  initialBalance: number; // Aporte/Saldo inicial
  color: string;
  notes?: string;
}

export type InvestmentMovementType =
  | 'Aporte'
  | 'Resgate'
  | 'Rendimento'
  | 'Provento/Dividendo'
  | 'Taxa/Custódia';

export interface InvestmentTransaction {
  id: string;
  investmentId: string;
  date: string; // YYYY-MM-DD
  type: InvestmentMovementType;
  amount: number; // positive for Aporte/Rendimento, negative for Resgate/Taxa
  notes?: string;
}

export interface OpenFinanceConnection {
  id: string;
  institutionCode: string;
  institutionName: string;
  logoColor: string;
  status: 'CONECTADO' | 'PENDENTE' | 'ERRO' | 'SINCRONIZANDO';
  lastSync: string;
  accountsLinkedCount: number;
  consentExpiresAt: string;
}

export interface ParsedStatementItem {
  id: string;
  date: string;
  description: string;
  amount: number;
  isExpense: boolean;
  category: TransactionCategory;
  type: TransactionType;
  currentInstallment?: number;
  totalInstallments?: number;
  invoiceMonth?: string;
  selectedTargetId?: string; // accountId or cardId or investmentId
}

export type PaymentStatus = 'Pendente' | 'Pago' | 'Em Aberto';
export type PaymentNature = 'Pagar' | 'Receber';

export interface Debt {
  id: string;
  creditor: string; // Credor (ex: Banco Itaú, Caixa Econômica, Santander, Financiamento, etc.)
  loanAmount: number; // Valor do Empréstimo (Total)
  dueDate: string; // Vencimento (ex: "Dia 10" ou "2026-08-10")
  totalInstallments: number; // Número de Parcelas (ex: 24, 36, 48)
  currentInstallment?: number; // Parcela Atual / Paga (ex: 5)
  installmentAmount: number; // Valor da Parcela (ex: 850.00)
  category?: string; // Categoria (ex: Empréstimo Pessoal, Financiamento Imobiliário, Financiamento Veicular, Consignado)
  status?: 'Ativo' | 'Quitado' | 'Pendente';
  startDate?: string; // Data de Início / Contratação
  interestRate?: string; // Taxa de juros (ex: 1.49% a.m.)
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FuturePayment {
  id: string;
  dueDate: string; // YYYY-MM-DD (Data de Vencimento)
  description: string;
  expectedAmount: number;
  category: TransactionCategory;
  type?: PaymentNature; // 'Pagar' (Despesa / Saída) ou 'Receber' (Receita / Entrada)
  paymentType?: PaymentNature;
  notes?: string;
  status: PaymentStatus;
  paymentDate?: string; // YYYY-MM-DD (when paid/received)
  paidAmount?: number; // actual amount paid/received
  paidBankAccountId?: string; // bank account used for payment/deposit
  currentInstallment?: number;
  totalInstallments?: number;
  installmentGroupId?: string;
}

export type NotificationChannel = 'email' | 'webhook' | 'browser' | 'in_app';
export type WebhookFormat = 'generic_json' | 'discord' | 'slack' | 'telegram';

export interface NotificationSettings {
  enabled: boolean;
  anticipationDays: number; // default: 3 (< 3 dias)
  alertOverdue: boolean;
  alertCardInvoices: boolean;
  // Email Channel
  emailEnabled: boolean;
  emailAddress: string;
  emailSecondary?: string;
  emailFrequency: 'instant' | 'daily' | 'on_open';
  // Webhook Channel
  webhookEnabled: boolean;
  webhookUrl: string;
  webhookFormat: WebhookFormat;
  webhookAuthToken?: string;
  // Browser & In-App
  browserPushEnabled: boolean;
  inAppSoundEnabled: boolean;
  // Automation
  autoCheckOnAppOpen: boolean;
  checkIntervalMinutes: number;
  lastCheckAt?: string;
}

export interface NotificationLog {
  id: string;
  timestamp: string; // ISO string
  channel: NotificationChannel | 'manual';
  recipient: string;
  title: string;
  message: string;
  paymentsCount: number;
  totalAmount: number;
  status: 'success' | 'warning' | 'error';
  httpStatus?: number;
  responseMessage?: string;
  details?: Array<{
    description: string;
    dueDate: string;
    amount: number;
    daysLeft: number;
    isOverdue: boolean;
  }>;
}

export interface CategoryItem {
  id: string;
  name: string;
  type: 'Despesa' | 'Receita' | 'Ambos';
  color: string;
  description?: string;
  isSystem?: boolean;
}

export interface AuditLogItem {
  id: string;
  timestamp: string; // ISO string
  userId?: string;
  userEmail?: string;
  action: string;
  category: 'AUTH' | 'TRANSACTION' | 'ACCOUNT' | 'DEBT' | 'SECURITY' | 'STRESS_TEST' | 'SYSTEM';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  details: string;
  ipAddress?: string;
  metadata?: Record<string, any>;
}

export interface StressTestMetrics {
  totalItems: number;
  batchCount: number;
  durationMs: number;
  throughputOpsSec: number;
  successCount: number;
  errorCount: number;
  timestamp: string;
  targetEntity: 'bank_transactions' | 'card_transactions' | 'debts' | 'all';
}

export type ActiveTab =
  | 'dashboard'
  | 'accounts'
  | 'cards'
  | 'debts'
  | 'investments'
  | 'future-payments'
  | 'smart-reader'
  | 'open-finance'
  | 'notifications'
  | 'categories'
  | 'settings'
  | 'security'
  | 'subscription'
  | 'admin-users';

export * from './types/subscription';

