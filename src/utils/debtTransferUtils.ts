import { Debt, FuturePayment } from '../types';
import { calculateDaysDifference, getTodayDateString } from '../services/reminderService';

export const DEBT_TRANSFER_ADVANCE_DAYS = 5;
export const DEBT_LINK_PREFIX = 'debt_link:';
export const DEBT_AUTO_ID_PREFIX = 'debt_auto_';
const DISMISSED_STORAGE_KEY = 'finflow_dismissed_debt_transfers';

export const buildDebtAutoPaymentId = (debtId: string, installmentNumber: number): string =>
  `${DEBT_AUTO_ID_PREFIX}${debtId}_p${installmentNumber}`;

export const buildDebtLinkGroupId = (debtId: string): string =>
  `${DEBT_LINK_PREFIX}${debtId}`;

export const extractLinkedDebtId = (payment: FuturePayment): string | null => {
  if (payment.installmentGroupId?.startsWith(DEBT_LINK_PREFIX)) {
    return payment.installmentGroupId.slice(DEBT_LINK_PREFIX.length);
  }
  if (payment.id.startsWith(DEBT_AUTO_ID_PREFIX)) {
    const rest = payment.id.slice(DEBT_AUTO_ID_PREFIX.length);
    const match = rest.match(/^(.+)_p\d+$/);
    if (match) return match[1];
  }
  return null;
};

export const isDebtLinkedPayment = (payment: FuturePayment): boolean =>
  extractLinkedDebtId(payment) !== null;

export const getDismissedDebtTransferIds = (): Set<string> => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return new Set();
  }
  try {
    const raw = localStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
};

export const dismissDebtTransferId = (paymentId: string): void => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const set = getDismissedDebtTransferIds();
    set.add(paymentId);
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-200)));
  } catch {}
};

export const undismissDebtTransferId = (paymentId: string): void => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const set = getDismissedDebtTransferIds();
    if (set.delete(paymentId)) {
      localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(Array.from(set)));
    }
  } catch {}
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const clampDateISO = (year: number, month1Based: number, day: number): string => {
  const lastDay = new Date(year, month1Based, 0).getDate();
  const safeDay = Math.min(Math.max(1, day), lastDay);
  return `${year}-${pad2(month1Based)}-${pad2(safeDay)}`;
};

const addMonthsClampedISO = (
  year: number,
  month1Based: number,
  day: number,
  monthsToAdd: number
): string => {
  const totalZeroMonths = year * 12 + (month1Based - 1) + monthsToAdd;
  const targetYear = Math.floor(totalZeroMonths / 12);
  const targetMonth = (totalZeroMonths % 12) + 1;
  return clampDateISO(targetYear, targetMonth, day);
};

export interface ResolvedDebtDueInfo {
  dueDate: string;
  daysUntilDue: number;
  nextInstallment: number;
}

/**
 * Resolves the next unpaid installment's due date (YYYY-MM-DD) for an active Debt.
 * Supports formats such as "Dia 10", "Dia 05", "15", "2026-12-10", and "10/12/2026".
 */
