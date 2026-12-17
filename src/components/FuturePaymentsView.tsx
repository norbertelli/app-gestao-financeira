import React, { useState, useMemo } from 'react';
import {
  BankAccount,
  BankTransaction,
  CategoryItem,
  FuturePayment,
  PaymentNature,
  TransactionCategory,
} from '../types';
import { INITIAL_CATEGORIES } from '../data/initialData';
import {
  formatCurrency,
  formatDateBR,
  generateFuturePaymentInstallments,
  addDaysToDate,
  calculateAccountFinalBalance,
} from '../utils/financeUtils';
import { isDebtLinkedPayment } from '../utils/debtTransferUtils';
import {
  exportFuturePaymentsToPDF,
  exportFuturePaymentsToExcel,
} from '../utils/exportUtils';
import { ExportDropdown } from './ExportDropdown';
import {
  CalendarClock,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Building2,
  Receipt,
  ArrowRight,
  DollarSign,
  Search,
  RefreshCw,
  Filter,
  ArrowDownCircle,
  ArrowUpCircle,
  Layers,
  CalendarDays,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface FuturePaymentsViewProps {
  futurePayments: FuturePayment[];
  accounts: BankAccount[];
  bankTransactions?: BankTransaction[];
  categories?: CategoryItem[];
  onAddPayment?: (payment: Omit<FuturePayment, 'id'>) => void;
  onEditPayment?: (payment: FuturePayment) => void;
  onDeletePayment?: (id: number | string) => void;
  onAddFuturePayment?: (payment: Omit<FuturePayment, 'id'>) => void;
  onAddFuturePayments?: (payments: Omit<FuturePayment, 'id'>[]) => void;
  onEditFuturePayment?: (payment: FuturePayment) => void;
  onDeleteFuturePayment?: (id: number | string) => void;
  onPayPayment: (
    paymentId: FuturePayment['id'],
    details: { paymentDate: string; bankAccountId: BankAccount['id']; paidAmount: number }
  ) => void;
  onClearFuturePayments?: () => void;
}

const getTodayStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// ISOLATED SUB-COMPONENT: Add Future Payment Modal
interface AddFuturePaymentModalProps {
  isOpen: boolean;
  categories?: CategoryItem[];
  onClose: () => void;
  onAdd: (payment: Omit<FuturePayment, 'id'>) => void;
  onAddBatch?: (payments: Omit<FuturePayment, 'id'>[]) => void;
}

const AddFuturePaymentModal: React.FC<AddFuturePaymentModalProps> = ({
  isOpen,
  categories = INITIAL_CATEGORIES,
  onClose,
  onAdd,
  onAddBatch,
}) => {
  const { t, formatMoney } = useLanguage();
  const todayStr = getTodayStr();
  const [nature, setNature] = useState<PaymentNature>('Pagar');
  const [dueDate, setDueDate] = useState(todayStr);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<TransactionCategory>(() => categories[0]?.name || 'Moradia');
  const [notes, setNotes] = useState('');

  // Installments configuration
  const [installmentsCount, setInstallmentsCount] = useState<string>('1');
  const [isAmountPerInstallment, setIsAmountPerInstallment] = useState<boolean>(false);
  const [showSchedulePreview, setShowSchedulePreview] = useState<boolean>(true);

  const numParcelas = Math.max(1, parseInt(installmentsCount, 10) || 1);
  const numericAmount = parseFloat(amountInput) || 0;

  // Live schedule preview for installments spaced by 30 days
  const previewSchedule = useMemo(() => {
    if (numericAmount <= 0) return [];
    return generateFuturePaymentInstallments({
      description: description.trim() || 'Lançamento',
      totalAmount: numericAmount,
      totalInstallments: numParcelas,
      firstDueDate: dueDate || todayStr,
      category,
      type: nature,
      notes: notes.trim() || undefined,
      isAmountPerInstallment,
    });
  }, [description, numericAmount, numParcelas, dueDate, todayStr, category, nature, notes, isAmountPerInstallment]);

  if (!isOpen) return null;

  const handleResetAndClose = () => {
    setNature('Pagar');
    setDueDate(getTodayStr());
    setDescription('');
    setAmountInput('');
    setInstallmentsCount('1');
    setIsAmountPerInstallment(false);
    setNotes('');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || numericAmount <= 0) return;

    if (numParcelas > 1) {
      const schedule = generateFuturePaymentInstallments({
        description: description.trim(),
        totalAmount: numericAmount,
        totalInstallments: numParcelas,
        firstDueDate: dueDate || todayStr,
        category,
        type: nature,
        notes: notes.trim() || undefined,
        isAmountPerInstallment,
      });

      if (onAddBatch) {
        onAddBatch(schedule);
      } else {
        schedule.forEach((pmt) => onAdd(pmt));
      }
    } else {
      const calculatedStatus = dueDate < todayStr ? 'Pendente' : 'Em Aberto';
      onAdd({
        dueDate,
        description: description.trim(),
        expectedAmount: numericAmount,
        category,
        type: nature,
        paymentType: nature,
        notes: notes.trim(),
        status: calculatedStatus,
        currentInstallment: 1,
        totalInstallments: 1,
      });
    }

    handleResetAndClose();
  };

  const totalCalculated = isAmountPerInstallment
    ? numericAmount * numParcelas
    : numericAmount;
  const perInstallmentVal = isAmountPerInstallment
    ? numericAmount
    : numParcelas > 0 ? numericAmount / numParcelas : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-8 animate-in fade-in zoom-in-95 duration-150">
        <div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-amber-500 dark:text-amber-400" />
            <span>{t('Incluir Lançamento / Conta à Pagar ou Receber')}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t('Cadastre lançamentos avulsos ou parcelados. Os vencimentos serão programados a cada 30 dias.')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Nature selector */}
          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
              {t('Tipo de Lançamento')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setNature('Pagar');
                  if (category === 'Outros') setCategory('Moradia');
                }}
                className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                  nature === 'Pagar'
                    ? 'bg-rose-50 border-rose-500 text-rose-700 dark:bg-rose-950/60 dark:border-rose-500 dark:text-rose-300 ring-2 ring-rose-500/20'
                    : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                <ArrowDownCircle className="w-4 h-4 text-rose-600" />
                <span>{t('Conta a Pagar (Saída -)')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNature('Receber');
                }}
                className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                  nature === 'Receber'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-500 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                    : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                <ArrowUpCircle className="w-4 h-4 text-emerald-600" />
                <span>{t('Conta a Receber (Entrada +)')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <CalendarDays className="w-3.5 h-3.5 text-indigo-500" />
                <span>{numParcelas > 1 ? t('Data do 1º Vencimento') : t('Data de Vencimento')}</span>
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
                required
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('Categoria')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {t(cat.name)} ({t(cat.type)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {nature === 'Receber' ? t('Descrição do Recebimento / Cliente') : t('Descrição da Conta / Boleto')}
            </label>
            <input
              type="text"
              placeholder={nature === 'Receber' ? t('Ex: Venda de Consultoria, Aluguel ou Contrato') : t('Ex: Boleto Faculdade, Curso, Fornecedor ou IPTU')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
              required
            />
          </div>

          {/* Installments & Amount Group */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('Número de Parcelas')}</span>
                  </span>
                  <span className="text-[11px] font-normal text-slate-500">
                    {numParcelas === 1 ? t('À vista / Única') : `${numParcelas}x ${t('parcelas')}`}
                  </span>
                </label>
                <input
                  type="number"
                  min="1"
                  max="72"
                  value={installmentsCount}
                  onChange={(e) => setInstallmentsCount(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-white dark:bg-slate-900 text-sm font-black text-slate-800 dark:text-slate-100"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>{isAmountPerInstallment ? t('Valor por Parcela (R$)') : t('Valor Total (R$)')}</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Ex: 350.00"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className={`w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-white dark:bg-slate-900 text-sm font-black ${
                    nature === 'Receber' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                  }`}
                  required
                />
              </div>
            </div>

            {/* Quick Installment Buttons */}
            <div>
              <div className="flex flex-wrap gap-1.5">
                {['1', '2', '3', '6', '10', '12', '24'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setInstallmentsCount(val)}
                    className={`px-2.5 py-1 text-xs rounded-lg font-bold border transition-all ${
                      installmentsCount === val
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {val === '1' ? '1x (Única)' : `${val}x`}
                  </button>
                ))}
              </div>
            </div>

            {/* Installments Mode Switcher & 30-Day Notice */}
            {numParcelas > 1 && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">{t('Modo de cálculo:')}</span>
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setIsAmountPerInstallment(false)}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                        !isAmountPerInstallment
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t('Dividir Total')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAmountPerInstallment(true)}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                        isAmountPerInstallment
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t('Valor por Parcela')}
                    </button>
                  </div>
                </div>

                {/* 30-day banner */}
                <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs border border-amber-200/60 dark:border-amber-800/60">
                  <CalendarClock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    {t('Vencimentos calculados a cada 30 dias corridos (+30 dias para cada parcela).')}
                  </span>
                </div>

                {/* Summary calculation pill */}
                {numericAmount > 0 && (
                  <div className="flex items-center justify-between text-xs font-bold px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-600 dark:text-slate-400">
                      Total: <strong className="text-slate-900 dark:text-slate-100">{formatMoney(totalCalculated)}</strong>
                    </span>
                    <span className="text-indigo-600 dark:text-indigo-400">
                      {numParcelas}x {t('de')} {formatMoney(perInstallmentVal)}
                    </span>
                  </div>
                )}

                {/* Live Preview of Installments */}
                {previewSchedule.length > 0 && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setShowSchedulePreview((v) => !v)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-between w-full"
                    >
                      <span>{t('Pré-visualização das')} {numParcelas} {t('datas de vencimento (+30 dias):')}</span>
                      <span className="text-amber-600 dark:text-amber-400">{showSchedulePreview ? t('Ocultar ▲') : t('Mostrar ▼')}</span>
                    </button>

                    {showSchedulePreview && (
                      <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 text-xs">
                        {previewSchedule.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-slate-700 dark:text-slate-300 font-mono text-[11px]"
                          >
                            <span className="font-sans font-semibold text-slate-800 dark:text-slate-200">
                              {t('Parcela')} {idx + 1}/{numParcelas}
                            </span>
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              Venc: {formatDateBR(item.dueDate)} {idx > 0 ? `(+${idx * 30}d)` : '(Inicial)'}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {formatMoney(item.expectedAmount)}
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

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Observações (Opcional)')}
            </label>
            <input
              type="text"
              placeholder={t('Ex: Código de barras, chave PIX ou contrato')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleResetAndClose}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              className={`px-4 py-2.5 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 ${
                nature === 'Receber'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-black'
              }`}
            >
              {numParcelas > 1 ? (
                <>
                  <Layers className="w-4 h-4" />
                  <span>{t('Gerar')} {numParcelas} {t('Parcelas a cada 30 dias')}</span>
                </>
              ) : (
                <span>{t('Salvar Conta')}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ISOLATED SUB-COMPONENT: Edit Future Payment Modal
interface EditFuturePaymentModalProps {
  payment: FuturePayment | null;
  categories?: CategoryItem[];
  onClose: () => void;
  onSave: (payment: FuturePayment) => void;
}

const EditFuturePaymentModal: React.FC<EditFuturePaymentModalProps> = ({ payment, categories = INITIAL_CATEGORIES, onClose, onSave }) => {
  const { t } = useLanguage();
  if (!payment) return null;

  const todayStr = getTodayStr();
  const [nature, setNature] = useState<PaymentNature>(payment.type || payment.paymentType || 'Pagar');
  const [dueDate, setDueDate] = useState(payment.dueDate);
  const [description, setDescription] = useState(payment.description);
  const [expectedAmount, setExpectedAmount] = useState(payment.expectedAmount.toString());
  const [category, setCategory] = useState<TransactionCategory>(payment.category);
  const [notes, setNotes] = useState(payment.notes || '');

  React.useEffect(() => {
    if (payment) {
      setNature(payment.type || payment.paymentType || 'Pagar');
      setDueDate(payment.dueDate);
      setDescription(payment.description);
      setExpectedAmount(payment.expectedAmount.toString());
      setCategory(payment.category);
      setNotes(payment.notes || '');
    }
  }, [payment]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;

    const calculatedStatus =
      payment.status === 'Pago' ? 'Pago' : dueDate < todayStr ? 'Pendente' : 'Em Aberto';

    onSave({
      ...payment,
      dueDate,
      description: description.trim(),
      expectedAmount: parseFloat(expectedAmount) || 0,
      category,
      type: nature,
      paymentType: nature,
      notes: notes.trim(),
      status: calculatedStatus,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Edit3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>{t('Alterar Conta à Pagar/Receber')}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t('Edite as informações da conta antes de liquidar.')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
              {t('Tipo de Lançamento')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNature('Pagar')}
                className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                  nature === 'Pagar'
                    ? 'bg-rose-50 border-rose-500 text-rose-700 dark:bg-rose-950/60 dark:border-rose-500 dark:text-rose-300 ring-2 ring-rose-500/20'
                    : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                <ArrowDownCircle className="w-4 h-4 text-rose-600" />
                <span>{t('Conta a Pagar (Saída -)')}</span>
              </button>
              <button
                type="button"
                onClick={() => setNature('Receber')}
                className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                  nature === 'Receber'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-500 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                    : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                <ArrowUpCircle className="w-4 h-4 text-emerald-600" />
                <span>{t('Conta a Receber (Entrada +)')}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Data de Vencimento / Previsão')}
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Descrição')}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('Valor Previsto (R$)')}
              </label>
              <input
                type="number"
                step="0.01"
                value={expectedAmount}
                onChange={(e) => setExpectedAmount(e.target.value)}
                className={`w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-black ${
                  nature === 'Receber' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                }`}
                required
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('Categoria')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {t(cat.name)} ({t(cat.type)})
                  </option>
                ))}
                {!categories.some((c) => c.name === category) && (
                  <option value={category}>{t(category)}</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Observações')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-900/30 transition-all"
            >
              {t('Salvar Alterações')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ISOLATED SUB-COMPONENT: Pay / Liquidate Modal
interface PayFuturePaymentModalProps {
  payment: FuturePayment | null;
  accounts: BankAccount[];
  bankTransactions?: BankTransaction[];
  onClose: () => void;
  onConfirmPay: (
    paymentId: FuturePayment['id'],
    details: { paymentDate: string; bankAccountId: BankAccount['id']; paidAmount: number }
  ) => void;
}

const PayFuturePaymentModal: React.FC<PayFuturePaymentModalProps> = ({
  payment,
  accounts,
  bankTransactions = [],
  onClose,
  onConfirmPay,
}) => {
  const { t, formatMoney } = useLanguage();
  if (!payment) return null;

  const todayStr = getTodayStr();
  const isReceipt = payment.type === 'Receber' || payment.paymentType === 'Receber';
  const [payDate, setPayDate] = useState(todayStr);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<BankAccount['id'] | ''>(
    accounts[0]?.id ?? ''
  );
  const [paidAmount, setPaidAmount] = useState(payment.expectedAmount.toString());

  const accountBalances = useMemo(() => {
    const map = new Map<string, number>();
    accounts.forEach((acc) => {
      map.set(acc.id, calculateAccountFinalBalance(acc, bankTransactions));
    });
    return map;
  }, [accounts, bankTransactions]);

  const selectedCurrentBalance = accountBalances.get(selectedBankAccountId) ?? 0;
  const numericPaidVal = parseFloat(paidAmount) || payment.expectedAmount;
  const projectedBalance = isReceipt
    ? selectedCurrentBalance + Math.abs(numericPaidVal)
    : selectedCurrentBalance - Math.abs(numericPaidVal);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBankAccountId) return;

    const finalPaidVal = parseFloat(paidAmount) || payment.expectedAmount;

    onConfirmPay(payment.id, {
      paymentDate: payDate,
      bankAccountId: selectedBankAccountId,
      paidAmount: finalPaidVal,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-1">
            <CheckCircle2 className="w-6 h-6" />
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
              {isReceipt ? t('Confirmar Recebimento (Entrada +)') : t('Liquidar Pagamento (Saída -)')}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isReceipt
              ? t('O valor recebido será creditado com sinal POSITIVO (+) no extrato bancário.')
              : t('O valor pago será debitado com sinal NEGATIVO (-) no extrato bancário.')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div
            className={`p-3 rounded-xl border ${
              isReceipt
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
            }`}
          >
            <span
              className={`text-[11px] font-bold block uppercase tracking-wider ${
                isReceipt ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'
              }`}
            >
              {isReceipt ? t('Recebimento a Confirmar:') : t('Conta a Liquidar:')}
            </span>
            <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm block mt-0.5">
              {payment.description}
            </span>
            <span className="text-xs text-slate-500">
              {t('Valor previsto:')} {formatMoney(payment.expectedAmount)}
            </span>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isReceipt ? t('Data do Recebimento Efetuado') : t('Data do Pagamento Efetuado')}
            </label>
            <input
              type="date"
              value={payDate}
              onChange={(e) => setPayDate(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isReceipt ? t('Conta Bancária de Destino (Crédito +)') : t('Banco Utilizado para Pagamento (Débito -)')}
            </label>
            <select
              value={selectedBankAccountId}
              onChange={(e) =>
                setSelectedBankAccountId(
                  accounts.find((account) => String(account.id) === e.target.value)?.id ?? ''
                )
              }
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100"
              required
            >
              {accounts.map((acc) => {
                const liveBalance = accountBalances.get(acc.id) ?? acc.initialBalance;
                return (
                  <option key={acc.id} value={acc.id}>
                    {acc.bankName} ({t('Ag:')} {acc.agency} / {t('C/C:')} {acc.accountNumber}) — {t('Saldo:')} {formatMoney(liveBalance)}
                  </option>
                );
              })}
            </select>
            {selectedBankAccountId && (
              <div className="mt-2 p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">{t('Saldo Atual na Conta')}</span>
                  <span className={`font-bold ${selectedCurrentBalance >= 0 ? 'text-slate-900 dark:text-slate-100' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatMoney(selectedCurrentBalance)}
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <div className="text-right">
                  <span className="text-slate-500 dark:text-slate-400 block">{t('Saldo Após Baixa')}</span>
                  <span className={`font-black ${projectedBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatMoney(projectedBalance)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isReceipt ? t('Valor Efetivamente Recebido (R$)') : t('Valor Efetivamente Pago (R$)')}
            </label>
            <input
              type="number"
              step="0.01"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className={`w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm font-black ${
                isReceipt ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              className={`px-4 py-2.5 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 ${
                isReceipt ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isReceipt
                  ? t('Confirmar Recebimento e Creditar (+) no Extrato')
                  : t('Confirmar Pagamento e Debitar (-) no Extrato')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const FuturePaymentsView: React.FC<FuturePaymentsViewProps> = ({
  futurePayments,
  accounts,
  bankTransactions = [],
  categories = INITIAL_CATEGORIES,
  onAddPayment,
  onEditPayment,
  onDeletePayment,
  onAddFuturePayment,
  onAddFuturePayments,
  onEditFuturePayment,
  onDeleteFuturePayment,
  onPayPayment,
  onClearFuturePayments,
}) => {
  const { t, formatMoney } = useLanguage();
  const activeCategories = categories && categories.length > 0 ? categories : INITIAL_CATEGORIES;
  const handleAdd = onAddPayment || onAddFuturePayment;
  const handleEdit = onEditPayment || onEditFuturePayment;
  const handleDelete = onDeletePayment || onDeleteFuturePayment;

  const handleAddBatch = (payments: Omit<FuturePayment, 'id'>[]) => {
    if (onAddFuturePayments) {
      onAddFuturePayments(payments);
    } else if (handleAdd) {
      payments.forEach((p) => handleAdd(p));
    }
  };

  const todayStr = getTodayStr();

  const getComputedStatus = (item: FuturePayment) => {
    if (item.status === 'Pago') return 'Pago';
    if (item.dueDate < todayStr) return 'Pendente';
    return 'Em Aberto';
  };

  const unpaidPayments = futurePayments.filter((p) => p.status !== 'Pago');
  const pendingPayments = unpaidPayments.filter((p) => p.dueDate < todayStr);
  const openPayments = unpaidPayments.filter((p) => p.dueDate >= todayStr);

  // Modal triggers
  const [showAddModal, setShowAddModal] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState<FuturePayment | null>(null);
  const [payingPayment, setPayingPayment] = useState<FuturePayment | null>(null);
  const [paymentToDelete, setPaymentToDelete] = useState<FuturePayment | null>(null);

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'Pendente' | 'Em Aberto' | 'Pago'>('unpaid');
  const [natureFilter, setNatureFilter] = useState<'all' | 'Pagar' | 'Receber'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Filtered payments
  const filteredPayments = futurePayments.filter((p) => {
    const computedStatus = getComputedStatus(p);
    const itemNature: PaymentNature = p.type || p.paymentType || 'Pagar';
    const matchesSearch =
      searchTerm.trim() === '' ||
      p.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.notes && p.notes.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCat = categoryFilter === 'all' || p.category === categoryFilter;
    const matchesNature = natureFilter === 'all' || itemNature === natureFilter;

    let matchesStatus = true;
    if (statusFilter === 'unpaid') {
      matchesStatus = p.status !== 'Pago';
    } else if (statusFilter === 'Pendente') {
      matchesStatus = computedStatus === 'Pendente';
    } else if (statusFilter === 'Em Aberto') {
      matchesStatus = computedStatus === 'Em Aberto';
    } else if (statusFilter === 'Pago') {
      matchesStatus = p.status === 'Pago';
    }

    return matchesSearch && matchesCat && matchesStatus && matchesNature;
  });

  const filteredPendingVal = filteredPayments
    .filter((p) => getComputedStatus(p) === 'Pendente')
    .reduce((acc, p) => acc + p.expectedAmount, 0);

  const filteredOpenVal = filteredPayments
    .filter((p) => getComputedStatus(p) === 'Em Aberto')
    .reduce((acc, p) => acc + p.expectedAmount, 0);

  const filteredPaidVal = filteredPayments
    .filter((p) => p.status === 'Pago')
    .reduce((acc, p) => acc + p.expectedAmount, 0);

  const filteredUnpaidVal = filteredPendingVal + filteredOpenVal;

  // Export handlers
  const handleExportPDF = () => {
    exportFuturePaymentsToPDF({
      payments: filteredPayments,
      filters: {
        status: statusFilter === 'unpaid' ? 'all' : (statusFilter as any),
        category: categoryFilter,
        searchTerm: searchTerm.trim() || undefined,
      },
      totalPending: filteredPendingVal,
      totalOpen: filteredOpenVal,
      totalPaid: filteredPaidVal,
      totalUnpaid: filteredUnpaidVal,
    });
  };

  const handleExportXLSX = () => {
    exportFuturePaymentsToExcel(
      {
        payments: filteredPayments,
        filters: {
          status: statusFilter === 'unpaid' ? 'all' : (statusFilter as any),
          category: categoryFilter,
          searchTerm: searchTerm.trim() || undefined,
        },
        totalPending: filteredPendingVal,
        totalOpen: filteredOpenVal,
        totalPaid: filteredPaidVal,
        totalUnpaid: filteredUnpaidVal,
      },
      'xlsx'
    );
  };

  const handleExportCSV = () => {
    exportFuturePaymentsToExcel(
      {
        payments: filteredPayments,
        filters: {
          status: statusFilter === 'unpaid' ? 'all' : (statusFilter as any),
          category: categoryFilter,
          searchTerm: searchTerm.trim() || undefined,
        },
        totalPending: filteredPendingVal,
        totalOpen: filteredOpenVal,
        totalPaid: filteredPaidVal,
        totalUnpaid: filteredUnpaidVal,
      },
      'csv'
    );
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CalendarClock className="w-7 h-7 text-amber-500 dark:text-amber-400" />
            <span>{t('Contas à Pagar/Receber')}</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('Projete compromissos futuros. Ao dar baixa, contas a pagar debitam (-R$) e contas a receber creditam (+R$) no extrato bancário.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportDropdown
            onExportPDF={handleExportPDF}
            onExportXLSX={handleExportXLSX}
            onExportCSV={handleExportCSV}
            label={t('Exportar Contas')}
            totalRecordsCount={filteredPayments.length}
          />

          {onClearFuturePayments && (
            <button
              onClick={() => setShowClearModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold rounded-xl text-xs border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
              title={t('Limpar Tabela')}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>{t('Limpar Tabela')}</span>
            </button>
          )}

          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold rounded-xl text-xs transition-all shadow-md shadow-amber-900/20"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Incluir Novo Pagamento / Recebimento')}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-rose-200 dark:border-rose-900/50 shadow-2xs">
          <span className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
            {t('Pendente (Vencidos)')}
          </span>
          <span className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 block">
            {formatMoney(filteredPendingVal)}
          </span>
          <span className="text-xs text-slate-400 mt-1 block">
            {filteredPayments.filter((p) => getComputedStatus(p) === 'Pendente').length} {t('conta(s)')}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-amber-200 dark:border-amber-900/50 shadow-2xs">
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
            {t('Em Aberto (A Vencer)')}
          </span>
          <span className="text-2xl font-black text-amber-500 mt-1 block">
            {formatMoney(filteredOpenVal)}
          </span>
          <span className="text-xs text-slate-400 mt-1 block">
            {filteredPayments.filter((p) => getComputedStatus(p) === 'Em Aberto').length} {t('conta(s)')}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
            {t('Total a Liquidar')}
          </span>
          <span className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-1 block">
            {formatMoney(filteredUnpaidVal)}
          </span>
          <span className="text-xs text-slate-400 mt-1 block">
            {filteredPayments.filter((p) => p.status !== 'Pago').length} {t('conta(s)')}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/50 shadow-2xs">
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
            {t('Pago (Liquidados)')}
          </span>
          <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 block">
            {formatMoney(filteredPaidVal)}
          </span>
          <span className="text-xs text-slate-400 mt-1 block">
            {filteredPayments.filter((p) => p.status === 'Pago').length} {t('conta(s)')}
          </span>
        </div>
      </div>

        {/* Table of Future Payments */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-amber-500" />
            <span>{t('Tabela de Lançamentos & Contas à Pagar/Receber')}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-200/60">
              {pendingPayments.length} {t('Pendentes')}
            </span>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200/60">
              {openPayments.length} {t('Em Aberto')}
            </span>
            <ExportDropdown
              onExportPDF={handleExportPDF}
              onExportXLSX={handleExportXLSX}
              onExportCSV={handleExportCSV}
              label={t('Exportar')}
              totalRecordsCount={filteredPayments.length}
            />
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={t('Buscar contas por descrição ou observação...')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 text-slate-800 dark:text-slate-200"
              />
            </div>

            {/* Nature / Type Filter (Pagar / Receber) */}
            <select
              value={natureFilter}
              onChange={(e) => setNatureFilter(e.target.value as any)}
              className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-bold"
            >
              <option value="all">{t('Todos os Tipos (Pagar & Receber)')}</option>
              <option value="Pagar">{t('🔴 Contas a Pagar (Saídas -)')}</option>
              <option value="Receber">{t('🟢 Contas a Receber (Entradas +)')}</option>
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-medium"
            >
              <option value="unpaid">{t('Contas a Liquidar (Pendentes + Em Aberto)')}</option>
              <option value="Pendente">{t('Apenas Pendentes (Vencidos)')}</option>
              <option value="Em Aberto">{t('Apenas Em Aberto (A Vencer)')}</option>
              <option value="Pago">{t('Apenas Já Liquidados (Histórico)')}</option>
              <option value="all">{t('Todas as Contas (Incluindo Liquidadas)')}</option>
            </select>

            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-medium"
            >
              <option value="all">{t('Todas as Categorias')}</option>
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {t(cat.name)}
                </option>
              ))}
            </select>

            {(searchTerm || statusFilter !== 'unpaid' || natureFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('unpaid');
                  setNatureFilter('all');
                  setCategoryFilter('all');
                }}
                className="px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl font-semibold transition-colors flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('Limpar')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-6">
          {filteredPayments.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-emerald-500 opacity-80" />
              <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">
                {t('Nenhum compromisso financeiro correspondente aos filtros!')}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {t('Tente ajustar a busca, tipo ou status selecionado acima, ou clique em "Incluir Novo Pagamento / Recebimento".')}
              </p>
            </div>
          ) : (
            <div className="max-h-[460px] overflow-y-auto relative border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 shadow-2xs">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-3">{t('Data Vencimento')}</th>
                    <th className="py-3 px-3 text-center">{t('Parcela')}</th>
                    <th className="py-3 px-3">{t('Tipo / Natureza')}</th>
                    <th className="py-3 px-3">{t('Descrição da Conta / Boleto')}</th>
                    <th className="py-3 px-3">{t('Status')}</th>
                    <th className="py-3 px-3">{t('Categoria')}</th>
                    <th className="py-3 px-3">{t('Observações')}</th>
                    <th className="py-3 px-3 text-right">{t('Valor Previsto')}</th>
                    <th className="py-3 px-3 text-center">{t('Ações')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPayments
                    .slice()
                    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                    .map((item) => {
                      const status = getComputedStatus(item);
                      const isReceipt = item.type === 'Receber' || item.paymentType === 'Receber';

                      return (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-3 font-bold whitespace-nowrap text-slate-800 dark:text-slate-200">
                            <div className="flex flex-col">
                              <span>{formatDateBR(item.dueDate)}</span>
                              {!isDebtLinkedPayment(item) && item.totalInstallments && item.totalInstallments > 1 && item.currentInstallment && item.currentInstallment > 1 && (
                                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono font-medium">
                                  +{(item.currentInstallment - 1) * 30} {t('dias')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {item.totalInstallments && item.totalInstallments > 1 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                <Layers className="w-3 h-3 text-indigo-500" />
                                <span>{item.currentInstallment || 1}/{item.totalInstallments}</span>
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-medium">{t('À vista')}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {isReceipt ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                                <ArrowUpCircle className="w-3 h-3 text-emerald-600" />
                                <span>{t('A Receber')}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                                <ArrowDownCircle className="w-3 h-3 text-rose-600" />
                                <span>{t('A Pagar')}</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-100">
                            <div className="flex flex-col gap-0.5">
                              <span>{item.description}</span>
                              {isDebtLinkedPayment(item) && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                                  {t('Origem: Dívidas & Empréstimos (baixa automática da parcela)')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {status === 'Pendente' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                                <AlertCircle className="w-3 h-3" />
                                <span>{t('Pendente')}</span>
                              </span>
                            ) : status === 'Em Aberto' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                                <CalendarClock className="w-3 h-3" />
                                <span>{t('Em Aberto')}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{isReceipt ? t('Recebido') : t('Pago')}</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 dark:bg-slate-800">
                              {t(item.category)}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-500 max-w-xs truncate">
                            {item.notes || '-'}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-black whitespace-nowrap ${
                              isReceipt
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {isReceipt
                              ? `+ ${formatMoney(item.expectedAmount)}`
                              : `- ${formatMoney(item.expectedAmount)}`}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Liquidar / Pagar / Receber Button */}
                              {item.status !== 'Pago' ? (
                                <button
                                  onClick={() => setPayingPayment(item)}
                                  className={`inline-flex items-center gap-1 px-3 py-1 text-white rounded-lg text-xs font-bold transition-all shadow-xs ${
                                    isReceipt
                                      ? 'bg-emerald-600 hover:bg-emerald-700'
                                      : 'bg-indigo-600 hover:bg-indigo-700'
                                  }`}
                                  title={
                                    isReceipt
                                      ? t('Marcar como Recebido e creditar (+) no banco')
                                      : t('Marcar como Pago e debitar (-) no banco')
                                  }
                                >
                                  <DollarSign className="w-3.5 h-3.5" />
                                  <span>{isReceipt ? t('Receber') : t('Pagar')}</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs text-emerald-600 font-semibold bg-emerald-50 dark:bg-emerald-950/50 rounded-lg">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{isReceipt ? t('Recebido') : t('Quitado')}</span>
                                </span>
                              )}

                              {/* Alterar / Edit Button */}
                              <button
                                onClick={() => setEditingPayment(item)}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title={t('Alterar registro')}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>

                              {/* Excluir / Delete Button */}
                              <button
                                onClick={() => setPaymentToDelete(item)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title={t('Excluir registro')}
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

      {/* ISOLATED MODALS */}
      <AddFuturePaymentModal
        isOpen={showAddModal}
        categories={activeCategories}
        onClose={() => setShowAddModal(false)}
        onAdd={(p) => {
          if (handleAdd) handleAdd(p);
        }}
        onAddBatch={handleAddBatch}
      />

      <EditFuturePaymentModal
        key={editingPayment?.id || 'edit-payment-modal'}
        payment={editingPayment}
        categories={activeCategories}
        onClose={() => setEditingPayment(null)}
        onSave={(p) => {
          if (handleEdit) handleEdit(p);
        }}
      />

      <PayFuturePaymentModal
        key={payingPayment?.id || 'pay-payment-modal'}
        payment={payingPayment}
        accounts={accounts}
        bankTransactions={bankTransactions}
        onClose={() => setPayingPayment(null)}
        onConfirmPay={(paymentId, details) => {
          onPayPayment(paymentId, details);
        }}
      />

      {/* Confirmation Modal - Delete Future Payment */}
      {paymentToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('Excluir Compromisso Agendado')}</h3>
                <p className="text-xs text-slate-500">{t('Confirmar exclusão de registro futuro')}</p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl space-y-1.5 border border-slate-200/60 dark:border-slate-700/50">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {paymentToDelete.description}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Vencimento:')} {formatDateBR(paymentToDelete.dueDate)} | {t('Categoria:')} {t(paymentToDelete.category)}
              </p>
              <p className="text-sm font-black text-slate-900 dark:text-white pt-1">
                {t('Valor Previsto:')} {formatMoney(paymentToDelete.expectedAmount)}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPaymentToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (handleDelete) {
                    handleDelete(paymentToDelete.id);
                  }
                  setPaymentToDelete(null);
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-900/30 transition-colors"
              >
                {t('Excluir Definitivamente')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Clear Entire Table */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-slate-900 dark:text-slate-100 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 dark:bg-rose-950/50 rounded-2xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black">{t('Limpar Tabela de Contas à Pagar/Receber')}</h3>
                <p className="text-xs text-rose-500 font-semibold">{t('Operação irreversível')}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('Deseja realmente limpar todos os registros desta tabela?')}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onClearFuturePayments) {
                    onClearFuturePayments();
                  }
                  setShowClearModal(false);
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
