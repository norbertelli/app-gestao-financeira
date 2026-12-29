import React, { useState, useMemo } from 'react';
import { BankAccount, BankTransaction, CategoryItem, CreditCard, TransactionCategory, TransactionType } from '../types';
import { INITIAL_CATEGORIES } from '../data/initialData';
import {
  formatCurrency,
  calculateAccountFinalBalance,
  calculateAccountOverdraft,
  calculateAccountTotalAvailable,
  formatDateBR,
  getCurrentYearMonth,
  formatMonthBR,
  generateBankTransactionInstallments,
  addDaysToDate,
} from '../utils/financeUtils';
import {
  exportBankStatementToPDF,
  exportBankStatementToExcel,
} from '../utils/exportUtils';
import { ExportDropdown } from './ExportDropdown';
import {
  Building2,
  Plus,
  Trash2,
  Edit3,
  ExternalLink,
  CheckCircle2,
  Search,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  AlertTriangle,
  Filter,
  RefreshCw,
  Crown,
  Layers,
  CalendarDays,
  CalendarClock,
  FileText,
  Sparkles,
} from 'lucide-react';
import { useSubscription } from '../context/SubscriptionContext';
import { useLanguage } from '../context/LanguageContext';


interface BankAccountsViewProps {
  accounts: BankAccount[];
  bankTransactions: BankTransaction[];
  categories?: CategoryItem[];
  cards?: CreditCard[];
  onAddAccount: (account: Omit<BankAccount, 'id'>) => void;
  onEditAccount: (account: BankAccount) => void;
  onDeleteAccount: (id: number | string) => void;
  onAddTransaction: (tx: Omit<BankTransaction, 'id'>) => void;
  onAddTransactions?: (txs: Omit<BankTransaction, 'id'>[]) => void;
  onEditTransaction: (tx: BankTransaction) => void;
  onDeleteTransaction: (id: number | string) => void;
  onOpenStatementModal: (type: 'bank', entity: BankAccount) => void;
  onClearAccountTransactions?: (accountId?: string) => void;
  onClearAllAccounts?: () => void;
  onOpenSmartReader?: () => void;
}

const BANK_PRESETS = [
  { code: '341', name: 'Itaú Unibanco', color: '#EC7000' },
  { code: '260', name: 'Nu Pagamentos (Nubank)', color: '#820AD1' },
  { code: '001', name: 'Banco do Brasil', color: '#0038A8' },
  { code: '237', name: 'Banco Bradesco', color: '#CC092F' },
  { code: '033', name: 'Banco Santander', color: '#EC0000' },
  { code: '104', name: 'Caixa Econômica Federal', color: '#005CA9' },
  { code: '077', name: 'Banco Inter', color: '#FF7A00' },
  { code: '336', name: 'Banco C6', color: '#242424' },
  { code: '208', name: 'BTG Pactual', color: '#0A2540' },
  { code: '748', name: 'Sicredi', color: '#007A33' },
  { code: '756', name: 'Sicoob', color: '#003641' },
  { code: '000', name: 'Outro Banco', color: '#4F46E5' },
];

// Isolated Sub-component: Add Account Modal
interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (acc: Omit<BankAccount, 'id'>) => void;
}