export const resolveNextDebtDueDate = (
  debt: Debt,
  existingPayments: FuturePayment[] = [],
  referenceDateStr?: string
): ResolvedDebtDueInfo | null => {
  if ((debt.status || 'Ativo') === 'Quitado') return null;

  const current = debt.currentInstallment || 0;
  const total = debt.totalInstallments || 0;
  const nextInstallment = current + 1;

  if (total <= 0 || nextInstallment > total || !(debt.installmentAmount > 0)) {
    return null;
  }

  const todayStr = referenceDateStr || getTodayDateString();
  const [ty, tm] = todayStr.split('-').map(Number);
  const rawDue = (debt.dueDate || '').trim();

  const isDateAlreadyPaidForDebt = (candidateDate: string): boolean => {
    const candidateMonth = candidateDate.slice(0, 7);
    return existingPayments.some((p) => {
      if (extractLinkedDebtId(p) !== debt.id) return false;
      if (p.status !== 'Pago') return false;
      return (
        p.currentInstallment === nextInstallment ||
        p.dueDate === candidateDate ||
        p.dueDate.slice(0, 7) === candidateMonth
      );
    });
  };

  // Case 1: Full ISO date YYYY-MM-DD or Brazilian DD/MM/YYYY
  const isoMatch = rawDue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const brMatch = rawDue.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (isoMatch || brMatch) {
    const baseYear = isoMatch ? parseInt(isoMatch[1], 10) : parseInt(brMatch![3], 10);
    const baseMonth = isoMatch ? parseInt(isoMatch[2], 10) : parseInt(brMatch![2], 10);
    const baseDay = isoMatch ? parseInt(isoMatch[3], 10) : parseInt(brMatch![1], 10);

    let targetDate = clampDateISO(baseYear, baseMonth, baseDay);

    // If startDate matches dueDate and installments were already paid, advance by `current` months
    if (debt.startDate && debt.startDate === targetDate && current > 0) {
      targetDate = addMonthsClampedISO(baseYear, baseMonth, baseDay, current);
    }

    // If that exact installment/date was already paid in FuturePayments, look at next month
    if (isDateAlreadyPaidForDebt(targetDate) && nextInstallment < total) {
      const [cy, cm] = targetDate.split('-').map(Number);
      targetDate = addMonthsClampedISO(cy, cm, baseDay, 1);
    }

    const daysUntilDue = calculateDaysDifference(targetDate, todayStr);
    return { dueDate: targetDate, daysUntilDue, nextInstallment };
  }

  // Case 2: Recurring day-of-month (e.g. "Dia 10", "Dia 05", "15")
  const dayMatch = rawDue.match(/(\d{1,2})/);
  const dayOfMonth = dayMatch ? Math.min(31, Math.max(1, parseInt(dayMatch[1], 10))) : 10;

  const thisMonthDue = clampDateISO(ty, tm, dayOfMonth);
  const nextMonthDue = addMonthsClampedISO(ty, tm, dayOfMonth, 1);

  let targetDate = thisMonthDue;
  const daysToThisMonth = calculateDaysDifference(thisMonthDue, todayStr);

  if (isDateAlreadyPaidForDebt(thisMonthDue)) {
    targetDate = nextMonthDue;
  } else if (daysToThisMonth < -DEBT_TRANSFER_ADVANCE_DAYS) {
    // This month's due day passed more than 5 days ago -> target next month's due date
    targetDate = nextMonthDue;
  }

  const daysUntilDue = calculateDaysDifference(targetDate, todayStr);
  return { dueDate: targetDate, daysUntilDue, nextInstallment };
};

export const buildFuturePaymentFromDebt = (
  debt: Debt,
  resolved: ResolvedDebtDueInfo,
  referenceDateStr?: string
): FuturePayment => {
  const todayStr = referenceDateStr || getTodayDateString();
  const status = resolved.dueDate < todayStr ? 'Pendente' : 'Em Aberto';
  const categoryLabel = debt.category || 'Empréstimos / Dívidas';

  return {
    id: buildDebtAutoPaymentId(debt.id, resolved.nextInstallment),
    dueDate: resolved.dueDate,
    description: `Parcela ${resolved.nextInstallment}/${debt.totalInstallments} - ${debt.creditor}`,
    expectedAmount: Number(debt.installmentAmount),
    category: categoryLabel,
    type: 'Pagar',
    paymentType: 'Pagar',
    status,
    currentInstallment: resolved.nextInstallment,
    totalInstallments: debt.totalInstallments,
    installmentGroupId: buildDebtLinkGroupId(debt.id),
    notes: `[Dívida/Empréstimo] ${categoryLabel}${debt.notes ? ` • ${debt.notes}` : ''}`,
  };
};

export const hasTransferredPaymentForDebt = (
  debt: Debt,
  futurePayments: FuturePayment[],
  resolved: ResolvedDebtDueInfo
): FuturePayment | undefined => {
  const deterministicId = buildDebtAutoPaymentId(debt.id, resolved.nextInstallment);
  return futurePayments.find((p) => {
    if (p.id === deterministicId) return true;
    if (extractLinkedDebtId(p) !== debt.id) return false;
    return p.currentInstallment === resolved.nextInstallment || p.dueDate === resolved.dueDate;
  });
};

/**
 * Finds all active debts whose next installment is due within `advanceDays` (default: 5 days)
 * and have not yet been transferred to FuturePayments (nor manually dismissed).
 */
export const findDebtsDueForAutoTransfer = (
  debts: Debt[],
  futurePayments: FuturePayment[],
  advanceDays: number = DEBT_TRANSFER_ADVANCE_DAYS,
  referenceDateStr?: string
): FuturePayment[] => {
  const todayStr = referenceDateStr || getTodayDateString();
  const dismissedIds = getDismissedDebtTransferIds();
  const toTransfer: FuturePayment[] = [];

  for (const debt of debts) {
    const resolved = resolveNextDebtDueDate(debt, futurePayments, todayStr);
    if (!resolved) continue;

    // Transfer starting 5 days before due date (and up to 5 days overdue if missed)
    if (resolved.daysUntilDue > advanceDays) continue;

    const existing = hasTransferredPaymentForDebt(debt, futurePayments, resolved);
    if (existing) continue;

    const candidateId = buildDebtAutoPaymentId(debt.id, resolved.nextInstallment);
    if (dismissedIds.has(candidateId)) continue;

    toTransfer.push(buildFuturePaymentFromDebt(debt, resolved, todayStr));
  }

  return toTransfer;
};
