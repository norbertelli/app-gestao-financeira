import React, { useState, useEffect } from 'react';
import {
  ActiveTab,
  BankAccount,
  BankTransaction,
  CreditCard,
  CardTransaction,
  Investment,
  InvestmentTransaction,
  FuturePayment,
  OpenFinanceConnection,
  ParsedStatementItem,
  CategoryItem,
  NotificationSettings,
  NotificationLog,
  Debt,
  AuditLogItem,
} from './types';
import {
  INITIAL_BANK_ACCOUNTS,
  INITIAL_BANK_TRANSACTIONS,
  INITIAL_CREDIT_CARDS,
  INITIAL_CARD_TRANSACTIONS,
  INITIAL_INVESTMENTS,
  INITIAL_INVESTMENT_TRANSACTIONS,
  INITIAL_FUTURE_PAYMENTS,
  INITIAL_OPEN_FINANCE_CONNECTIONS,
  INITIAL_CATEGORIES,
  INITIAL_NOTIFICATION_SETTINGS,
  INITIAL_NOTIFICATION_LOGS,
  INITIAL_DEBTS,
} from './data/initialData';
import { RotateCcw } from 'lucide-react';
import { calculateTotalNetWorth, isArtifactTransaction } from './utils/financeUtils';
import { getUpcomingBillsAlerts } from './services/reminderService';
import {
  DEBT_TRANSFER_ADVANCE_DAYS,
  buildDebtAutoPaymentId,
  buildFuturePaymentFromDebt,
  dismissDebtTransferId,
  extractLinkedDebtId,
  findDebtsDueForAutoTransfer,
  hasTransferredPaymentForDebt,
  resolveNextDebtDueDate,
  undismissDebtTransferId,
} from './utils/debtTransferUtils';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { BankAccountsView } from './components/BankAccountsView';
import { CreditCardsView } from './components/CreditCardsView';
import { DebtsView } from './components/DebtsView';
import { InvestmentsView } from './components/InvestmentsView';
import { FuturePaymentsView } from './components/FuturePaymentsView';
import { SmartReaderView } from './components/SmartReaderView';
import { OpenFinanceView } from './components/OpenFinanceView';
import { CategoriesView } from './components/CategoriesView';
import { NotificationSettingsView } from './components/NotificationSettingsView';
import { SecurityAuditView } from './components/SecurityAuditView';
import { StatementAuditModal } from './components/StatementAuditModal';
import { MultiUserSyncModal } from './components/MultiUserSyncModal';
import { CloudSyncBanner } from './components/CloudSyncBanner';
import { AuthView } from './components/AuthView';
import { FloatingWhatsAppSupport } from './components/WhatsAppSupport';
import { SubscriptionView } from './components/SubscriptionView';
import { AdminSubscribersView } from './components/AdminSubscribersView';
import { UpgradePromptModal } from './components/UpgradePromptModal';
import { useAuth } from './context/AuthContext';

import {
  subscribeBankAccounts,
  saveBankAccountDoc,
  deleteBankAccountDoc,
  subscribeBankTransactions,
  saveBankTransactionDoc,
  deleteBankTransactionDoc,
  subscribeCreditCards,
  saveCreditCardDoc,
  deleteCreditCardDoc,
  subscribeCardTransactions,
  saveCardTransactionDoc,
  deleteCardTransactionDoc,
  subscribeDebts,
  saveDebtDoc,
  deleteDebtDoc,
  subscribeInvestments,
  saveInvestmentDoc,
  deleteInvestmentDoc,
  subscribeInvestmentTransactions,
  saveInvestmentTransactionDoc,
  deleteInvestmentTransactionDoc,
  subscribeFuturePayments,
  saveFuturePaymentDoc,
  deleteFuturePaymentDoc,
  subscribeOpenFinanceConnections,
  saveOpenFinanceConnectionDoc,
  deleteOpenFinanceConnectionDoc,
  subscribeCategories,
  saveCategoryDoc,
  deleteCategoryDoc,
  subscribeNotificationSettings,
  saveNotificationSettingsDoc,
  subscribeNotificationLogs,
  saveNotificationLogDoc,
  subscribeAuditLogs,
  seedInitialUserData,
  checkAndSeedUserData,
  clearUserTableCollection,
  clearAccountTransactions,
  clearCardTransactions,
  clearInvestmentTransactions,
  safeStorage,
  saveBankTransactionsBatch,
  saveCardTransactionsBatch,
  zeroUserFinancialData,
} from './services/firebase';
import {
  importUserDataFromLegacyFirestore,
  isCloudSqlStillDefaultSeed,
  hasCompletedLegacyFirestoreMigration,
  LegacyFirestoreImportSummary,
} from './services/firestoreMigration';

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Map<string, T>();
  for (const item of items) {
    if (item && typeof item.id === 'string' && item.id.trim()) {
      seen.set(item.id, item);
    }
  }
  return Array.from(seen.values());
}

function upsertById<T extends { id: string }>(items: T[], item: T, prepend = false): T[] {
  const idx = items.findIndex((x) => x.id === item.id);
  if (idx >= 0) {
    return items.map((x, i) => (i === idx ? item : x));
  }
  return prepend ? [item, ...items] : [...items, item];
}

function upsertManyById<T extends { id: string }>(
  items: T[],
  newItems: T[],
  prepend = false
): T[] {
  const existingIds = new Set(items.map((x) => x.id));
  const incomingMap = new Map<string, T>();
  for (const it of newItems) {
    if (it && typeof it.id === 'string' && it.id.trim()) {
      incomingMap.set(it.id, it);
    }
  }
  const updatedExisting = items.map((x) => (incomingMap.has(x.id) ? incomingMap.get(x.id)! : x));
  const brandNew = Array.from(incomingMap.values()).filter((x) => !existingIds.has(x.id));
  return prepend ? [...brandNew, ...updatedExisting] : [...updatedExisting, ...brandNew];
}