const AddAccountModal: React.FC<AddAccountModalProps> = ({ isOpen, onClose, onAdd }) => {
  const { t } = useLanguage();
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [agency, setAgency] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accType, setAccType] = useState<any>('Corrente');
  const [initialBal, setInitialBal] = useState('0');
  const [overdraftLimit, setOverdraftLimit] = useState('0');
  const [color, setColor] = useState('#3B82F6');

  React.useEffect(() => {
    if (isOpen) {
      setBankCode('');
      setBankName('');
      setAgency('');
      setAccountNumber('');
      setAccType('Corrente');
      setInitialBal('0');
      setOverdraftLimit('0');
      setColor('#3B82F6');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectPreset = (code: string) => {
    const preset = BANK_PRESETS.find((b) => b.code === code);
    if (preset) {
      setBankCode(preset.code);
      if (preset.code !== '000') {
        setBankName(preset.name);
        setColor(preset.color);
      }
    }
  };

  const parseNumericInput = (val: string) => {
    const cleaned = String(val || '0').replace(',', '.');
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim()) return;
    onAdd({
      bankCode: bankCode.trim() || '000',
      bankName: bankName.trim(),
      agency: agency.trim() || '0001',
      accountNumber: accountNumber.trim() || '00000-0',
      type: accType || 'Corrente',
      initialBalance: parseNumericInput(initialBal),
      overdraftLimit: parseNumericInput(overdraftLimit),
      color: color || '#3B82F6',
      openFinanceConnected: true,
      lastSyncAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl">
        <h3 className="text-xl font-bold mb-4 text-slate-900 dark:text-slate-100">{t('Adicionar Nova Conta Bancária')}</h3>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Selecione o Banco ou Preencha')}</label>
            <select
              value={bankCode ? (BANK_PRESETS.some((b) => b.code === bankCode) ? bankCode : '000') : ''}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="">{t('-- Selecione uma instituição (opcional) --')}</option>
              {BANK_PRESETS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code !== '000' ? `${b.code} - ${b.name}` : t('Outro Banco (Personalizado)')}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Cód. Banco')}</label>
              <input
                type="text"
                placeholder="Ex: 341"
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Nome do Banco')}</label>
              <input
                type="text"
                placeholder="Ex: Itaú Unibanco"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Agência')}</label>
              <input
                type="text"
                placeholder="Ex: 0001"
                value={agency}
                onChange={(e) => setAgency(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Número da Conta')}</label>
              <input
                type="text"
                placeholder="Ex: 12345-6"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Tipo de Conta')}</label>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium"
              >
                <option value="Corrente">{t('Conta Corrente')}</option>
                <option value="Poupança">{t('Conta Poupança')}</option>
                <option value="Pagamentos">{t('Conta de Pagamentos')}</option>
                <option value="Salário">{t('Conta Salário')}</option>
                <option value="Outra">{t('Outra')}</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Saldo Inicial (R$)')}</label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={initialBal}
                onChange={(e) => setInitialBal(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Cheque Especial (R$)')}</label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={overdraftLimit}
                onChange={(e) => setOverdraftLimit(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-xl font-medium text-xs text-slate-700 dark:text-slate-300 transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium text-xs shadow-md transition-colors"
            >
              {t('Cadastrar Conta')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Isolated Sub-component: Edit Account Modal
interface EditAccountModalProps {
  account: BankAccount;
  onClose: () => void;
  onSave: (updatedAcc: BankAccount) => void;
  onDeleteRequest: (acc: BankAccount) => void;
}

const EditAccountModal: React.FC<EditAccountModalProps> = ({
  account,
  onClose,
  onSave,
  onDeleteRequest,
}) => {
  const { t } = useLanguage();
  const [bankCode, setBankCode] = useState(account.bankCode || '');
  const [bankName, setBankName] = useState(account.bankName || '');
  const [agency, setAgency] = useState(account.agency || '');
  const [accountNumber, setAccountNumber] = useState(account.accountNumber || '');
  const [accType, setAccType] = useState<any>(account.type || 'Corrente');
  const [initialBal, setInitialBal] = useState(
    account.initialBalance !== undefined ? account.initialBalance.toString() : '0'
  );
  const [overdraftLimit, setOverdraftLimit] = useState(
    account.overdraftLimit !== undefined ? account.overdraftLimit.toString() : '0'
  );
  const [color, setColor] = useState(account.color || '#3B82F6');

  React.useEffect(() => {
    if (account) {
      setBankCode(account.bankCode || '');
      setBankName(account.bankName || '');
      setAgency(account.agency || '');
      setAccountNumber(account.accountNumber || '');
      setAccType(account.type || 'Corrente');
      setInitialBal(account.initialBalance !== undefined ? account.initialBalance.toString() : '0');
      setOverdraftLimit(account.overdraftLimit !== undefined ? account.overdraftLimit.toString() : '0');
      setColor(account.color || '#3B82F6');
    }
  }, [account]);

  const handleSelectPreset = (code: string) => {
    const preset = BANK_PRESETS.find((b) => b.code === code);
    if (preset) {
      setBankCode(preset.code);
      if (preset.code !== '000') {
        setBankName(preset.name);
        setColor(preset.color);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim()) return;
    onSave({
      ...account,
      bankCode: bankCode.trim() || account.bankCode,
      bankName: bankName.trim(),
      agency: agency.trim() || account.agency,
      accountNumber: accountNumber.trim() || account.accountNumber,
      type: accType || 'Corrente',
      initialBalance: parseFloat(initialBal) || 0,
      overdraftLimit: parseFloat(overdraftLimit) || 0,
      color: color || account.color,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl">
        <h3 className="text-xl font-bold mb-4 text-slate-900 dark:text-slate-100">{t('Alterar Conta Bancária')}</h3>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Instituição Bancária')}</label>
            <select
              value={BANK_PRESETS.some((b) => b.code === bankCode) ? bankCode : '000'}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              {BANK_PRESETS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code !== '000' ? `${b.code} - ${b.name}` : t('Outro Banco (Personalizado)')}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Cód. Banco')}</label>
              <input
                type="text"
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
                required
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Nome do Banco')}</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Agência')}</label>
              <input
                type="text"
                value={agency}
                onChange={(e) => setAgency(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Número da Conta')}</label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Tipo de Conta')}</label>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium"
              >
                <option value="Corrente">{t('Conta Corrente')}</option>
                <option value="Poupança">{t('Conta Poupança')}</option>
                <option value="Pagamentos">{t('Conta de Pagamentos')}</option>
                <option value="Salário">{t('Conta Salário')}</option>
                <option value="Outra">{t('Outra')}</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Saldo Inicial (R$)')}</label>
              <input
                type="number"
                step="0.01"
                value={initialBal}
                onChange={(e) => setInitialBal(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Cheque Especial (R$)')}</label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={overdraftLimit}
                onChange={(e) => setOverdraftLimit(e.target.value)}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                const acc = account;
                onClose();
                onDeleteRequest(acc);
              }}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:text-rose-400 rounded-xl font-semibold text-xs transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('Excluir Conta')}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-xl font-medium text-xs text-slate-700 dark:text-slate-300 transition-colors"
              >
                {t('Cancelar')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium text-xs shadow-md transition-colors"
              >
                {t('Salvar Alterações')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export const BankAccountsView: React.FC<BankAccountsViewProps> = ({
  accounts,
  bankTransactions,
  categories = INITIAL_CATEGORIES,
  cards = [],
  onAddAccount,
  onEditAccount,
  onDeleteAccount,
  onAddTransaction,
  onAddTransactions,
  onEditTransaction,
  onDeleteTransaction,
  onOpenStatementModal,
  onClearAccountTransactions,
  onClearAllAccounts,
  onOpenSmartReader,
}) => {
  const activeCategories = categories && categories.length > 0 ? categories : INITIAL_CATEGORIES;
  const [selectedAccountId, setSelectedAccountId] = useState<BankAccount['id'] | ''>(
    accounts[0]?.id ?? ''
  );
  const [showAddAccModal, setShowAddAccModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);

  // Deletion & Clear Modals state
  const [accountToDelete, setAccountToDelete] = useState<BankAccount | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<BankTransaction | null>(null);
  const [showClearStatementModal, setShowClearStatementModal] = useState(false);
  const [showClearAllAccountsModal, setShowClearAllAccountsModal] = useState(false);

  // Transaction modals
  const [showAddTxModal, setShowAddTxModal] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<BankTransaction | null>(null);

  // Transaction Form state
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txDesc, setTxDesc] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState<TransactionCategory>('Outros');
  const [txType, setTxType] = useState<TransactionType>('PIX');
  const [txIsExpense, setTxIsExpense] = useState(true);

  // Installments state for Bank Transactions
  const [txInstallments, setTxInstallments] = useState<string>('1');
  const [txIsAmountPerInstallment, setTxIsAmountPerInstallment] = useState<boolean>(false);
  const [txShowPreview, setTxShowPreview] = useState<boolean>(true);

  // Filter states for Extrato Bancário
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || accounts[0];

  const { isPro, canAddAccount, canAddTransaction, openUpgradeModal } = useSubscription();
  const { t, formatMoney } = useLanguage();

  const handleOpenAddAccount = () => {
    const check = canAddAccount(accounts.length);
    if (!check.allowed) {
      openUpgradeModal({
        featureTitle: 'Limite de Contas Bancárias Atingido',
        featureDescription: check.message,
      });
      return;
    }
    setEditingAccount(null);
    setShowAddAccModal(true);
  };


  const handleOpenEditAccount = (acc: BankAccount) => {
    setEditingAccount(acc);
  };

  // Filtered transactions for selected account
  const accountTransactions = bankTransactions.filter((t) => t.accountId === selectedAccount?.id);
  const filteredTransactions = accountTransactions.filter((t) => {
    const matchesSearch = searchTerm.trim() === '' || t.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || t.category === selectedCategory;
    const matchesType = selectedType === 'all' || t.type === selectedType;
    const matchesMonth = selectedMonth === 'all' || t.date.startsWith(selectedMonth);
    return matchesSearch && matchesCategory && matchesType && matchesMonth;
  });

  const isSaldoDoDia = (desc: string) => {
    const lower = (desc || '').toLowerCase();
    return lower.includes('saldo do dia') || lower.includes('sdo do dia') || lower === 'saldo dia' || lower.includes('saldo final do dia');
  };

  const totalIncomes = filteredTransactions
    .filter((t) => !isSaldoDoDia(t.description) && t.amount > 0)
    .reduce((acc, t) => acc + t.amount, 0);

  const totalExpenses = Math.abs(
    filteredTransactions
      .filter((t) => !isSaldoDoDia(t.description) && t.amount < 0)
      .reduce((acc, t) => acc + t.amount, 0)
  );
  const periodBalance = totalIncomes - totalExpenses;
  const calculatedFinalBal = selectedAccount ? calculateAccountFinalBalance(selectedAccount, bankTransactions) : 0;

  // Available unique months from transactions for filter dropdown
  const availableMonths = Array.from(new Set<string>(accountTransactions.map((t) => t.date.substring(0, 7)))).sort().reverse();

  // Export handlers
  const handleExportPDF = () => {
    if (!selectedAccount) return;
    exportBankStatementToPDF({
      account: selectedAccount,
      transactions: filteredTransactions,
      filters: {
        searchTerm: searchTerm.trim() || undefined,
        category: selectedCategory,
        type: selectedType,
        month: selectedMonth,
      },
      initialBalance: selectedAccount.initialBalance,
      finalBalance: calculatedFinalBal,
      totalIncomes,
      totalExpenses,
    });
  };

  const handleExportXLSX = () => {
    if (!selectedAccount) return;
    exportBankStatementToExcel(
      {
        account: selectedAccount,
        transactions: filteredTransactions,
        filters: {
          searchTerm: searchTerm.trim() || undefined,
          category: selectedCategory,
          type: selectedType,
          month: selectedMonth,
        },
        initialBalance: selectedAccount.initialBalance,
        finalBalance: calculatedFinalBal,
        totalIncomes,
        totalExpenses,
      },
      'xlsx'
    );
  };

  const handleExportCSV = () => {
    if (!selectedAccount) return;
    exportBankStatementToExcel(
      {
        account: selectedAccount,
        transactions: filteredTransactions,
        filters: {
          searchTerm: searchTerm.trim() || undefined,
          category: selectedCategory,
          type: selectedType,
          month: selectedMonth,
        },
        initialBalance: selectedAccount.initialBalance,
        finalBalance: calculatedFinalBal,
        totalIncomes,
        totalExpenses,
      },
      'csv'
    );
  };

  // Installments calculation & preview for bank transactions
  const numTxParcelas = Math.max(1, parseInt(txInstallments, 10) || 1);
  const numericTxAmount = parseFloat(txAmount) || 0;
  const txFinalVal = txIsExpense ? -Math.abs(numericTxAmount) : Math.abs(numericTxAmount);

  const previewTxSchedule = useMemo(() => {
    if (numericTxAmount <= 0 || !selectedAccount) return [];
    return generateBankTransactionInstallments({
      accountId: selectedAccount.id,
      description: txDesc.trim() || 'Lançamento',
      totalAmount: txFinalVal,
      totalInstallments: numTxParcelas,
      firstDate: txDate,
      category: txCategory,
      type: txType,
      isAmountPerInstallment: txIsAmountPerInstallment,
    });
  }, [numericTxAmount, selectedAccount, txDesc, txFinalVal, numTxParcelas, txDate, txCategory, txType, txIsAmountPerInstallment]);

  // Transaction Handlers
  const handleOpenAddTx = () => {
    const currentMonth = new Date().toISOString().substring(0, 7);
    const currentMonthTxCount = bankTransactions.filter((t) => t.date.startsWith(currentMonth)).length;
    const check = canAddTransaction(currentMonthTxCount);
    if (!check.allowed) {
      openUpgradeModal({
        featureTitle: 'Limite de Lançamentos Mensais Atingido',
        featureDescription: check.message,
      });
      return;
    }

    setTxDate(new Date().toISOString().split('T')[0]);
    setTxDesc('');
    setTxAmount('');
    setTxCategory('Outros');
    setTxType('PIX');
    setTxIsExpense(true);
    setTxInstallments('1');
    setTxIsAmountPerInstallment(false);
    setShowAddTxModal(true);
  };

  const handleSaveAddTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount || !txDesc.trim() || numericTxAmount <= 0) return;

    if (numTxParcelas > 1) {
      const schedule = generateBankTransactionInstallments({
        accountId: selectedAccount.id,
        description: txDesc.trim(),
        totalAmount: txFinalVal,
        totalInstallments: numTxParcelas,
        firstDate: txDate,
        category: txCategory,
        type: txType,
        isAmountPerInstallment: txIsAmountPerInstallment,
      });

      if (onAddTransactions) {
        onAddTransactions(schedule);
      } else {
        schedule.forEach((t) => onAddTransaction(t));
      }
    } else {
      onAddTransaction({
        accountId: selectedAccount.id,
        date: txDate,
        description: txDesc.trim(),
        amount: txFinalVal,
        category: txCategory,
        type: txType,
        status: 'Concluído',
        currentInstallment: 1,
        totalInstallments: 1,
      });
    }

    setShowAddTxModal(false);
  };

  const handleOpenEditTx = (t: BankTransaction) => {
    setEditingTransaction(t);
    setTxDate(t.date);
    setTxDesc(t.description);
    setTxAmount(Math.abs(t.amount).toString());
    setTxCategory(t.category);
    setTxType(t.type);
    setTxIsExpense(t.amount < 0);
  };

  const handleSaveEditTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTransaction || !txDesc.trim()) return;
    const val = parseFloat(txAmount) || 0;
    const finalVal = txIsExpense ? -Math.abs(val) : Math.abs(val);

    onEditTransaction({
      ...editingTransaction,
      date: txDate,
      description: txDesc.trim(),
      amount: finalVal,
      category: txCategory,
      type: txType,
    });

    setEditingTransaction(null);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Building2 className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            <span>{t('Contas Bancárias & Extratos por Banco')}</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('Gerencie e realize inclusão, alteração e exclusão de contas e transações bancárias.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
              isPro
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                : accounts.length >= 2
                ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            }`}
          >
            {isPro && <Crown className="w-3.5 h-3.5 text-amber-400" />}
            <span>
              {isPro
                ? `${accounts.length} ${t('Contas')} (PRO ${t('Ilimitado', 'Ilimitado')})`
                : `${accounts.length}/2 ${t('Contas')} (${t('Plano Grátis')})`}
            </span>
          </div>

          {onClearAllAccounts && accounts.length > 0 && (
            <button
              onClick={() => setShowClearAllAccountsModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold rounded-xl text-xs border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
              title={t('Limpar Todas as Contas')}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>{t('Limpar Todas as Contas')}</span>
            </button>
          )}

          <button
            onClick={handleOpenAddAccount}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm transition-all shadow-md shadow-indigo-900/20"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Nova Conta Bancária')}</span>
          </button>
        </div>

      </div>

      {/* Grid of Bank Accounts Cards or Empty State */}
      {accounts.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center shadow-2xs">
          <div className="w-16 h-16 bg-indigo-50 dark:bg-indigo-950/50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-indigo-600 dark:text-indigo-400">
            <Building2 className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">Nenhuma conta bancária cadastrada</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1 mb-6">
            Todas as contas foram excluídas com sucesso. Clique abaixo para cadastrar uma nova conta.
          </p>
          <button
            onClick={handleOpenAddAccount}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm transition-all shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar Nova Conta</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {accounts.map((acc) => {
            const finalBal = calculateAccountFinalBalance(acc, bankTransactions);
            const overdraft = calculateAccountOverdraft(acc);
            const totalAvail = finalBal + overdraft;
            const isSelected = acc.id === selectedAccountId;

            return (
              <div
                key={acc.id}
                onClick={() => setSelectedAccountId(acc.id)}
                className={`p-5 rounded-2xl border cursor-pointer transition-all relative overflow-hidden flex flex-col justify-between ${
                  isSelected
                    ? 'bg-slate-900 text-white border-indigo-500 shadow-lg ring-2 ring-indigo-500/50'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      Banco {acc.bankCode}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditAccount(acc);
                        }}
                        className="p-1 text-slate-400 hover:text-white transition-colors"
                        title="Editar Conta Bancária"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setAccountToDelete(acc);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
                        title="Excluir Conta Bancária e Transações"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-bold text-lg leading-tight">{acc.bankName}</h3>
                  <p className="text-xs opacity-75 mt-0.5">
                    {t('Ag:')} {acc.agency} | {t('C/C:')} {acc.accountNumber} ({t(acc.type)})
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-700/40 space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] opacity-70 uppercase tracking-wider">
                      {t('Saldo em Conta')}
                    </span>
                    <span className={`text-lg font-black ${finalBal < 0 ? 'text-red-500 font-bold' : isSelected ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {formatCurrency(finalBal)}
                    </span>
                  </div>

                  {overdraft > 0 && (
                    <>
                      <div className="flex items-center justify-between text-xs opacity-80">
                        <span>{t('Cheque Especial:')}</span>
                        <span className="font-semibold text-amber-500 dark:text-amber-400">+{formatCurrency(overdraft)}</span>
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-dashed border-slate-700/30 text-xs">
                        <span className="font-bold opacity-90">{t('Saldo + Cheque Especial:')}</span>
                        <span className={`font-black ${totalAvail < 0 ? 'text-red-500 font-bold' : isSelected ? 'text-cyan-300' : 'text-indigo-600 dark:text-cyan-400'}`}>
                          {formatCurrency(totalAvail)}
                        </span>
                      </div>
                    </>
                  )}

                  <span className={`text-[10px] opacity-60 block pt-0.5 ${acc.initialBalance < 0 ? 'text-red-400 font-bold' : ''}`}>
                    {t('Saldo Inicial:')} {formatCurrency(acc.initialBalance)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Account Detail & Extrato Section */}
      {selectedAccount && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-800/30">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: selectedAccount.color }} />
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                  {t('Extrato:')} {selectedAccount.bankName}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t('Agência')} {selectedAccount.agency} | {t('Conta')} {selectedAccount.accountNumber} ({t(selectedAccount.type)})
              </p>

              {/* Account Quick Balance Pill Group */}
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">{t('Saldo em Conta:')}</span>
                  <span className={`font-black ${calculatedFinalBal < 0 ? 'text-red-500 font-bold' : 'text-emerald-700 dark:text-emerald-300'}`}>
                    {formatCurrency(calculatedFinalBal)}
                  </span>
                </div>

                {calculateAccountOverdraft(selectedAccount) > 0 && (
                  <>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
                      <span className="text-amber-700 dark:text-amber-400 font-medium">{t('Cheque Especial:')}</span>
                      <span className="font-bold text-amber-800 dark:text-amber-300">
                        +{formatCurrency(calculateAccountOverdraft(selectedAccount))}
                      </span>
                    </div>

                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs">
                      <span className="text-indigo-700 dark:text-indigo-400 font-bold">{t('Saldo + Cheque Especial:')}</span>
                      <span className={`font-black ${(calculatedFinalBal + calculateAccountOverdraft(selectedAccount)) < 0 ? 'text-red-500 font-bold' : 'text-indigo-700 dark:text-indigo-300'}`}>
                        {formatCurrency(calculatedFinalBal + calculateAccountOverdraft(selectedAccount))}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ExportDropdown
                onExportPDF={handleExportPDF}
                onExportXLSX={handleExportXLSX}
                onExportCSV={handleExportCSV}
                label={t('Exportar Extrato')}
                totalRecordsCount={filteredTransactions.length}
              />

              {onOpenSmartReader && (
                <button
                  onClick={onOpenSmartReader}
                  className="px-3.5 py-2 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-bold rounded-xl text-xs border border-purple-200 dark:border-purple-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                  title={t('Importar Extrato PDF / Leitor Inteligente')}
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>{t('Importar Extrato PDF')}</span>
                </button>
              )}

              <button
                onClick={handleOpenAddTx}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{t('Incluir Lançamento')}</span>
              </button>

              <button
                onClick={() => onOpenStatementModal('bank', selectedAccount)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{t('Auditar Extrato')}</span>
              </button>

              {onClearAccountTransactions && selectedAccount && (
                <button
                  onClick={() => setShowClearStatementModal(true)}
                  className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold rounded-xl text-xs border border-rose-200 dark:border-rose-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                  title={t('Limpar Extrato')}
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  <span>{t('Limpar Extrato')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Filter Bar & Consolidated Summary */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 space-y-3">
            {/* Filter Inputs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={t('Buscar lançamentos no extrato (ex: PIX, Salário, Mercado)...')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
                />
              </div>

              {/* Month */}
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-medium"
              >
                <option value="all">{t('Todos os Meses')}</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthBR(m)}
                  </option>
                ))}
              </select>

              {/* Category */}
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-medium"
              >
                <option value="all">{t('Todas Categorias')}</option>
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {t(cat.name)}
                  </option>
                ))}
              </select>

              {/* Type */}
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-medium"
              >
                <option value="all">{t('Todos os Tipos')}</option>
                <option value="PIX">PIX</option>
                <option value="TED/DOC">TED/DOC</option>
                <option value="Boleto">{t('Boleto')}</option>
                <option value="Cartão">{t('Cartão')}</option>
                <option value="Transferência">{t('Transferência')}</option>
                <option value="Dinheiro">{t('Dinheiro')}</option>
                <option value="Outro">{t('Outro')}</option>
              </select>

              {(searchTerm || selectedCategory !== 'all' || selectedType !== 'all' || selectedMonth !== 'all') && (
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedCategory('all');
                    setSelectedType('all');
                    setSelectedMonth('all');
                  }}
                  className="px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl font-semibold transition-colors flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t('Limpar')}</span>
                </button>
              )}
            </div>

            {/* Consolidated KPI Summary for Filtered View */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/60">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  {t('Lançamentos Filtrados')}
                </span>
                <span className="text-sm font-black text-slate-800 dark:text-slate-200">
                  {filteredTransactions.length} {t('de')} {accountTransactions.length}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-emerald-200/70 dark:border-emerald-900/40">
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                  {t('Total Entradas (+)')}
                </span>
                <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                  +{formatMoney(totalIncomes)}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-rose-200/70 dark:border-rose-900/40">
                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
                  {t('Total Saídas (-)')}
                </span>
                <span className="text-sm font-black text-rose-600 dark:text-rose-400">
                  -{formatMoney(totalExpenses)}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-indigo-200/70 dark:border-indigo-900/40">
                <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider block">
                  {t('Saldo do Período')}
                </span>
                <span
                  className={`text-sm font-black ${
                    periodBalance < 0 ? 'text-red-500 font-bold' : 'text-indigo-600 dark:text-indigo-400'
                  }`}
                >
                  {formatMoney(periodBalance)}
                </span>
              </div>
            </div>
          </div>

          {/* Extrato Table for Selected Account */}
          <div className="p-6">
            {filteredTransactions.length === 0 ? (
              <div className="text-center py-12 text-slate-500">
                {accountTransactions.length === 0
                  ? t('Nenhum lançamento no extrato desta conta. Clique em "Incluir Lançamento" para cadastrar.')
                  : t('Nenhum lançamento corresponde aos filtros selecionados. Tente ajustar a busca.')}
              </div>
            ) : (
              <div className="max-h-[460px] overflow-y-auto relative border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 shadow-2xs">
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-3">{t('Data')}</th>
                      <th className="py-3 px-3 text-center">{t('Parcela')}</th>
                      <th className="py-3 px-3">{t('Descrição')}</th>
                      <th className="py-3 px-3">{t('Tipo')}</th>
                      <th className="py-3 px-3">{t('Categoria')}</th>
                      <th className="py-3 px-3 text-right">{t('Valor')}</th>
                      <th className="py-3 px-3 text-center">{t('Ações (Alterar/Excluir)')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredTransactions
                      .slice()
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((tItem) => {
                        const isIncome = tItem.amount > 0;
                        return (
                          <tr key={tItem.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-3 px-3 font-medium whitespace-nowrap">
                              <div className="flex flex-col">
                                <span>{formatDateBR(tItem.date)}</span>
                                {tItem.totalInstallments && tItem.totalInstallments > 1 && tItem.currentInstallment && tItem.currentInstallment > 1 && (
                                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono font-medium">
                                    +{(tItem.currentInstallment - 1) * 30} {t('dias')}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              {tItem.totalInstallments && tItem.totalInstallments > 1 ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                  <Layers className="w-3 h-3 text-indigo-500" />
                                  <span>{tItem.currentInstallment || 1}/{tItem.totalInstallments}</span>
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400 font-medium">{t('À vista')}</span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-100">
                              {tItem.description}
                              {(tItem.amount === 0 || tItem.description.toLowerCase().includes('saldo do dia')) && (
                                <span className="ml-2 px-1.5 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded font-semibold border border-slate-200 dark:border-slate-700">
                                  {t('Informativo')}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 dark:bg-slate-800">
                                {isSaldoDoDia(tItem.description) ? t('Informativo') : t(tItem.type)}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                                {isSaldoDoDia(tItem.description) ? t('Saldo') : t(tItem.category)}
                              </span>
                            </td>
                            <td className={`py-3 px-3 text-right font-bold whitespace-nowrap ${
                              isSaldoDoDia(tItem.description) || tItem.amount === 0
                                ? 'text-slate-500 dark:text-slate-400'
                                : isIncome
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-500 font-bold'
                            }`}>
                              {isSaldoDoDia(tItem.description) || tItem.amount === 0 ? (
                                <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                  {formatMoney(0)} <span className="text-[10px] text-slate-400">({t('Informativo')})</span>
                                </span>
                              ) : isIncome ? (
                                `+${formatMoney(tItem.amount)}`
                              ) : (
                                formatMoney(tItem.amount)
                              )}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => handleOpenEditTx(tItem)}
                                  className="p-1 text-slate-400 hover:text-indigo-600"
                                  title={t('Alterar Registro')}
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => setTransactionToDelete(tItem)}
                                  className="p-1 text-slate-400 hover:text-rose-600"
                                  title={t('Excluir Registro')}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Add Account */}
      <AddAccountModal
        isOpen={showAddAccModal}
        onClose={() => setShowAddAccModal(false)}
        onAdd={onAddAccount}
      />

      {/* Modal Edit Account */}
      {editingAccount && (
        <EditAccountModal
          key={editingAccount.id}
          account={editingAccount}
          onClose={() => setEditingAccount(null)}
          onSave={onEditAccount}
          onDeleteRequest={(acc) => {
            setEditingAccount(null);
            setAccountToDelete(acc);
          }}
        />
      )}

      {/* Modal Add / Edit Transaction */}
      {(showAddTxModal || editingTransaction) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-8 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Plus className="w-5 h-5 text-indigo-600" />
              <span>{editingTransaction ? t('Alterar Lançamento Bancário') : t('Incluir Lançamento Bancário')}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
              {editingTransaction
                ? t('Edite as informações deste lançamento.')
                : t('Cadastre lançamento avulso ou parcelado com vencimentos a cada 30 dias.')}
            </p>
            <form onSubmit={editingTransaction ? handleSaveEditTx : handleSaveAddTx} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold flex items-center gap-1 text-slate-700 dark:text-slate-300">
                    <CalendarDays className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{numTxParcelas > 1 && !editingTransaction ? t('Data do 1º Lançamento') : t('Data')}</span>
                  </label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Natureza')}</label>
                  <select
                    value={txIsExpense ? 'debit' : 'credit'}
                    onChange={(e) => setTxIsExpense(e.target.value === 'debit')}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <option value="debit">{t('🔴 Débito / Saída (-)')}</option>
                    <option value="credit">{t('🟢 Crédito / Entrada (+)')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Descrição do Lançamento')}</label>
                <input
                  type="text"
                  placeholder={t('Ex: Salário, Supermercado, Pix Recebido, Contrato, Fornecedor')}
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
                  required
                />
              </div>

              {/* Installments & Amount Group (only when creating new transaction) */}
              {!editingTransaction ? (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-indigo-500" />
                          <span>{t('Número de Parcelas')}</span>
                        </span>
                        <span className="text-[11px] font-normal text-slate-500">
                          {numTxParcelas === 1 ? t('À vista / Única') : `${numTxParcelas}x ${t('parcelado')}`}
                        </span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="72"
                        value={txInstallments}
                        onChange={(e) => setTxInstallments(e.target.value)}
                        className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-white dark:bg-slate-900 text-sm font-black text-slate-800 dark:text-slate-100"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {txIsAmountPerInstallment ? t('Valor por Parcela (R$)') : t('Valor Total (R$)')}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="Ex: 150.00"
                        value={txAmount}
                        onChange={(e) => setTxAmount(e.target.value)}
                        className={`w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-white dark:bg-slate-900 text-sm font-black ${
                          txIsExpense ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                        required
                      />
                    </div>
                  </div>

                  {/* Quick Installment Buttons */}
                  <div className="flex flex-wrap gap-1.5">
                    {['1', '2', '3', '6', '10', '12', '24'].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTxInstallments(val)}
                        className={`px-2.5 py-1 text-xs rounded-lg font-bold border transition-all ${
                          txInstallments === val
                            ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {val === '1' ? '1x (Única)' : `${val}x`}
                      </button>
                    ))}
                  </div>

                  {numTxParcelas > 1 && (
                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-400 font-medium">{t('Modo de cálculo:')}</span>
                        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={() => setTxIsAmountPerInstallment(false)}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                              !txIsAmountPerInstallment
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {t('Dividir Total')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTxIsAmountPerInstallment(true)}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                              txIsAmountPerInstallment
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {t('Valor por Parcela')}
                          </button>
                        </div>
                      </div>

                      {/* 30-day banner */}
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 text-xs border border-indigo-200/60 dark:border-indigo-800/60">
                        <CalendarClock className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span>
                          {t('Vencimentos/Lançamentos programados a cada 30 dias corridos (+30 dias por parcela).')}
                        </span>
                      </div>

                      {/* Live Preview of Installments */}
                      {previewTxSchedule.length > 0 && (
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setTxShowPreview((v) => !v)}
                            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-between w-full"
                          >
                            <span>{t('Pré-visualização das')} {numTxParcelas} {t('datas (+30 dias):')}</span>
                            <span className="text-indigo-600 dark:text-indigo-400">{txShowPreview ? t('Ocultar ▲') : t('Mostrar ▼')}</span>
                          </button>

                          {txShowPreview && (
                            <div className="max-h-32 overflow-y-auto space-y-1 rounded-lg border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 text-xs">
                              {previewTxSchedule.map((item, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-slate-700 dark:text-slate-300 font-mono text-[11px]"
                                >
                                  <span className="font-sans font-semibold text-slate-800 dark:text-slate-200">
                                    {t('Parcela')} {idx + 1}/{numTxParcelas}
                                  </span>
                                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                                    {t('Data:')} {formatDateBR(item.date)} {idx > 0 ? `(+${idx * 30}d)` : '(1ª)'}
                                  </span>
                                  <span className="font-bold text-slate-900 dark:text-slate-100">
                                    {formatMoney(Math.abs(item.amount))}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Valor (R$)')}</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex: 150.00"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-black"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Categoria')}</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    {activeCategories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {t(cat.name)} ({t(cat.type)})
                      </option>
                    ))}
                    {!activeCategories.some((c) => c.name === txCategory) && txCategory && (
                      <option value={txCategory}>{t(txCategory)}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Tipo de Pagamento')}</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as any)}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    <option value="PIX">PIX</option>
                    <option value="TED">TED</option>
                    <option value="Boleto">{t('Boleto')}</option>
                    <option value="Cartão">{t('Cartão')}</option>
                    <option value="Tarifa">{t('Tarifa')}</option>
                    <option value="Rendimento">{t('Rendimento')}</option>
                    <option value="Outros">{t('Outros')}</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddTxModal(false);
                    setEditingTransaction(null);
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl font-medium text-xs text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {t('Cancelar')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  {numTxParcelas > 1 && !editingTransaction ? (
                    <>
                      <Layers className="w-4 h-4" />
                      <span>{t('Gerar')} {numTxParcelas} {t('Parcelas a cada 30 dias')}</span>
                    </>
                  ) : (
                    <span>{t('Salvar Lançamento')}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal - Delete Account */}
      {accountToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('Excluir Conta Bancária')}</h3>
                <p className="text-xs text-slate-500">{t('Ação irreversível')}</p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl space-y-2 border border-slate-200/60 dark:border-slate-700/50">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {accountToDelete.bankName} ({t('Banco')} {accountToDelete.bankCode})
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Agência')}: {accountToDelete.agency} | {t('C/C:')} {accountToDelete.accountNumber} ({t(accountToDelete.type)})
              </p>

              {(() => {
                const linkedTxs = bankTransactions.filter((t) => t.accountId === accountToDelete.id).length;
                const linkedCards = cards.filter((c) => c.bankId === accountToDelete.id).length;
                return (
                  <div className="text-xs text-amber-600 dark:text-amber-400 pt-2 border-t border-slate-200 dark:border-slate-700/60 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {t('Atenção: Ao excluir esta conta,')} <strong>{linkedTxs} {t('transação(ões)')}</strong> {t('do extrato bancário')}
                      {linkedCards > 0 ? ` ${t('e')} ${linkedCards} ${t('cartão(ões) de crédito vinculado(s)')}` : ''} {t('serão excluídos permanentemente.')}
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAccountToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const idToDelete = accountToDelete.id;
                  onDeleteAccount(idToDelete);
                  const remaining = accounts.filter((a) => a.id !== idToDelete);
                  setSelectedAccountId(remaining[0]?.id ?? '');
                  setAccountToDelete(null);
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-900/30 transition-colors"
              >
                {t('Excluir Definitivamente')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal - Delete Bank Transaction */}
      {transactionToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('Excluir Lançamento')}</h3>
                <p className="text-xs text-slate-500">{t('Confirmar exclusão no extrato')}</p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl space-y-1.5 border border-slate-200/60 dark:border-slate-700/50">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {transactionToDelete.description}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Data:')} {formatDateBR(transactionToDelete.date)} | {t('Categoria:')} {t(transactionToDelete.category)}
              </p>
              <p className="text-sm font-black text-slate-900 dark:text-white pt-1">
                {t('Valor:')} {formatMoney(transactionToDelete.amount)}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTransactionToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTransaction(transactionToDelete.id);
                  setTransactionToDelete(null);
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-900/30 transition-colors"
              >
                {t('Excluir Definitivamente')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Clear Statement of Selected Account */}
      {showClearStatementModal && selectedAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-slate-900 dark:text-slate-100 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 dark:bg-rose-950/50 rounded-2xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black">{t('Limpar Extrato da Conta')}</h3>
                <p className="text-xs text-rose-500 font-semibold">{selectedAccount.bankName} - {selectedAccount.accountNumber}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('Esta ação excluirá permanentemente todos os lançamentos desta conta.')} {t('Operação irreversível')}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowClearStatementModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onClearAccountTransactions) {
                    onClearAccountTransactions(selectedAccount.id);
                  }
                  setShowClearStatementModal(false);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-black shadow-md shadow-rose-900/30 transition-colors cursor-pointer"
              >
                {t('Confirmar Limpeza')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Clear All Accounts */}
      {showClearAllAccountsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-slate-900 dark:text-slate-100 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 dark:bg-rose-950/50 rounded-2xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black">{t('Limpar Todas as Contas')}</h3>
                <p className="text-xs text-rose-500 font-semibold">{t('Operação irreversível')}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('Esta ação excluirá permanentemente todas as suas contas bancárias e extratos.')}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowClearAllAccountsModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onClearAllAccounts) {
                    onClearAllAccounts();
                  }
                  setShowClearAllAccountsModal(false);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-black shadow-md shadow-rose-900/30 transition-colors cursor-pointer"
              >
                {t('Confirmar Limpeza')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
