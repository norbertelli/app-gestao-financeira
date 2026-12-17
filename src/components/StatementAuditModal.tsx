import React, { useState } from 'react';
import {
  BankAccount,
  BankTransaction,
  CategoryItem,
  CreditCard,
  CardTransaction,
  Investment,
  InvestmentTransaction,
  EntityId,
} from '../types';
import { INITIAL_CATEGORIES } from '../data/initialData';
import {
  calculateAccountFinalBalance,
  calculateCardCurrentInvoice,
  calculateInvestmentCurrentBalance,
  getCurrentYearMonth,
} from '../utils/financeUtils';
import {
  exportBankStatementToPDF,
  exportBankStatementToExcel,
} from '../utils/exportUtils';
import { ExportDropdown } from './ExportDropdown';
import { useLanguage } from '../context/LanguageContext';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Search,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  CreditCard as CardIcon,
  Building2,
  TrendingUp,
} from 'lucide-react';

interface StatementAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: 'bank' | 'card' | 'investment';
  bankAccount?: BankAccount;
  creditCard?: CreditCard;
  investment?: Investment;
  categories?: CategoryItem[];
  bankTransactions: BankTransaction[];
  cardTransactions: CardTransaction[];
  investmentTransactions: InvestmentTransaction[];
  onAddBankTx?: (tx: Omit<BankTransaction, 'id'>) => void;
  onDeleteBankTx?: (id: EntityId) => void;
  onAddCardTx?: (tx: Omit<CardTransaction, 'id'>) => void;
  onDeleteCardTx?: (id: EntityId) => void;
  onAddInvestmentTx?: (tx: Omit<InvestmentTransaction, 'id'>) => void;
  onDeleteInvestmentTx?: (id: EntityId) => void;
}