export default function App() {
  const { user, loading, isAdmin, triggerSyncNotification } = useAuth();

  // State initialized from local storage cache or defaults
  const [accounts, setAccounts] = useState<BankAccount[]>(() => {
    const saved = safeStorage.getItem('finflow_accounts');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return dedupeById(parsed);
      } catch (_) {}
    }
    return INITIAL_BANK_ACCOUNTS;
  });

  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>(() => {
    const saved = safeStorage.getItem('finflow_bank_txs');
    let list: BankTransaction[] = INITIAL_BANK_TRANSACTIONS;
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) list = parsed;
      } catch (_) {}
    }
    return dedupeById(list).filter((tx) => !isArtifactTransaction(tx.description));
  });

  const [cards, setCards] = useState<CreditCard[]>(() => {
    const saved = safeStorage.getItem('finflow_cards');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return dedupeById(parsed);
      } catch (_) {}
    }
    return INITIAL_CREDIT_CARDS;
  });

  const [cardTransactions, setCardTransactions] = useState<CardTransaction[]>(() => {
    const saved = safeStorage.getItem('finflow_card_txs');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((t: any) => !isArtifactTransaction(t.description));
      } catch (_) {}
    }
    return INITIAL_CARD_TRANSACTIONS;
  });

  const [debts, setDebts] = useState<Debt[]>(() => {
    const saved = safeStorage.getItem('finflow_debts');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return INITIAL_DEBTS;
  });

  const [investments, setInvestments] = useState<Investment[]>(() => {
    const saved = safeStorage.getItem('finflow_investments');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return INITIAL_INVESTMENTS;
  });

  const [investmentTransactions, setInvestmentTransactions] = useState<InvestmentTransaction[]>(() => {
    const saved = safeStorage.getItem('finflow_inv_txs');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return INITIAL_INVESTMENT_TRANSACTIONS;
  });

  const [futurePayments, setFuturePayments] = useState<FuturePayment[]>(() => {
    const saved = safeStorage.getItem('finflow_future_payments');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return INITIAL_FUTURE_PAYMENTS;
  });

  const [openFinanceConnections, setOpenFinanceConnections] = useState<OpenFinanceConnection[]>(() => {
    const saved = safeStorage.getItem('finflow_of_connections');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return INITIAL_OPEN_FINANCE_CONNECTIONS;
  });

  const [categories, setCategories] = useState<CategoryItem[]>(() => {
    const saved = safeStorage.getItem('finflow_categories');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return INITIAL_CATEGORIES;
  });

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() => {
    const saved = safeStorage.getItem('finflow_notification_settings');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (_) {}
    }
    return INITIAL_NOTIFICATION_SETTINGS;
  });

  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>(() => {
    const saved = safeStorage.getItem('finflow_notification_logs');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return INITIAL_NOTIFICATION_LOGS;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  // Statement Audit Modal state
  const [auditModal, setAuditModal] = useState<{
    isOpen: boolean;
    entityType: 'bank' | 'card' | 'investment';
    bankAccount?: BankAccount;
    creditCard?: CreditCard;
    investment?: Investment;
  }>({
    isOpen: false,
    entityType: 'bank',
  });

  // Automatically delete and remove any existing statement artifacts (Saldo do Dia, Conta / Débito, Movimentações de, Compra / Débito)
  useEffect(() => {
    const toRemoveBank = bankTransactions.filter((tx) => isArtifactTransaction(tx.description));
    if (toRemoveBank.length > 0) {
      const removeIds = new Set(toRemoveBank.map((t) => t.id));
      const cleaned = bankTransactions.filter((t) => !removeIds.has(t.id));
      setBankTransactions(cleaned);
      safeStorage.setItem('finflow_bank_txs', JSON.stringify(cleaned));
      if (user) {
        toRemoveBank.forEach((t) => deleteBankTransactionDoc(user.uid, t.id));
      }
    }

    const toRemoveCard = cardTransactions.filter((tx) => isArtifactTransaction(tx.description));
    if (toRemoveCard.length > 0) {
      const removeIds = new Set(toRemoveCard.map((t) => t.id));
      const cleaned = cardTransactions.filter((t) => !removeIds.has(t.id));
      setCardTransactions(cleaned);
      safeStorage.setItem('finflow_card_txs', JSON.stringify(cleaned));
      if (user) {
        toRemoveCard.forEach((t) => deleteCardTransactionDoc(user.uid, t.id));
      }
    }

    // Auto-repair any inverted positive invoice payments in bank transactions (must be negative/expenses)
    const invertedBankTxs = bankTransactions.filter((tx) => {
      const d = (tx.description || '').toLowerCase();
      const isInvoiceOrCardPayment =
        (d.includes('pagamento de fatura') ||
         d.includes('pagto fatura') ||
         d.includes('pgto fatura') ||
         d.includes('fatura cartao') ||
         d.includes('fatura cartão') ||
         (d.includes('pagamento') && d.includes('cartao')) ||
         (d.includes('pagamento') && d.includes('cartão')) ||
         (d.includes('pagto') && d.includes('cartao')) ||
         (d.includes('pagto') && d.includes('cartão')) ||
         (d.includes('pgto') && d.includes('cartao')) ||
         (d.includes('pgto') && d.includes('cartão'))) &&
        !d.includes('recebimento') &&
        !d.includes('estorno');
      return isInvoiceOrCardPayment && tx.amount > 0;
    });

    if (invertedBankTxs.length > 0) {
      const invertedIds = new Set(invertedBankTxs.map((t) => t.id));
      const corrected = bankTransactions.map((tx) => {
        if (invertedIds.has(tx.id)) {
          const fixedTx: BankTransaction = {
            ...tx,
            amount: -Math.abs(tx.amount),
          };
          if (user) {
            saveBankTransactionDoc(user.uid, fixedTx);
          }
          return fixedTx;
        }
        return tx;
      });
      setBankTransactions(corrected);
      safeStorage.setItem('finflow_bank_txs', JSON.stringify(corrected));
    }
  }, [bankTransactions, cardTransactions, user]);

  // Real-Time Firebase Subscriptions when Authenticated
  useEffect(() => {
    if (!user) return;

    // Seed on first-time user login only if database was not initialized yet, preserving any local edits
    checkAndSeedUserData(user.uid, {
      accounts: accounts.length > 0 ? accounts : INITIAL_BANK_ACCOUNTS,
      bankTransactions: bankTransactions.length > 0 ? bankTransactions : INITIAL_BANK_TRANSACTIONS,
      cards: cards.length > 0 ? cards : INITIAL_CREDIT_CARDS,
      cardTransactions: cardTransactions.length > 0 ? cardTransactions : INITIAL_CARD_TRANSACTIONS,
      debts: debts.length > 0 ? debts : INITIAL_DEBTS,
      investments: investments.length > 0 ? investments : INITIAL_INVESTMENTS,
      investmentTransactions: investmentTransactions.length > 0 ? investmentTransactions : INITIAL_INVESTMENT_TRANSACTIONS,
      futurePayments: futurePayments.length > 0 ? futurePayments : INITIAL_FUTURE_PAYMENTS,
      openFinanceConnections: openFinanceConnections.length > 0 ? openFinanceConnections : INITIAL_OPEN_FINANCE_CONNECTIONS,
      categories: categories.length > 0 ? categories : INITIAL_CATEGORIES,
      notificationSettings: notificationSettings || INITIAL_NOTIFICATION_SETTINGS,
      notificationLogs: notificationLogs.length > 0 ? notificationLogs : INITIAL_NOTIFICATION_LOGS,
    });

    let autoMigrationAttempted = false;
    const unsubAccounts = subscribeBankAccounts(user.uid, (data) => {
      const uniqueAccs = dedupeById(data);
      setAccounts(uniqueAccs);
      safeStorage.setItem('finflow_accounts', JSON.stringify(uniqueAccs));
      triggerSyncNotification();

      if (
        !autoMigrationAttempted &&
        !hasCompletedLegacyFirestoreMigration(user.uid) &&
        isCloudSqlStillDefaultSeed(uniqueAccs, cards)
      ) {
        autoMigrationAttempted = true;
        importUserDataFromLegacyFirestore(user.uid, { replaceExisting: true }).catch((err) => {
          console.warn('Auto-migration from legacy Firestore skipped:', err);
        });
      }
    });

    const unsubBankTxs = subscribeBankTransactions(user.uid, (data) => {
      const toDelete: string[] = [];
      const sanitized = data
        .filter((tx) => {
          if (isArtifactTransaction(tx.description)) {
            toDelete.push(tx.id);
            return false;
          }
          return true;
        })
        .map((tx) => {
          const d = (tx.description || '').toLowerCase();
          const isInvoiceOrCardPayment =
            (d.includes('pagamento de fatura') ||
             d.includes('pagto fatura') ||
             d.includes('pgto fatura') ||
             d.includes('fatura cartao') ||
             d.includes('fatura cartão') ||
             (d.includes('pagamento') && d.includes('cartao')) ||
             (d.includes('pagamento') && d.includes('cartão')) ||
             (d.includes('pagto') && d.includes('cartao')) ||
             (d.includes('pagto') && d.includes('cartão')) ||
             (d.includes('pgto') && d.includes('cartao')) ||
             (d.includes('pgto') && d.includes('cartão'))) &&
            !d.includes('recebimento') &&
            !d.includes('estorno');
          if (isInvoiceOrCardPayment && tx.amount > 0) {
            const fixedTx = { ...tx, amount: -Math.abs(tx.amount) };
            if (user) {
              saveBankTransactionDoc(user.uid, fixedTx);
            }
            return fixedTx;
          }
          return tx;
        });

      if (toDelete.length > 0 && user) {
        toDelete.forEach((id) => deleteBankTransactionDoc(user.uid, id));
      }
      setBankTransactions(sanitized);
      safeStorage.setItem('finflow_bank_txs', JSON.stringify(sanitized));
    });

    const unsubCards = subscribeCreditCards(user.uid, (data) => {
      const uniqueCards = dedupeById(data);
      setCards(uniqueCards);
      safeStorage.setItem('finflow_cards', JSON.stringify(uniqueCards));
    });

    const unsubCardTxs = subscribeCardTransactions(user.uid, (data) => {
      const toDelete: string[] = [];
      const sanitized = data.filter((tx) => {
        if (isArtifactTransaction(tx.description)) {
          toDelete.push(tx.id);
          return false;
        }
        return true;
      });
      if (toDelete.length > 0 && user) {
        toDelete.forEach((id) => deleteCardTransactionDoc(user.uid, id));
      }
      setCardTransactions(sanitized);
      safeStorage.setItem('finflow_card_txs', JSON.stringify(sanitized));
    });

    const unsubDebts = subscribeDebts(user.uid, (data) => {
      setDebts(data);
      safeStorage.setItem('finflow_debts', JSON.stringify(data));
    });

    const unsubInvs = subscribeInvestments(user.uid, (data) => {
      setInvestments(data);
      safeStorage.setItem('finflow_investments', JSON.stringify(data));
    });

    const unsubInvTxs = subscribeInvestmentTransactions(user.uid, (data) => {
      setInvestmentTransactions(data);
      safeStorage.setItem('finflow_inv_txs', JSON.stringify(data));
    });

    const unsubFuturePmts = subscribeFuturePayments(user.uid, (data) => {
      setFuturePayments(data);
      safeStorage.setItem('finflow_future_payments', JSON.stringify(data));
    });

    const unsubOpenFin = subscribeOpenFinanceConnections(user.uid, (data) => {
      setOpenFinanceConnections(data);
      safeStorage.setItem('finflow_of_connections', JSON.stringify(data));
    });

    const unsubCats = subscribeCategories(user.uid, (data) => {
      setCategories(data);
      safeStorage.setItem('finflow_categories', JSON.stringify(data));
    });

    const unsubSettings = subscribeNotificationSettings(user.uid, (data) => {
      if (data) {
        setNotificationSettings(data);
        safeStorage.setItem('finflow_notification_settings', JSON.stringify(data));
      }
    });

    const unsubLogs = subscribeNotificationLogs(user.uid, (data) => {
      setNotificationLogs(data);
      safeStorage.setItem('finflow_notification_logs', JSON.stringify(data));
    });

    const unsubAudit = subscribeAuditLogs(user.uid, (data) => {
      setAuditLogs(data);
    });

    return () => {
      unsubAccounts();
      unsubBankTxs();
      unsubCards();
      unsubCardTxs();
      unsubDebts();
      unsubInvs();
      unsubInvTxs();
      unsubFuturePmts();
      unsubOpenFin();
      unsubCats();
      unsubSettings();
      unsubLogs();
      unsubAudit();
    };
  }, [user]);

  // Persist all state changes immediately to local storage cache so reloads/restarts never revert
  useEffect(() => {
    safeStorage.setItem('finflow_accounts', JSON.stringify(accounts));
  }, [accounts]);

  useEffect(() => {
    safeStorage.setItem('finflow_bank_txs', JSON.stringify(bankTransactions));
  }, [bankTransactions]);

  useEffect(() => {
    safeStorage.setItem('finflow_cards', JSON.stringify(cards));
  }, [cards]);

  useEffect(() => {
    safeStorage.setItem('finflow_card_txs', JSON.stringify(cardTransactions));
  }, [cardTransactions]);

  useEffect(() => {
    safeStorage.setItem('finflow_debts', JSON.stringify(debts));
  }, [debts]);

  useEffect(() => {
    safeStorage.setItem('finflow_investments', JSON.stringify(investments));
  }, [investments]);

  useEffect(() => {
    safeStorage.setItem('finflow_inv_txs', JSON.stringify(investmentTransactions));
  }, [investmentTransactions]);

  useEffect(() => {
    safeStorage.setItem('finflow_future_payments', JSON.stringify(futurePayments));
  }, [futurePayments]);

  useEffect(() => {
    safeStorage.setItem('finflow_of_connections', JSON.stringify(openFinanceConnections));
  }, [openFinanceConnections]);

  useEffect(() => {
    safeStorage.setItem('finflow_categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    safeStorage.setItem('finflow_notification_settings', JSON.stringify(notificationSettings));
  }, [notificationSettings]);

  useEffect(() => {
    safeStorage.setItem('finflow_notification_logs', JSON.stringify(notificationLogs));
  }, [notificationLogs]);

  // Automatic transfer: 5 days before a Debt/Loan installment is due, transfer it to Future Payments (Contas a Pagar)
  useEffect(() => {
    if (!debts || debts.length === 0) return;

    const toTransfer = findDebtsDueForAutoTransfer(
      debts,
      futurePayments,
      DEBT_TRANSFER_ADVANCE_DAYS
    );
    if (toTransfer.length === 0) return;

    setFuturePayments((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const uniqueNew = toTransfer.filter((p) => !existingIds.has(p.id));
      if (uniqueNew.length === 0) return prev;
      if (user) {
        uniqueNew.forEach((pmt) => {
          saveFuturePaymentDoc(user.uid, pmt).catch((err) =>
            console.warn('Error persisting auto-transferred debt payment:', err)
          );
        });
      }
      return [...prev, ...uniqueNew];
    });
  }, [debts, futurePayments, user]);

  // Migration Helper: Force push local state to Cloud SQL PostgreSQL
  const handleMigrateLocalToCloud = async () => {
    if (!user) return;
    await seedInitialUserData(user.uid, {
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
      notificationSettings,
      notificationLogs,
    });
    triggerSyncNotification();
  };

  // Manual Import from Legacy Firebase Firestore -> Cloud SQL PostgreSQL
  const handleImportFromFirestore = async (): Promise<LegacyFirestoreImportSummary> => {
    if (!user) {
      throw new Error('Faça login com sua conta para importar dados do Firestore.');
    }
    const summary = await importUserDataFromLegacyFirestore(user.uid, { replaceExisting: true });
    if (summary.imported) {
      triggerSyncNotification();
    }
    return summary;
  };

  // Export full backup as JSON file
  const handleExportBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 2,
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
      notificationSettings,
      notificationLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Import full backup from JSON file and persist to Cloud SQL PostgreSQL
  const handleImportBackupJson = async (rawJson: string): Promise<string> => {
    let parsed: any;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error('Arquivo JSON inválido. Verifique o arquivo selecionado.');
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Estrutura de backup inválida.');
    }

    const nextAccounts = Array.isArray(parsed.accounts) ? dedupeById<BankAccount>(parsed.accounts) : accounts;
    const nextBankTxs = Array.isArray(parsed.bankTransactions)
      ? dedupeById<BankTransaction>(parsed.bankTransactions)
      : bankTransactions;
    const nextCards = Array.isArray(parsed.cards) ? dedupeById<CreditCard>(parsed.cards) : cards;
    const nextCardTxs = Array.isArray(parsed.cardTransactions)
      ? dedupeById<CardTransaction>(parsed.cardTransactions)
      : cardTransactions;
    const nextDebts = Array.isArray(parsed.debts) ? dedupeById<Debt>(parsed.debts) : debts;
    const nextInvs = Array.isArray(parsed.investments) ? dedupeById<Investment>(parsed.investments) : investments;
    const nextInvTxs = Array.isArray(parsed.investmentTransactions)
      ? dedupeById<InvestmentTransaction>(parsed.investmentTransactions)
      : investmentTransactions;
    const nextFuture = Array.isArray(parsed.futurePayments)
      ? dedupeById<FuturePayment>(parsed.futurePayments)
      : futurePayments;
    const nextOf = Array.isArray(parsed.openFinanceConnections)
      ? dedupeById<OpenFinanceConnection>(parsed.openFinanceConnections)
      : openFinanceConnections;
    const nextCats = Array.isArray(parsed.categories) ? dedupeById<CategoryItem>(parsed.categories) : categories;
    const nextSettings = parsed.notificationSettings || notificationSettings;
    const nextLogs = Array.isArray(parsed.notificationLogs) ? parsed.notificationLogs : notificationLogs;

    if (user) {
      await zeroUserFinancialData(user.uid);
      await seedInitialUserData(user.uid, {
        accounts: nextAccounts,
        bankTransactions: nextBankTxs,
        cards: nextCards,
        cardTransactions: nextCardTxs,
        debts: nextDebts,
        investments: nextInvs,
        investmentTransactions: nextInvTxs,
        futurePayments: nextFuture,
        openFinanceConnections: nextOf,
        categories: nextCats,
        notificationSettings: nextSettings,
        notificationLogs: nextLogs,
      });
    }

    setAccounts(nextAccounts);
    setBankTransactions(nextBankTxs);
    setCards(nextCards);
    setCardTransactions(nextCardTxs);
    setDebts(nextDebts);
    setInvestments(nextInvs);
    setInvestmentTransactions(nextInvTxs);
    setFuturePayments(nextFuture);
    setOpenFinanceConnections(nextOf);
    setCategories(nextCats);
    setNotificationSettings(nextSettings);
    setNotificationLogs(nextLogs);
    triggerSyncNotification();

    return `Backup restaurado com sucesso: ${nextAccounts.length} conta(s), ${nextCards.length} cartão(ões), ${nextBankTxs.length + nextCardTxs.length} lançamento(s) e ${nextDebts.length} dívida(s).`;
  };

  // Calculate Net Worth for Navbar summary
  const { netWorth } = calculateTotalNetWorth(
    accounts,
    bankTransactions,
    cards,
    cardTransactions,
    investments,
    investmentTransactions
  );

  // Monitor upcoming bills (< 3 days) for badge alerts
  const urgentBillsAlerts = getUpcomingBillsAlerts(futurePayments, notificationSettings);

  // Handlers for Notification Settings & Logs
  const handleUpdateNotificationSettings = (newSettings: NotificationSettings) => {
    setNotificationSettings(newSettings);
    if (user) {
      saveNotificationSettingsDoc(user.uid, newSettings);
    }
  };

  const handleAddNotificationLog = (log: NotificationLog) => {
    setNotificationLogs((prev) => [log, ...prev]);
    if (user) {
      saveNotificationLogDoc(user.uid, log);
    }
  };

  const handleClearNotificationLogs = () => {
    setNotificationLogs([]);
    safeStorage.setItem('finflow_notification_logs', JSON.stringify([]));
  };

  // Handlers for Accounts (CRUD)
  const handleAddAccount = (acc: Omit<BankAccount, 'id'>) => {
    const newAcc: BankAccount = {
      ...acc,
      id: `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    if (user) {
      saveBankAccountDoc(user.uid, newAcc);
    }
    setAccounts((prev) => upsertById(prev, newAcc));
  };

  const handleEditAccount = (updatedAcc: BankAccount) => {
    if (user) {
      saveBankAccountDoc(user.uid, updatedAcc);
    }
    setAccounts((prev) => prev.map((a) => (a.id === updatedAcc.id ? updatedAcc : a)));
  };

  const handleDeleteAccount = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    const linkedCardIds = new Set(cards.filter((c) => c.bankId === cleanId).map((c) => c.id));
    if (user) {
      deleteBankAccountDoc(user.uid, cleanId);
      bankTransactions.filter((t) => t.accountId === cleanId).forEach((t) => deleteBankTransactionDoc(user.uid, t.id));
      if (linkedCardIds.size > 0) {
        cards.filter((c) => linkedCardIds.has(c.id)).forEach((c) => deleteCreditCardDoc(user.uid, c.id));
        cardTransactions.filter((t) => linkedCardIds.has(t.cardId)).forEach((t) => deleteCardTransactionDoc(user.uid, t.id));
      }
    }
    setAccounts((prev) => prev.filter((a) => a.id !== cleanId));
    setBankTransactions((prev) => prev.filter((t) => t.accountId !== cleanId));

    if (linkedCardIds.size > 0) {
      setCards((prev) => prev.filter((c) => !linkedCardIds.has(c.id)));
      setCardTransactions((prev) => prev.filter((t) => !linkedCardIds.has(t.cardId)));
    }
  };

  const handleAddBankTx = (tx: Omit<BankTransaction, 'id'>) => {
    const newTx: BankTransaction = {
      ...tx,
      id: `tx_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    };
    if (user) {
      saveBankTransactionDoc(user.uid, newTx);
    }
    setBankTransactions((prev) => upsertById(prev, newTx, true));
  };

  const handleAddBankTxs = (txs: Omit<BankTransaction, 'id'>[]) => {
    const newTxs: BankTransaction[] = txs.map((tx, idx) => ({
      ...tx,
      id: `tx_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
    }));
    if (user) {
      newTxs.forEach((t) => saveBankTransactionDoc(user.uid, t));
    }
    setBankTransactions((prev) => upsertManyById(prev, newTxs, true));
  };

  const handleEditBankTx = (updatedTx: BankTransaction) => {
    if (user) {
      saveBankTransactionDoc(user.uid, updatedTx);
    }
    setBankTransactions((prev) => prev.map((t) => (t.id === updatedTx.id ? updatedTx : t)));
  };

  const handleDeleteBankTx = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    if (user) {
      deleteBankTransactionDoc(user.uid, cleanId);
    }
    setBankTransactions((prev) => prev.filter((t) => t.id !== cleanId));
  };

  // Handlers for Cards (CRUD)
  const handleAddCard = (card: Omit<CreditCard, 'id'>) => {
    const newCard: CreditCard = {
      ...card,
      id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    if (user) {
      saveCreditCardDoc(user.uid, newCard);
    }
    setCards((prev) => upsertById(prev, newCard));
  };

  const handleEditCard = (updatedCard: CreditCard) => {
    if (user) {
      saveCreditCardDoc(user.uid, updatedCard);
    }
    setCards((prev) => prev.map((c) => (c.id === updatedCard.id ? updatedCard : c)));
  };

  const handleDeleteCard = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    if (user) {
      deleteCreditCardDoc(user.uid, cleanId);
      cardTransactions.filter((t) => t.cardId === cleanId).forEach((t) => deleteCardTransactionDoc(user.uid, t.id));
    }
    setCards((prev) => prev.filter((c) => c.id !== cleanId));
    setCardTransactions((prev) => prev.filter((t) => t.cardId !== cleanId));
  };

  const handleAddCardTx = (tx: Omit<CardTransaction, 'id'>) => {
    const newTx: CardTransaction = {
      ...tx,
      id: `ctx_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    };
    if (user) {
      saveCardTransactionDoc(user.uid, newTx);
    }
    setCardTransactions((prev) => upsertById(prev, newTx, true));
  };

  const handleEditCardTx = (updatedTx: CardTransaction) => {
    if (user) {
      saveCardTransactionDoc(user.uid, updatedTx);
    }
    setCardTransactions((prev) => prev.map((t) => (t.id === updatedTx.id ? updatedTx : t)));
  };

  const handleDeleteCardTx = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    if (user) {
      deleteCardTransactionDoc(user.uid, cleanId);
    }
    setCardTransactions((prev) => prev.filter((t) => t.id !== cleanId));
  };

  // Handlers for Investments (CRUD)
  const handleAddInvestment = (inv: Omit<Investment, 'id'>) => {
    const newInv: Investment = {
      ...inv,
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    if (user) {
      saveInvestmentDoc(user.uid, newInv);
    }
    setInvestments((prev) => upsertById(prev, newInv));
  };

  const handleEditInvestment = (updatedInv: Investment) => {
    if (user) {
      saveInvestmentDoc(user.uid, updatedInv);
    }
    setInvestments((prev) => prev.map((i) => (i.id === updatedInv.id ? updatedInv : i)));
  };

  const handleDeleteInvestment = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    if (user) {
      deleteInvestmentDoc(user.uid, cleanId);
      investmentTransactions.filter((t) => t.investmentId === cleanId).forEach((t) => deleteInvestmentTransactionDoc(user.uid, t.id));
    }
    setInvestments((prev) => prev.filter((i) => i.id !== cleanId));
    setInvestmentTransactions((prev) => prev.filter((t) => t.investmentId !== cleanId));
  };

  const handleAddInvestmentTx = (tx: Omit<InvestmentTransaction, 'id'>) => {
    const newTx: InvestmentTransaction = {
      ...tx,
      id: `itx_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    };
    if (user) {
      saveInvestmentTransactionDoc(user.uid, newTx);
    }
    setInvestmentTransactions((prev) => upsertById(prev, newTx, true));
  };

  const handleEditInvestmentTx = (updatedTx: InvestmentTransaction) => {
    if (user) {
      saveInvestmentTransactionDoc(user.uid, updatedTx);
    }
    setInvestmentTransactions((prev) => prev.map((t) => (t.id === updatedTx.id ? updatedTx : t)));
  };

  const handleDeleteInvestmentTx = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    if (user) {
      deleteInvestmentTransactionDoc(user.uid, cleanId);
    }
    setInvestmentTransactions((prev) => prev.filter((t) => t.id !== cleanId));
  };

  // Handlers for Debts & Loans / Dívidas e Empréstimos (CRUD & Payment)
  const handleSaveDebt = async (debt: Debt) => {
    if (user) {
      await saveDebtDoc(user.uid, debt);
    }
    setDebts((prev) => {
      const idx = prev.findIndex((d) => d.id === debt.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = debt;
        return copy;
      }
      return [...prev, debt];
    });
  };

  const handleDeleteDebt = async (debtId: string) => {
    if (user) {
      await deleteDebtDoc(user.uid, debtId);
    }
    setDebts((prev) => prev.filter((d) => d.id !== debtId));
  };

  const handleTransferDebtToFuturePayments = async (debt: Debt) => {
    const resolved = resolveNextDebtDueDate(debt, futurePayments);
    if (!resolved) return;

    const existing = hasTransferredPaymentForDebt(debt, futurePayments, resolved);
    if (existing) return;

    const newPayment = buildFuturePaymentFromDebt(debt, resolved);
    undismissDebtTransferId(newPayment.id);

    if (user) {
      await saveFuturePaymentDoc(user.uid, newPayment);
    }
    setFuturePayments((prev) => {
      if (prev.some((p) => p.id === newPayment.id)) return prev;
      return [...prev, newPayment];
    });
  };

  const handlePayDebtInstallment = async (debt: Debt, accountId?: string) => {
    const nextInstallment = (debt.currentInstallment || 0) + 1;
    const newStatus = nextInstallment >= debt.totalInstallments ? 'Quitado' : 'Ativo';
    const updatedDebt: Debt = {
      ...debt,
      currentInstallment: nextInstallment,
      status: newStatus,
      updatedAt: new Date().toISOString(),
    };

    await handleSaveDebt(updatedDebt);

    const today = new Date().toISOString().split('T')[0];

    // If this installment was already transferred to Contas a Pagar, mark it as Pago to avoid duplicate alerts
    const linkedAutoId = buildDebtAutoPaymentId(debt.id, nextInstallment);
    const matchingFuture = futurePayments.find(
      (p) =>
        p.status !== 'Pago' &&
        (p.id === linkedAutoId ||
          (extractLinkedDebtId(p) === debt.id && p.currentInstallment === nextInstallment))
    );
    if (matchingFuture) {
      const settledFuture: FuturePayment = {
        ...matchingFuture,
        status: 'Pago',
        paymentDate: today,
        paidAmount: Math.abs(debt.installmentAmount),
        paidBankAccountId: accountId || accounts[0]?.id || '',
      };
      if (user) {
        saveFuturePaymentDoc(user.uid, settledFuture);
      }
      setFuturePayments((prev) =>
        prev.map((p) => (p.id === matchingFuture.id ? settledFuture : p))
      );
    }

    // If user selected a bank account, register a bank transaction debit
    if (accountId) {
      handleAddBankTx({
        accountId,
        date: today,
        description: `Parcela ${nextInstallment}/${debt.totalInstallments} - ${debt.creditor}`,
        amount: -Math.abs(debt.installmentAmount),
        category: debt.category || 'Empréstimos / Dívidas',
        type: 'Boleto',
        status: 'Concluído',
        notes: `Pagamento de parcela contratual (${debt.category || 'Empréstimo'})`,
      });
    }
  };

  // Handlers for Future Payments (Contas a Pagar CRUD)
  const handleAddFuturePayment = (payment: Omit<FuturePayment, 'id'>) => {
    const newPmt: FuturePayment = {
      ...payment,
      id: `pmt_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    };
    if (user) {
      saveFuturePaymentDoc(user.uid, newPmt);
    }
    setFuturePayments((prev) => upsertById(prev, newPmt));
  };

  const handleAddFuturePayments = (payments: Omit<FuturePayment, 'id'>[]) => {
    const newPmts: FuturePayment[] = payments.map((payment, idx) => ({
      ...payment,
      id: `pmt_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
    }));
    if (user) {
      newPmts.forEach((p) => saveFuturePaymentDoc(user.uid, p));
    }
    setFuturePayments((prev) => upsertManyById(prev, newPmts));
  };

  const handleEditFuturePayment = (updatedPmt: FuturePayment) => {
    if (user) {
      saveFuturePaymentDoc(user.uid, updatedPmt);
    }
    setFuturePayments((prev) => prev.map((p) => (p.id === updatedPmt.id ? updatedPmt : p)));
  };

  const handleDeleteFuturePayment = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    if (cleanId.startsWith('debt_auto_')) {
      dismissDebtTransferId(cleanId);
    }
    if (user) {
      deleteFuturePaymentDoc(user.uid, cleanId);
    }
    setFuturePayments((prev) => prev.filter((p) => p.id !== cleanId));
  };

  // Pay Payment Handler
  const handlePayPayment = (
    paymentIdOrDetails:
      | string
      | { paymentId: string; paymentDate: string; accountId?: string; bankAccountId?: string; paidAmount: number },
    detailsParam?: { paymentDate: string; bankAccountId?: string; accountId?: string; paidAmount: number }
  ) => {
    let paymentId = '';
    let paymentDate = new Date().toISOString().split('T')[0];
    let accountId = '';
    let paidAmount = 0;

    if (typeof paymentIdOrDetails === 'string') {
      paymentId = paymentIdOrDetails;
      if (detailsParam) {
        paymentDate = detailsParam.paymentDate || paymentDate;
        accountId = detailsParam.accountId || detailsParam.bankAccountId || '';
        paidAmount = detailsParam.paidAmount || 0;
      }
    } else if (paymentIdOrDetails && typeof paymentIdOrDetails === 'object') {
      paymentId = paymentIdOrDetails.paymentId;
      paymentDate = paymentIdOrDetails.paymentDate || paymentDate;
      accountId = paymentIdOrDetails.accountId || paymentIdOrDetails.bankAccountId || '';
      paidAmount = paymentIdOrDetails.paidAmount || 0;
    }

    if (!paymentId) return;

    const pmt = futurePayments.find((p) => p.id === paymentId);
    if (!pmt) return;

    const targetAccountId = accountId || accounts[0]?.id || '';

    // Check if this is a receipt (positive) or a payment (negative)
    const isReceber = pmt.type === 'Receber' || pmt.paymentType === 'Receber';
    const finalVal = Math.abs(paidAmount || pmt.expectedAmount);
    const transactionAmount = isReceber ? finalVal : -finalVal;
    const descPrefix = isReceber ? '[Recebido]' : '[Pago]';
    const defaultTxType = isReceber ? 'PIX' : 'Boleto';

    // 1. Add credit (positive) or debit (negative) transaction to Bank Account
    const newBankTx: BankTransaction = {
      id: `tx_pay_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      accountId: targetAccountId,
      date: paymentDate,
      description: `${descPrefix} ${pmt.description}`,
      amount: transactionAmount,
      category: pmt.category,
      type: defaultTxType,
      status: 'Concluído',
    };

    const updatedPmt: FuturePayment = {
      ...pmt,
      status: 'Pago',
      paymentDate,
      paidAmount: finalVal,
      paidBankAccountId: targetAccountId,
    };

    if (user) {
      saveBankTransactionDoc(user.uid, newBankTx);
      saveFuturePaymentDoc(user.uid, updatedPmt);
    }
    setBankTransactions((prev) => [newBankTx, ...prev]);
    setFuturePayments((prev) => prev.map((p) => (p.id === paymentId ? updatedPmt : p)));

    // Bidirectional sync: if this payment came from Debts/Loans, advance the debt's installment counter
    const linkedDebtId = extractLinkedDebtId(pmt);
    if (linkedDebtId) {
      const targetDebt = debts.find((d) => d.id === linkedDebtId);
      if (targetDebt) {
        const nextInst = Math.min(
          targetDebt.totalInstallments,
          Math.max(
            targetDebt.currentInstallment || 0,
            pmt.currentInstallment || (targetDebt.currentInstallment || 0) + 1
          )
        );
        const nextDebtStatus = nextInst >= targetDebt.totalInstallments ? 'Quitado' : 'Ativo';
        const updatedDebt: Debt = {
          ...targetDebt,
          currentInstallment: nextInst,
          status: nextDebtStatus,
          updatedAt: new Date().toISOString(),
        };
        if (user) {
          saveDebtDoc(user.uid, updatedDebt);
        }
        setDebts((prev) => prev.map((d) => (d.id === targetDebt.id ? updatedDebt : d)));
      }
    }
  };

  // Batch Import from Smart Reader
  const handleBatchImportBankTransactions = (accountId: string, items: ParsedStatementItem[]) => {
    // If accountId is empty, fallback to first available account
    const validAccountId = accountId || accounts[0]?.id || '';
    const filteredItems = items.filter((item) => !isArtifactTransaction(item.description));

    const newTxs: BankTransaction[] = filteredItems.map((item) => ({
      id: `tx_batch_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      accountId: validAccountId,
      date: item.date,
      description: item.description,
      amount: item.amount === 0 ? 0 : (item.isExpense ? -Math.abs(item.amount) : Math.abs(item.amount)),
      category: item.category,
      type: item.type,
      status: 'Concluído',
    }));

    if (user && newTxs.length > 0) {
      saveBankTransactionsBatch(user.uid, newTxs);
    }
    // Always update local React state and storage so transactions appear immediately and persist
    setBankTransactions((prev) => {
      const updated = upsertManyById(prev, newTxs, true);
      safeStorage.setItem('finflow_bank_txs', JSON.stringify(updated));
      return updated;
    });
  };

  const handleBatchImportCardTransactions = (cardId: string, items: ParsedStatementItem[]) => {
    const validCardId = cardId || cards[0]?.id || '';
    const filteredItems = items.filter((item) => !isArtifactTransaction(item.description));
    const newCardTxs: CardTransaction[] = filteredItems.map((item) => ({
      id: `ctx_batch_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      cardId: validCardId,
      date: item.date,
      description: item.description,
      amount: Math.abs(item.amount),
      category: item.category,
      currentInstallment: item.currentInstallment || 1,
      totalInstallments: item.totalInstallments || 1,
      invoiceMonth: item.invoiceMonth || new Date().toISOString().substring(0, 7),
      status: 'Aberto',
    }));

    if (user) {
      saveCardTransactionsBatch(user.uid, newCardTxs);
    }
    setCardTransactions((prev) => {
      const updated = upsertManyById(prev, newCardTxs, true);
      safeStorage.setItem('finflow_card_txs', JSON.stringify(updated));
      return updated;
    });
  };

  // Open Finance Sync Simulation
  const handleSyncOpenFinance = () => {
    const nowStr = new Date().toLocaleString('pt-BR');
    const updatedConns = openFinanceConnections.map((c) => ({
      ...c,
      lastSync: nowStr,
      status: 'CONECTADO' as const,
    }));

    if (user) {
      updatedConns.forEach((conn) => saveOpenFinanceConnectionDoc(user.uid, conn));
    } else {
      setOpenFinanceConnections(updatedConns);
    }
  };

  // Handlers for Categories (Admin CRUD)
  const handleAddCategory = (cat: Omit<CategoryItem, 'id'>) => {
    const newCat: CategoryItem = {
      ...cat,
      id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    if (user) {
      saveCategoryDoc(user.uid, newCat);
    }
    setCategories((prev) => upsertById(prev, newCat));
  };

  const handleEditCategory = (updatedCat: CategoryItem) => {
    if (user) {
      saveCategoryDoc(user.uid, updatedCat);
    }
    setCategories((prev) => prev.map((c) => (c.id === updatedCat.id ? updatedCat : c)));
  };

  const handleDeleteCategory = (id: string) => {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    if (user) {
      deleteCategoryDoc(user.uid, cleanId);
    }
    setCategories((prev) => prev.filter((c) => c.id !== cleanId));
  };

  // Reset Data to Defaults
  const handleConfirmReset = () => {
    setIsResetConfirmOpen(false);
    if (user) {
      seedInitialUserData(user.uid, {
        accounts: INITIAL_BANK_ACCOUNTS,
        bankTransactions: INITIAL_BANK_TRANSACTIONS,
        cards: INITIAL_CREDIT_CARDS,
        cardTransactions: INITIAL_CARD_TRANSACTIONS,
        debts: INITIAL_DEBTS,
        investments: INITIAL_INVESTMENTS,
        investmentTransactions: INITIAL_INVESTMENT_TRANSACTIONS,
        futurePayments: INITIAL_FUTURE_PAYMENTS,
        openFinanceConnections: INITIAL_OPEN_FINANCE_CONNECTIONS,
        categories: INITIAL_CATEGORIES,
        notificationSettings: INITIAL_NOTIFICATION_SETTINGS,
        notificationLogs: INITIAL_NOTIFICATION_LOGS,
      });
    }
    setAccounts(INITIAL_BANK_ACCOUNTS);
    setBankTransactions(INITIAL_BANK_TRANSACTIONS);
    setCards(INITIAL_CREDIT_CARDS);
    setCardTransactions(INITIAL_CARD_TRANSACTIONS);
    setDebts(INITIAL_DEBTS);
    setInvestments(INITIAL_INVESTMENTS);
    setInvestmentTransactions(INITIAL_INVESTMENT_TRANSACTIONS);
    setFuturePayments(INITIAL_FUTURE_PAYMENTS);
    setOpenFinanceConnections(INITIAL_OPEN_FINANCE_CONNECTIONS);
    setCategories(INITIAL_CATEGORIES);
    setNotificationSettings(INITIAL_NOTIFICATION_SETTINGS);
    setNotificationLogs(INITIAL_NOTIFICATION_LOGS);

    safeStorage.setItem('finflow_accounts', JSON.stringify(INITIAL_BANK_ACCOUNTS));
    safeStorage.setItem('finflow_bank_txs', JSON.stringify(INITIAL_BANK_TRANSACTIONS));
    safeStorage.setItem('finflow_cards', JSON.stringify(INITIAL_CREDIT_CARDS));
    safeStorage.setItem('finflow_card_txs', JSON.stringify(INITIAL_CARD_TRANSACTIONS));
    safeStorage.setItem('finflow_debts', JSON.stringify(INITIAL_DEBTS));
    safeStorage.setItem('finflow_investments', JSON.stringify(INITIAL_INVESTMENTS));
    safeStorage.setItem('finflow_inv_txs', JSON.stringify(INITIAL_INVESTMENT_TRANSACTIONS));
    safeStorage.setItem('finflow_future_payments', JSON.stringify(INITIAL_FUTURE_PAYMENTS));
    safeStorage.setItem('finflow_of_connections', JSON.stringify(INITIAL_OPEN_FINANCE_CONNECTIONS));
    safeStorage.setItem('finflow_categories', JSON.stringify(INITIAL_CATEGORIES));
    safeStorage.setItem('finflow_notification_settings', JSON.stringify(INITIAL_NOTIFICATION_SETTINGS));
    safeStorage.setItem('finflow_notification_logs', JSON.stringify(INITIAL_NOTIFICATION_LOGS));
  };

  // Massive stress testing handlers
  const handleAddMassiveTransactions = (newTxs: BankTransaction[]) => {
    setBankTransactions((prev) => {
      const updated = [...newTxs, ...prev];
      if (!user) {
        try {
          localStorage.setItem('finflow_bank_txs', JSON.stringify(updated));
        } catch (e) {
          console.warn('LocalStorage limit in stress test:', e);
        }
      }
      return updated;
    });
  };

  const handleClearMassiveTransactions = () => {
    setBankTransactions((prev) => {
      const updated = prev.filter((t: any) => {
        const id = t.id || '';
        const desc = t.description || '';
        const notes = t.notes || '';
        const isStress =
          id.startsWith('stress_tx_') ||
          t.isStressTest === true ||
          desc.includes('[TESTE-MASSIVO]') ||
          desc.includes('Operação Carga') ||
          desc.includes('[STRESS-TEST]') ||
          notes.includes('[STRESS-TEST]');
        return !isStress;
      });
      try {
        localStorage.setItem('finflow_bank_txs', JSON.stringify(updated));
      } catch (e) {
        console.warn('LocalStorage error during stress test clear:', e);
      }
      return updated;
    });
  };

  // CLEAR TABLE HANDLERS FOR EACH USER & EACH TABLE
  const handleClearFuturePayments = async () => {
    setFuturePayments([]);
    safeStorage.setItem('finflow_future_payments', JSON.stringify([]));
    if (user?.uid) {
      await clearUserTableCollection(user.uid, 'futurePayments');
    }
  };

  const handleClearDebts = async () => {
    setDebts([]);
    safeStorage.setItem('finflow_debts', JSON.stringify([]));
    if (user?.uid) {
      await clearUserTableCollection(user.uid, 'debts');
    }
  };

  const handleClearAccountTransactions = async (accountId?: string) => {
    if (accountId) {
      setBankTransactions((prev) => {
        const updated = prev.filter((t) => t.accountId !== accountId);
        safeStorage.setItem('finflow_bank_txs', JSON.stringify(updated));
        return updated;
      });
      if (user?.uid) {
        await clearAccountTransactions(user.uid, accountId);
      }
    } else {
      setBankTransactions([]);
      safeStorage.setItem('finflow_bank_txs', JSON.stringify([]));
      if (user?.uid) {
        await clearUserTableCollection(user.uid, 'bankTransactions');
      }
    }
  };

  const handleClearAllAccounts = async () => {
    setAccounts([]);
    setBankTransactions([]);
    safeStorage.setItem('finflow_accounts', JSON.stringify([]));
    safeStorage.setItem('finflow_bank_txs', JSON.stringify([]));
    if (user?.uid) {
      await clearUserTableCollection(user.uid, 'accounts');
      await clearUserTableCollection(user.uid, 'bankTransactions');
    }
  };

  const handleClearCardTransactions = async (cardId?: string) => {
    if (cardId) {
      setCardTransactions((prev) => {
        const updated = prev.filter((t) => t.cardId !== cardId);
        safeStorage.setItem('finflow_card_txs', JSON.stringify(updated));
        return updated;
      });
      if (user?.uid) {
        await clearCardTransactions(user.uid, cardId);
      }
    } else {
      setCardTransactions([]);
      safeStorage.setItem('finflow_card_txs', JSON.stringify([]));
      if (user?.uid) {
        await clearUserTableCollection(user.uid, 'cardTransactions');
      }
    }
  };

  const handleClearAllCards = async () => {
    setCards([]);
    setCardTransactions([]);
    safeStorage.setItem('finflow_cards', JSON.stringify([]));
    safeStorage.setItem('finflow_card_txs', JSON.stringify([]));
    if (user?.uid) {
      await clearUserTableCollection(user.uid, 'cards');
      await clearUserTableCollection(user.uid, 'cardTransactions');
    }
  };

  const handleClearInvestmentTransactions = async (investmentId?: string) => {
    if (investmentId) {
      setInvestmentTransactions((prev) => {
        const updated = prev.filter((t) => t.investmentId !== investmentId);
        safeStorage.setItem('finflow_inv_txs', JSON.stringify(updated));
        return updated;
      });
      if (user?.uid) {
        await clearInvestmentTransactions(user.uid, investmentId);
      }
    } else {
      setInvestmentTransactions([]);
      safeStorage.setItem('finflow_inv_txs', JSON.stringify([]));
      if (user?.uid) {
        await clearUserTableCollection(user.uid, 'investmentTransactions');
      }
    }
  };

  const handleClearAllInvestments = async () => {
    setInvestments([]);
    setInvestmentTransactions([]);
    safeStorage.setItem('finflow_investments', JSON.stringify([]));
    safeStorage.setItem('finflow_inv_txs', JSON.stringify([]));
    if (user?.uid) {
      await clearUserTableCollection(user.uid, 'investments');
      await clearUserTableCollection(user.uid, 'investmentTransactions');
    }
  };

  const handleResetCategories = async () => {
    setCategories(INITIAL_CATEGORIES);
    localStorage.setItem('finflow_categories', JSON.stringify(INITIAL_CATEGORIES));
    if (user?.uid) {
      await clearUserTableCollection(user.uid, 'categories');
      for (const cat of INITIAL_CATEGORIES) {
        await saveCategoryDoc(user.uid, cat);
      }
    }
  };

  // Modal Opener for Statement Auditing
  const handleOpenStatementModal = (type: 'bank' | 'card' | 'investment', entity: any) => {
    setAuditModal({
      isOpen: true,
      entityType: type,
      bankAccount: type === 'bank' ? entity : undefined,
      creditCard: type === 'card' ? entity : undefined,
      investment: type === 'investment' ? entity : undefined,
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-400 font-semibold text-sm">Carregando FinFlow Nuvem...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans antialiased selection:bg-indigo-500 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenSmartReader={() => setActiveTab('smart-reader')}
        onResetData={() => setIsResetConfirmOpen(true)}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        netWorth={netWorth}
        urgentBillsCount={urgentBillsAlerts.length}
      />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Real-time Cloud Sync / Multi-Device Banner */}
        <CloudSyncBanner
          onOpenSyncModal={() => setIsSyncModalOpen(true)}
          onMigrateLocalToCloud={handleMigrateLocalToCloud}
          itemsCount={{
            accounts: accounts.length,
            cards: cards.length,
            investments: investments.length,
          }}
        />

        {activeTab === 'dashboard' && (
          <DashboardView
            accounts={accounts}
            bankTransactions={bankTransactions}
            cards={cards}
            cardTransactions={cardTransactions}
            investments={investments}
            investmentTransactions={investmentTransactions}
            futurePayments={futurePayments}
            debts={debts}
            onOpenStatementModal={handleOpenStatementModal}
            onOpenSmartReader={() => setActiveTab('smart-reader')}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'accounts' && (
          <BankAccountsView
            accounts={accounts}
            bankTransactions={bankTransactions}
            categories={categories}
            cards={cards}
            onAddAccount={handleAddAccount}
            onEditAccount={handleEditAccount}
            onDeleteAccount={handleDeleteAccount}
            onAddTransaction={handleAddBankTx}
            onAddTransactions={handleAddBankTxs}
            onEditTransaction={handleEditBankTx}
            onDeleteTransaction={handleDeleteBankTx}
            onOpenStatementModal={(type, entity) => handleOpenStatementModal(type, entity)}
            onClearAccountTransactions={handleClearAccountTransactions}
            onClearAllAccounts={handleClearAllAccounts}
            onOpenSmartReader={() => setActiveTab('smart-reader')}
          />
        )}

        {activeTab === 'cards' && (
          <CreditCardsView
            cards={cards}
            cardTransactions={cardTransactions}
            categories={categories}
            onAddCard={handleAddCard}
            onEditCard={handleEditCard}
            onDeleteCard={handleDeleteCard}
            onAddCardTransaction={handleAddCardTx}
            onEditCardTransaction={handleEditCardTx}
            onDeleteCardTransaction={handleDeleteCardTx}
            onOpenStatementModal={(type, entity) => handleOpenStatementModal(type, entity)}
            onClearCardTransactions={handleClearCardTransactions}
            onClearAllCards={handleClearAllCards}
          />
        )}

        {activeTab === 'debts' && (
          <DebtsView
            debts={debts}
            bankAccounts={accounts}
            futurePayments={futurePayments}
            onSaveDebt={handleSaveDebt}
            onDeleteDebt={handleDeleteDebt}
            onPayInstallment={handlePayDebtInstallment}
            onTransferToFuturePayments={handleTransferDebtToFuturePayments}
            onClearDebts={handleClearDebts}
          />
        )}

        {activeTab === 'investments' && (
          <InvestmentsView
            investments={investments}
            investmentTransactions={investmentTransactions}
            onAddInvestment={handleAddInvestment}
            onEditInvestment={handleEditInvestment}
            onDeleteInvestment={handleDeleteInvestment}
            onAddInvestmentTx={handleAddInvestmentTx}
            onEditInvestmentTx={handleEditInvestmentTx}
            onDeleteInvestmentTx={handleDeleteInvestmentTx}
            onOpenStatementModal={(type, entity) => handleOpenStatementModal(type, entity)}
            onClearInvestmentTransactions={handleClearInvestmentTransactions}
            onClearAllInvestments={handleClearAllInvestments}
          />
        )}

        {activeTab === 'future-payments' && (
          <FuturePaymentsView
            futurePayments={futurePayments}
            accounts={accounts}
            bankTransactions={bankTransactions}
            categories={categories}
            onAddPayment={handleAddFuturePayment}
            onAddFuturePayments={handleAddFuturePayments}
            onEditPayment={handleEditFuturePayment}
            onDeletePayment={handleDeleteFuturePayment}
            onAddFuturePayment={handleAddFuturePayment}
            onEditFuturePayment={handleEditFuturePayment}
            onDeleteFuturePayment={handleDeleteFuturePayment}
            onPayPayment={handlePayPayment}
            onClearFuturePayments={handleClearFuturePayments}
          />
        )}

        {activeTab === 'notifications' && (
          <NotificationSettingsView
            settings={notificationSettings}
            onUpdateSettings={handleUpdateNotificationSettings}
            logs={notificationLogs}
            onAddLog={handleAddNotificationLog}
            onClearLogs={handleClearNotificationLogs}
            futurePayments={futurePayments}
            onNavigateToPayments={() => setActiveTab('future-payments')}
          />
        )}

        {activeTab === 'smart-reader' && (
          <SmartReaderView
            accounts={accounts}
            cards={cards}
            categories={categories}
            onBatchImportBankTransactions={handleBatchImportBankTransactions}
            onBatchImportCardTransactions={handleBatchImportCardTransactions}
            onNavigateToAccounts={() => setActiveTab('accounts')}
          />
        )}

        {activeTab === 'open-finance' && (
          <OpenFinanceView
            connections={openFinanceConnections}
            onSyncConnections={handleSyncOpenFinance}
          />
        )}

        {activeTab === 'security' && (
          <SecurityAuditView
            accounts={accounts}
            bankTransactions={bankTransactions}
            cards={cards}
            cardTransactions={cardTransactions}
            debts={debts}
            onAddMassiveTransactions={handleAddMassiveTransactions}
            onClearMassiveTransactions={handleClearMassiveTransactions}
            auditLogs={auditLogs}
          />
        )}

        {(activeTab === 'categories' || activeTab === 'settings') && (
          <CategoriesView
            categories={categories}
            onAddCategory={handleAddCategory}
            onEditCategory={handleEditCategory}
            onDeleteCategory={handleDeleteCategory}
            onResetCategories={handleResetCategories}
          />
        )}

        {activeTab === 'subscription' && (
          <SubscriptionView onBackToDashboard={() => setActiveTab('dashboard')} />
        )}

        {activeTab === 'admin-users' && (
          <AdminSubscribersView />
        )}
      </main>


      {/* Statement Audit Modal */}
      <StatementAuditModal
        isOpen={auditModal.isOpen}
        onClose={() => setAuditModal((prev) => ({ ...prev, isOpen: false }))}
        entityType={auditModal.entityType}
        bankAccount={auditModal.bankAccount}
        creditCard={auditModal.creditCard}
        investment={auditModal.investment}
        categories={categories}
        bankTransactions={bankTransactions}
        cardTransactions={cardTransactions}
        investmentTransactions={investmentTransactions}
        onAddBankTx={handleAddBankTx}
        onDeleteBankTx={handleDeleteBankTx}
        onAddCardTx={handleAddCardTx}
        onDeleteCardTx={handleDeleteCardTx}
        onAddInvestmentTx={handleAddInvestmentTx}
        onDeleteInvestmentTx={handleDeleteInvestmentTx}
      />

      {/* Multi-User & Multi-Device Realtime Sync Modal */}
      <MultiUserSyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onMigrateLocalToCloud={handleMigrateLocalToCloud}
        onImportFromFirestore={handleImportFromFirestore}
        onExportBackupJson={handleExportBackupJson}
        onImportBackupJson={handleImportBackupJson}
        itemsCount={{
          accounts: accounts.length,
          transactions: bankTransactions.length + cardTransactions.length,
          cards: cards.length,
          investments: investments.length,
          futurePayments: futurePayments.length,
        }}
      />

      {/* Confirmation Modal for Resetting to Defaults */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/30">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Restaurar Dados Iniciais?</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Isso restaurará todas as contas, cartões e transações para os exemplos de fábrica.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={handleConfirmReset}
                className="py-2.5 px-4 bg-amber-600 hover:bg-amber-500 active:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                Sim, Restaurar
              </button>
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feature Gating & Plan Upgrade Modal */}
      <UpgradePromptModal onNavigateToPlans={() => setActiveTab('subscription')} />

      {/* Floating WhatsApp Support Button */}
      <FloatingWhatsAppSupport />
    </div>


  );
}