export const StatementAuditModal: React.FC<StatementAuditModalProps> = ({
  isOpen,
  onClose,
  entityType,
  bankAccount,
  creditCard,
  investment,
  categories = INITIAL_CATEGORIES,
  bankTransactions,
  cardTransactions,
  investmentTransactions,
  onAddBankTx,
  onDeleteBankTx,
  onAddCardTx,
  onDeleteCardTx,
  onAddInvestmentTx,
  onDeleteInvestmentTx,
}) => {
  const { t, formatMoney, formatDate, formatMonth } = useLanguage();
  if (!isOpen) return null;

  const activeCategories = categories && categories.length > 0 ? categories : INITIAL_CATEGORIES;
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth());
  const [showAddForm, setShowAddForm] = useState(false);

  // Form states for manual additions
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newDesc, setNewDesc] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newCategory, setNewCategory] = useState<any>(() => activeCategories[0]?.name || 'Outros');
  const [newType, setNewType] = useState<any>('PIX');

  // Filtered transactions & Balance calculations
  let initialBal = 0;
  let finalBal = 0;
  let totalCredits = 0;
  let totalDebits = 0;
  let title = '';
  let subtitle = '';
  let entityColor = '#0038A8';

  if (entityType === 'bank' && bankAccount) {
    title = `${bankAccount.bankName} (Banco ${bankAccount.bankCode})`;
    subtitle = `Ag: ${bankAccount.agency} | CC: ${bankAccount.accountNumber} - ${t('Extrato')}`;
    entityColor = bankAccount.color || '#0038A8';
    initialBal = bankAccount.initialBalance;

    const txs = bankTransactions.filter((t) => t.accountId === bankAccount.id);
    finalBal = calculateAccountFinalBalance(bankAccount, bankTransactions);

    totalCredits = txs.filter((t) => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
    totalDebits = txs.filter((t) => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0);
  } else if (entityType === 'card' && creditCard) {
    title = creditCard.name;
    subtitle = `${t('Cartão')} ${creditCard.brand.toUpperCase()} ****${creditCard.lastFourDigits} | ${t('cards.closingDay', 'Melhor Dia')}: ${creditCard.closingDay} | ${t('cards.dueDay', 'Vencimento')}: ${t('Dia')} ${creditCard.dueDay}`;
    entityColor = creditCard.color || '#820AD1';
    initialBal = 0; // Card invoice balance

    finalBal = calculateCardCurrentInvoice(creditCard.id, cardTransactions, selectedMonth);
    const cardTxs = cardTransactions.filter((t) => t.cardId === creditCard.id && t.invoiceMonth === selectedMonth);
    totalDebits = cardTxs.reduce((sum, t) => sum + Math.abs(t.amount), 0);
  } else if (entityType === 'investment' && investment) {
    title = `${investment.assetName} - ${investment.institution}`;
    subtitle = `${t('Investimento')} (${t(investment.assetType)}) | ${t('Aporte Inicial')}: ${formatMoney(investment.initialBalance)}`;
    entityColor = investment.color || '#E53935';
    initialBal = investment.initialBalance;

    finalBal = calculateInvestmentCurrentBalance(investment, investmentTransactions);
    const invTxs = investmentTransactions.filter((t) => t.investmentId === investment.id);
    totalCredits = invTxs.filter((t) => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
    totalDebits = invTxs.filter((t) => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0);
  }

  const handleCreateTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(newAmount);
    if (isNaN(parsedAmount) || !newDesc.trim()) return;

    if (entityType === 'bank' && bankAccount && onAddBankTx) {
      onAddBankTx({
        accountId: bankAccount.id,
        date: newDate,
        description: newDesc.trim(),
        amount: parsedAmount,
        category: newCategory,
        type: newType,
        status: 'Concluído',
      });
    } else if (entityType === 'card' && creditCard && onAddCardTx) {
      onAddCardTx({
        cardId: creditCard.id,
        date: newDate,
        description: newDesc.trim(),
        amount: Math.abs(parsedAmount),
        category: newCategory,
        currentInstallment: 1,
        totalInstallments: 1,
        invoiceMonth: selectedMonth,
        status: 'Aberto',
      });
    } else if (entityType === 'investment' && investment && onAddInvestmentTx) {
      onAddInvestmentTx({
        investmentId: investment.id,
        date: newDate,
        type: parsedAmount >= 0 ? 'Rendimento' : 'Resgate',
        amount: parsedAmount,
        notes: newDesc.trim(),
      });
    }

    setNewDesc('');
    setNewAmount('');
    setShowAddForm(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 my-8">
        {/* Modal Header */}
        <div
          className="p-6 text-white flex items-start justify-between relative overflow-hidden"
          style={{ backgroundColor: entityColor }}
        >
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-md mb-2">
              {entityType === 'bank' && <Building2 className="w-3.5 h-3.5" />}
              {entityType === 'card' && <CardIcon className="w-3.5 h-3.5" />}
              {entityType === 'investment' && <TrendingUp className="w-3.5 h-3.5" />}
              <span>
                {entityType === 'bank' ? t('Conferência de Conta Bancária') : entityType === 'card' ? t('Fatura / Extrato do Cartão') : t('Movimentação do Investimento')}
              </span>
            </div>
            <h2 className="text-2xl font-bold">{title}</h2>
            <p className="text-sm opacity-90 mt-1">{subtitle}</p>
          </div>

          <button
            onClick={onClose}
            className="p-2 bg-white/20 hover:bg-white/30 rounded-full transition-colors text-white z-10"
            title={t('common.cancel', 'Fechar')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Balance Reconciliation Summary Bar */}
        <div className="bg-slate-50 dark:bg-slate-800/80 p-5 border-b border-slate-200 dark:border-slate-700">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-center sm:text-left">
            {entityType !== 'card' && (
              <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">{t('accounts.initialBalance', 'Saldo Inicial')}</span>
                <span className="text-lg font-bold text-slate-800 dark:text-slate-100">
                  {formatMoney(initialBal)}
                </span>
              </div>
            )}

            {entityType === 'card' && (
              <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">{t('Mês da Fatura')}</span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="mt-1 text-sm font-semibold bg-transparent border border-slate-300 dark:border-slate-700 rounded px-2 py-0.5 text-slate-800 dark:text-slate-200"
                />
              </div>
            )}

            <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <span className="text-xs text-emerald-600 dark:text-emerald-400 block font-medium">{t('Total Entradas')}</span>
              <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 justify-center sm:justify-start">
                <ArrowUpRight className="w-4 h-4" />
                {formatMoney(totalCredits)}
              </span>
            </div>

            <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <span className="text-xs text-rose-600 dark:text-rose-400 block font-medium">{t('Total Saídas / Gastos')}</span>
              <span className="text-lg font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1 justify-center sm:justify-start">
                <ArrowDownRight className="w-4 h-4" />
                {formatMoney(totalDebits)}
              </span>
            </div>

            <div className={`p-3 rounded-xl border shadow-2xs ${
              entityType === 'card'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'
                : finalBal < 0
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
            }`}>
              <div className={`flex items-center gap-1.5 justify-center sm:justify-start text-xs font-semibold ${
                entityType === 'card'
                  ? 'text-red-700 dark:text-red-300'
                  : finalBal < 0
                  ? 'text-red-700 dark:text-red-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}>
                <CheckCircle2 className={`w-4 h-4 ${entityType === 'card' || finalBal < 0 ? 'text-red-600' : 'text-emerald-600'}`} />
                <span>
                  {entityType === 'card' ? t('Valor da Fatura') : t('Saldo Final Calculado')}
                </span>
              </div>
              <span className={`text-xl font-black mt-0.5 block ${
                entityType === 'card'
                  ? 'text-red-600 dark:text-red-400 font-bold'
                  : finalBal < 0
                  ? 'text-red-600 dark:text-red-400 font-bold'
                  : 'text-emerald-800 dark:text-emerald-200'
              }`}>
                {entityType === 'card' ? `-${formatMoney(finalBal)}` : formatMoney(finalBal)}
              </span>
            </div>
          </div>
        </div>

        {/* Filters & Actions Bar */}
        <div className="p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={t('Buscar por descrição...')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg border border-transparent focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition-all"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="py-1.5 px-3 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg border border-transparent focus:border-indigo-500 text-slate-700 dark:text-slate-200 outline-none font-medium"
            >
              <option value="all">{t('Todas as Categorias')}</option>
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {t(cat.name)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {entityType === 'bank' && bankAccount && (
              <ExportDropdown
                onExportPDF={() => {
                  const filtered = bankTransactions
                    .filter((t) => t.accountId === bankAccount.id)
                    .filter((t) => {
                      const matchesSearch = searchTerm.trim() === '' || t.description.toLowerCase().includes(searchTerm.toLowerCase());
                      const matchesCat = selectedCategory === 'all' || t.category === selectedCategory;
                      return matchesSearch && matchesCat;
                    });
                  exportBankStatementToPDF({
                    account: bankAccount,
                    transactions: filtered,
                    filters: {
                      searchTerm: searchTerm.trim() || undefined,
                      category: selectedCategory,
                    },
                    initialBalance: initialBal,
                    finalBalance: finalBal,
                    totalIncomes: totalCredits,
                    totalExpenses: totalDebits,
                  });
                }}
                onExportXLSX={() => {
                  const filtered = bankTransactions
                    .filter((t) => t.accountId === bankAccount.id)
                    .filter((t) => {
                      const matchesSearch = searchTerm.trim() === '' || t.description.toLowerCase().includes(searchTerm.toLowerCase());
                      const matchesCat = selectedCategory === 'all' || t.category === selectedCategory;
                      return matchesSearch && matchesCat;
                    });
                  exportBankStatementToExcel(
                    {
                      account: bankAccount,
                      transactions: filtered,
                      filters: {
                        searchTerm: searchTerm.trim() || undefined,
                        category: selectedCategory,
                      },
                      initialBalance: initialBal,
                      finalBalance: finalBal,
                      totalIncomes: totalCredits,
                      totalExpenses: totalDebits,
                    },
                    'xlsx'
                  );
                }}
                onExportCSV={() => {
                  const filtered = bankTransactions
                    .filter((t) => t.accountId === bankAccount.id)
                    .filter((t) => {
                      const matchesSearch = searchTerm.trim() === '' || t.description.toLowerCase().includes(searchTerm.toLowerCase());
                      const matchesCat = selectedCategory === 'all' || t.category === selectedCategory;
                      return matchesSearch && matchesCat;
                    });
                  exportBankStatementToExcel(
                    {
                      account: bankAccount,
                      transactions: filtered,
                      filters: {
                        searchTerm: searchTerm.trim() || undefined,
                        category: selectedCategory,
                      },
                      initialBalance: initialBal,
                      finalBalance: finalBal,
                      totalIncomes: totalCredits,
                      totalExpenses: totalDebits,
                    },
                    'csv'
                  );
                }}
                label={t('common.export', 'Exportar')}
              />
            )}

            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? t('common.cancel', 'Cancelar') : t('Novo Lançamento')}</span>
            </button>
          </div>
        </div>

        {/* Form to add manual transaction */}
        {showAddForm && (
          <form onSubmit={handleCreateTransaction} className="p-4 bg-indigo-50/70 dark:bg-indigo-950/30 border-b border-indigo-200 dark:border-indigo-900 grid grid-cols-1 sm:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">{t('common.date', 'Data')}</label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                required
                className="w-full px-2 py-1 text-sm bg-white dark:bg-slate-800 border rounded text-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">{t('common.description', 'Descrição')}</label>
              <input
                type="text"
                placeholder={t('Ex: Compra Mercado', 'Ex: Compra Mercado')}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                required
                className="w-full px-2 py-1 text-sm bg-white dark:bg-slate-800 border rounded text-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">{t('common.category', 'Categoria')}</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-2 py-1 text-sm bg-white dark:bg-slate-800 border rounded text-slate-800 dark:text-slate-100"
              >
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {t(cat.name)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">{t('common.amount', 'Valor')}</label>
              <input
                type="number"
                step="0.01"
                placeholder="Ex: -150.00"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                required
                className="w-full px-2 py-1 text-sm bg-white dark:bg-slate-800 border rounded text-slate-800 dark:text-slate-100 font-bold"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded shadow-2xs transition-colors"
              >
                {t('common.save', 'Salvar')}
              </button>
            </div>
          </form>
        )}

        {/* Statement Items Table */}
        <div className="p-4 max-h-[420px] overflow-y-auto">
          {entityType === 'bank' && bankAccount && (
            <BankStatementList
              account={bankAccount}
              transactions={bankTransactions}
              searchTerm={searchTerm}
              categoryFilter={selectedCategory}
              onDelete={onDeleteBankTx}
            />
          )}

          {entityType === 'card' && creditCard && (
            <CardStatementList
              card={creditCard}
              transactions={cardTransactions}
              selectedMonth={selectedMonth}
              searchTerm={searchTerm}
              categoryFilter={selectedCategory}
              onDelete={onDeleteCardTx}
            />
          )}

          {entityType === 'investment' && investment && (
            <InvestmentStatementList
              investment={investment}
              transactions={investmentTransactions}
              searchTerm={searchTerm}
              onDelete={onDeleteInvestmentTx}
            />
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>{t('Conferência de extrato sincronizada com Saldo Inicial')}</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-lg font-medium transition-colors"
          >
            {t('Fechar Extrato')}
          </button>
        </div>
      </div>
    </div>
  );
};

// Helper component for Bank Statements list
function BankStatementList({
  account,
  transactions,
  searchTerm,
  categoryFilter,
  onDelete,
}: {
  account: BankAccount;
  transactions: BankTransaction[];
  searchTerm: string;
  categoryFilter: string;
  onDelete?: (id: EntityId) => void;
}) {
  const { t, formatMoney, formatDate } = useLanguage();
  const filtered = transactions
    .filter((t) => t.accountId === account.id)
    .filter((t) => t.description.toLowerCase().includes(searchTerm.toLowerCase()))
    .filter((t) => (categoryFilter === 'all' ? true : t.category === categoryFilter))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (filtered.length === 0) {
    return (
      <div className="text-center py-12 text-slate-500 dark:text-slate-400">
        <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-60" />
        <p className="font-medium">{t('Nenhum lançamento encontrado no extrato.')}</p>
        <p className="text-xs opacity-75 mt-0.5">{t('Utilize o leitor de extratos ou adicione um novo lançamento.')}</p>
      </div>
    );
  }

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full text-left border-collapse text-sm">
        <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 shadow-2xs">
          <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <th className="py-3 px-3">{t('common.date', 'Data')}</th>
            <th className="py-3 px-3">{t('common.description', 'Descrição')}</th>
            <th className="py-3 px-3">{t('Tipo')}</th>
            <th className="py-3 px-3">{t('common.category', 'Categoria')}</th>
            <th className="py-3 px-3 text-right">{t('common.amount', 'Valor')}</th>
            <th className="py-3 px-3 text-center">{t('Ações')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((tItem) => {
            const isIncome = tItem.amount > 0;
            return (
              <tr key={tItem.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-2.5 px-3 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {formatDate(tItem.date)}
                </td>
                <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-100">
                  {tItem.description}
                  {(tItem.amount === 0 || tItem.description.toLowerCase().includes('saldo do dia')) && (
                    <span className="ml-2 px-1.5 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 rounded font-semibold border border-slate-200 dark:border-slate-700">
                      {t('Informativo')}
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {t(tItem.type)}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                    {t(tItem.category)}
                  </span>
                </td>
                <td className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${
                  tItem.amount === 0
                    ? 'text-slate-500 dark:text-slate-400'
                    : isIncome
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-500 font-bold'
                }`}>
                  {tItem.amount === 0 ? (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      {formatMoney(0)} <span className="text-[10px] text-slate-400">({t('Informativo')})</span>
                    </span>
                  ) : isIncome ? (
                    `+${formatMoney(tItem.amount)}`
                  ) : (
                    formatMoney(tItem.amount)
                  )}
                </td>
                <td className="py-2.5 px-3 text-center">
                  {onDelete && (
                    <button
                      onClick={() => onDelete(tItem.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      title={t('Excluir lançamento')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Helper component for Credit Card Statements list
function CardStatementList({
  card,
  transactions,
  selectedMonth,
  searchTerm,
  categoryFilter,
  onDelete,
}: {
  card: CreditCard;
  transactions: CardTransaction[];
  selectedMonth: string;
  searchTerm: string;
  categoryFilter: string;
  onDelete?: (id: EntityId) => void;
}) {
  const { t, formatMoney, formatDate, formatMonth } = useLanguage();
  const filtered = transactions
    .filter((t) => t.cardId === card.id && t.invoiceMonth === selectedMonth)
    .filter((t) => t.description.toLowerCase().includes(searchTerm.toLowerCase()))
    .filter((t) => (categoryFilter === 'all' ? true : t.category === categoryFilter))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (filtered.length === 0) {
    return (
      <div className="text-center py-12 text-slate-500 dark:text-slate-400">
        <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-60" />
        <p className="font-medium">{t('Nenhum lançamento nesta fatura')} ({formatMonth(selectedMonth)}).</p>
        <p className="text-xs opacity-75 mt-0.5">{t('Selecione outro mês para visualizar faturas futuras ou passadas.')}</p>
      </div>
    );
  }

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full text-left border-collapse text-sm">
        <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 shadow-2xs">
          <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <th className="py-3 px-3">{t('Data Parcela')}</th>
            <th className="py-3 px-3">{t('Data Compra')}</th>
            <th className="py-3 px-3">{t('common.description', 'Descrição')}</th>
            <th className="py-3 px-3">{t('common.installments', 'Parcela')}</th>
            <th className="py-3 px-3">{t('common.category', 'Categoria')}</th>
            <th className="py-3 px-3 text-right">{t('Valor Na Fatura')}</th>
            <th className="py-3 px-3 text-center">{t('Ações')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((tItem) => (
            <tr key={tItem.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
              <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                {formatDate(tItem.date)}
              </td>
              <td className="py-2.5 px-3 font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap text-xs">
                {tItem.purchaseDate ? formatDate(tItem.purchaseDate) : formatDate(tItem.date)}
              </td>
              <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-100">
                {tItem.description}
              </td>
              <td className="py-2.5 px-3 whitespace-nowrap">
                <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200/50">
                  {tItem.currentInstallment}/{tItem.totalInstallments}
                </span>
              </td>
              <td className="py-2.5 px-3">
                <span className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                  {t(tItem.category)}
                </span>
              </td>
              <td className="py-2.5 px-3 text-right font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                {formatMoney(tItem.amount)}
              </td>
              <td className="py-2.5 px-3 text-center">
                {onDelete && (
                  <button
                    onClick={() => onDelete(tItem.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    title={t('Excluir lançamento')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Helper component for Investment Statements list
function InvestmentStatementList({
  investment,
  transactions,
  searchTerm,
  onDelete,
}: {
  investment: Investment;
  transactions: InvestmentTransaction[];
  searchTerm: string;
  onDelete?: (id: EntityId) => void;
}) {
  const { t, formatMoney, formatDate } = useLanguage();
  const filtered = transactions
    .filter((t) => t.investmentId === investment.id)
    .filter((t) => (t.notes || '').toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (filtered.length === 0) {
    return (
      <div className="text-center py-12 text-slate-500 dark:text-slate-400">
        <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-60" />
        <p className="font-medium">{t('Nenhuma movimentação registrada para este investimento.')}</p>
        <p className="text-xs opacity-75 mt-0.5">{t('Registre aportes, resgates ou rendimentos recebidos.')}</p>
      </div>
    );
  }

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full text-left border-collapse text-sm">
        <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 shadow-2xs">
          <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <th className="py-3 px-3">{t('common.date', 'Data')}</th>
            <th className="py-3 px-3">{t('Tipo de Movimentação')}</th>
            <th className="py-3 px-3">{t('Observações')}</th>
            <th className="py-3 px-3 text-right">{t('common.amount', 'Valor')}</th>
            <th className="py-3 px-3 text-center">{t('Ações')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((tItem) => {
            const isPositive = tItem.amount >= 0;
            return (
              <tr key={tItem.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-2.5 px-3 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {formatDate(tItem.date)}
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${tItem.type === 'Rendimento' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : tItem.type === 'Aporte' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' : 'bg-amber-100 text-amber-800'}`}>
                    {t(tItem.type)}
                  </span>
                </td>
                <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-100">
                  {tItem.notes || '-'}
                </td>
                <td className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {isPositive ? `+${formatMoney(tItem.amount)}` : formatMoney(tItem.amount)}
                </td>
                <td className="py-2.5 px-3 text-center">
                  {onDelete && (
                    <button
                      onClick={() => onDelete(tItem.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      title={t('Excluir lançamento')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
