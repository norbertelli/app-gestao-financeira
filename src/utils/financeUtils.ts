import {
  BankAccount,
  BankTransaction,
  CreditCard,
  CardTransaction,
  Investment,
  InvestmentTransaction,
  ParsedStatementItem,
  EntityId,
  TransactionCategory,
  TransactionType,
  FuturePayment,
  PaymentNature,
  PaymentStatus,
} from '../types';

/**
 * Helper to get currently active language
 */
function getActiveLanguage(): 'pt' | 'en' | 'es' {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const lang = window.localStorage.getItem('finflow_user_language');
      if (lang === 'en' || lang === 'es' || lang === 'pt') return lang;
    }
  } catch {
    // Ignore storage SecurityError in restricted iframes
  }
  try {
    if (typeof document !== 'undefined') {
      const docLang = document.documentElement.lang;
      if (docLang === 'en' || docLang === 'es' || docLang === 'pt') return docLang;
    }
  } catch {
    // ignore
  }
  return 'pt';
}

/**
 * Format a number to currency string according to active language (BRL for pt, USD for en, EUR for es)
 */
export function formatCurrency(value: number): string {
  if (isNaN(value)) value = 0;
  const lang = getActiveLanguage();
  if (lang === 'en') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
  if (lang === 'es') {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Format YYYY-MM-DD according to active language (MM/DD/YYYY for en, DD/MM/YYYY for pt/es)
 */
export function formatDateBR(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const lang = getActiveLanguage();
    if (lang === 'en') {
      return `${parts[1]}/${parts[2]}/${parts[0]}`;
    }
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

/**
 * Format YYYY-MM to Month/Year according to active language
 */
export function formatMonthBR(yearMonthStr: string): string {
  if (!yearMonthStr) return '';
  const [year, month] = yearMonthStr.split('-');
  const lang = getActiveLanguage();
  const monthNamesMap: Record<string, string[]> = {
    pt: [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ],
    en: [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ],
    es: [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ],
  };
  const list = monthNamesMap[lang] || monthNamesMap.pt;
  const mIndex = parseInt(month, 10) - 1;
  if (mIndex >= 0 && mIndex < 12) {
    return `${list[mIndex]}/${year}`;
  }
  return yearMonthStr;
}

/**
 * Get current month tag YYYY-MM
 */
export function getCurrentYearMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Calculate Bank Account Final Balance: Initial Balance + Sum of transactions
 */
export function calculateAccountFinalBalance(
  account: BankAccount,
  transactions: BankTransaction[]
): number {
  const accountTxs = transactions.filter((t) => t.accountId === account.id);
  const txSum = accountTxs.reduce((sum, t) => {
    const desc = (t.description || '').toLowerCase();
    const isSaldo = desc.includes('saldo do dia') || desc.includes('sdo do dia') || desc === 'saldo dia' || desc.includes('saldo final do dia');
    if (isSaldo) return sum; // Saldo do Dia is always treated as zero in general summation!
    return sum + t.amount;
  }, 0);
  return account.initialBalance + txSum;
}

/**
 * Get account Overdraft Limit (Cheque Especial / LIS)
 */
export function calculateAccountOverdraft(account: BankAccount): number {
  return account.overdraftLimit && account.overdraftLimit > 0 ? account.overdraftLimit : 0;
}

/**
 * Calculate Total Available Balance: (Final Balance + Overdraft Limit)
 */
export function calculateAccountTotalAvailable(
  account: BankAccount,
  transactions: BankTransaction[]
): number {
  const finalBalance = calculateAccountFinalBalance(account, transactions);
  const overdraft = calculateAccountOverdraft(account);
  return finalBalance + overdraft;
}

/**
 * Calculate Credit Card Invoice total for a specific month YYYY-MM
 */
export function calculateCardCurrentInvoice(
  cardId: EntityId,
  cardTransactions: CardTransaction[],
  targetMonth: string
): number {
  const monthTxs = cardTransactions.filter(
    (t) => t.cardId === cardId && t.invoiceMonth === targetMonth
  );
  return monthTxs.reduce((sum, t) => sum + Math.abs(t.amount), 0);
}

/**
 * Calculate total outstanding card balance across current and future months
 */
export function calculateCardTotalOutstanding(
  cardId: EntityId,
  cardTransactions: CardTransaction[]
): number {
  const cardTxs = cardTransactions.filter((t) => t.cardId === cardId);
  return cardTxs.reduce((sum, t) => sum + Math.abs(t.amount), 0);
}

/**
 * Calculate Available Credit Card Limit (Limite Disponível Livre)
 */
export function calculateCardAvailableLimit(
  card: CreditCard,
  cardTransactions: CardTransaction[]
): number {
  const used = calculateCardTotalOutstanding(card.id, cardTransactions);
  return Math.max(0, card.totalLimit - used);
}

/**
 * Calculate Percentage of Credit Limit Used (0% to 100+%)
 */
export function calculateCardUsedLimitPercent(
  card: CreditCard,
  cardTransactions: CardTransaction[]
): number {
  if (!card.totalLimit || card.totalLimit <= 0) return 0;
  const used = calculateCardTotalOutstanding(card.id, cardTransactions);
  return Math.min(100, Math.max(0, (used / card.totalLimit) * 100));
}

/**
 * Calculate Investment Current Balance: Initial Balance + Sum of Movements
 */
export function calculateInvestmentCurrentBalance(
  investment: Investment,
  transactions: InvestmentTransaction[]
): number {
  const invTxs = transactions.filter((t) => t.investmentId === investment.id);
  const movementSum = invTxs.reduce((sum, t) => sum + t.amount, 0);
  return investment.initialBalance + movementSum;
}

/**
 * Calculate Total Net Worth across all accounts + investments minus open card debts
 */
export function calculateTotalNetWorth(
  accounts: BankAccount[],
  bankTxs: BankTransaction[],
  cards: CreditCard[],
  cardTxs: CardTransaction[],
  investments: Investment[],
  invTxs: InvestmentTransaction[]
): {
  totalAccountsBalance: number;
  totalCardsOutstanding: number;
  totalInvestmentsBalance: number;
  netWorth: number;
} {
  const totalAccountsBalance = accounts.reduce(
    (sum, acc) => sum + calculateAccountFinalBalance(acc, bankTxs),
    0
  );

  const totalCardsOutstanding = cards.reduce(
    (sum, card) => sum + calculateCardTotalOutstanding(card.id, cardTxs),
    0
  );

  const totalInvestmentsBalance = investments.reduce(
    (sum, inv) => sum + calculateInvestmentCurrentBalance(inv, invTxs),
    0
  );

  const netWorth = totalAccountsBalance + totalInvestmentsBalance - totalCardsOutstanding;

  return {
    totalAccountsBalance,
    totalCardsOutstanding,
    totalInvestmentsBalance,
    netWorth,
  };
}

export interface MonthlyFinancialSummary {
  month: string; // YYYY-MM
  bankIncomes: number;
  bankExpenses: number;
  cardExpenses: number;
  investmentYields: number;
  investmentNetMovement: number;
  totalIncome: number; // bankIncomes + investmentYields
  totalExpenses: number; // bankExpenses + cardExpenses
  monthlyCashFlow: number; // totalIncome - totalExpenses
  monthlyNetWorth: number; // (bankIncomes - bankExpenses) + investmentNetMovement - cardExpenses
  incomeCount: number;
  expenseCount: number;
  savingsRate: number; // percentage (0-100, can be negative)
}

/**
 * Calculate Income, Expenses, and Monthly Net Worth variation for a specific month (YYYY-MM).
 * Note: monthlyNetWorth = (bankIncomes - bankExpenses) + investmentNetMovement - cardExpenses,
 * which matches the exact monthly contribution to Total Net Worth.
 */
export function calculateMonthlyFinancialSummary(
  targetMonth: string,
  bankTxs: BankTransaction[],
  cardTxs: CardTransaction[],
  invTxs: InvestmentTransaction[]
): MonthlyFinancialSummary {
  let bankIncomes = 0;
  let bankExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const tx of bankTxs) {
    if (!tx.date || !tx.date.startsWith(targetMonth)) continue;
    if (isArtifactTransaction(tx.description)) continue;
    if (tx.amount > 0) {
      bankIncomes += tx.amount;
      incomeCount++;
    } else if (tx.amount < 0) {
      bankExpenses += Math.abs(tx.amount);
      expenseCount++;
    }
  }

  let cardExpenses = 0;
  for (const ctx of cardTxs) {
    if (ctx.invoiceMonth !== targetMonth) continue;
    if (isArtifactTransaction(ctx.description)) continue;
    const val = Math.abs(ctx.amount || 0);
    if (val > 0) {
      cardExpenses += val;
      expenseCount++;
    }
  }

  let investmentYields = 0;
  let investmentNetMovement = 0;
  for (const itx of invTxs) {
    if (!itx.date || !itx.date.startsWith(targetMonth)) continue;
    investmentNetMovement += itx.amount || 0;
    if (itx.type === 'Rendimento' && itx.amount > 0) {
      investmentYields += itx.amount;
      incomeCount++;
    }
  }

  const totalIncome = bankIncomes + investmentYields;
  const totalExpenses = bankExpenses + cardExpenses;
  const monthlyCashFlow = totalIncome - totalExpenses;
  const monthlyNetWorth = (bankIncomes - bankExpenses) + investmentNetMovement - cardExpenses;
  const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome) * 100 : 0;

  return {
    month: targetMonth,
    bankIncomes,
    bankExpenses,
    cardExpenses,
    investmentYields,
    investmentNetMovement,
    totalIncome,
    totalExpenses,
    monthlyCashFlow,
    monthlyNetWorth,
    incomeCount,
    expenseCount,
    savingsRate,
  };
}

/**
 * Collect all unique months (YYYY-MM) and years (YYYY) present across transactions,
 * always including the current month/year.
 */
export function getAvailableMonthsAndYears(
  bankTxs: BankTransaction[],
  cardTxs: CardTransaction[],
  invTxs: InvestmentTransaction[]
): {
  months: string[];
  years: number[];
  defaultMonth: string;
  defaultYear: number;
} {
  const currentMonth = getCurrentYearMonth();
  const currentYear = Number(currentMonth.substring(0, 4));
  const dataMonths = new Set<string>();
  const allMonths = new Set<string>([currentMonth]);
  const allYears = new Set<number>([currentYear]);

  const registerMonth = (ym?: string) => {
    if (!ym || ym.length < 7) return;
    const normalized = ym.substring(0, 7);
    if (!/^\d{4}-\d{2}$/.test(normalized)) return;
    dataMonths.add(normalized);
    allMonths.add(normalized);
    const y = Number(normalized.substring(0, 4));
    if (!isNaN(y) && y > 1990 && y < 2100) allYears.add(y);
  };

  bankTxs.forEach((tx) => {
    if (!isArtifactTransaction(tx.description)) registerMonth(tx.date);
  });
  cardTxs.forEach((tx) => {
    if (!isArtifactTransaction(tx.description)) registerMonth(tx.invoiceMonth);
  });
  invTxs.forEach((tx) => registerMonth(tx.date));

  const months = Array.from(allMonths).sort().reverse();
  const years = Array.from(allYears).sort((a, b) => b - a);

  const sortedDataMonths = Array.from(dataMonths).sort().reverse();
  const defaultMonth = dataMonths.has(currentMonth)
    ? currentMonth
    : sortedDataMonths[0] || currentMonth;
  const defaultYear = Number(defaultMonth.substring(0, 4)) || currentYear;

  return { months, years, defaultMonth, defaultYear };
}

export interface MonthlyChartPoint {
  monthKey: string; // YYYY-MM
  monthLabel: string; // Jan, Fev, ...
  receitas: number;
  despesas: number;
  despesasBanco: number;
  despesasCartao: number;
  saldoMensal: number;
  patrimonioMes: number;
}

/**
 * Build 12-month Income vs Expense chart series for a specific calendar year.
 */
export function buildMonthlyIncomeExpenseSeries(
  year: number,
  bankTxs: BankTransaction[],
  cardTxs: CardTransaction[],
  invTxs: InvestmentTransaction[],
  language: 'pt' | 'en' | 'es' = 'pt'
): {
  data: MonthlyChartPoint[];
  yearTotalIncome: number;
  yearTotalExpenses: number;
  yearNetResult: number;
} {
  const shortMonthsByLang: Record<'pt' | 'en' | 'es', string[]> = {
    pt: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  };
  const labels = shortMonthsByLang[language] || shortMonthsByLang.pt;

  const data: MonthlyChartPoint[] = [];
  let yearTotalIncome = 0;
  let yearTotalExpenses = 0;
  let yearNetResult = 0;

  for (let m = 1; m <= 12; m++) {
    const monthKey = `${year}-${String(m).padStart(2, '0')}`;
    const summary = calculateMonthlyFinancialSummary(monthKey, bankTxs, cardTxs, invTxs);
    yearTotalIncome += summary.totalIncome;
    yearTotalExpenses += summary.totalExpenses;
    yearNetResult += summary.monthlyNetWorth;

    data.push({
      monthKey,
      monthLabel: labels[m - 1],
      receitas: Number(summary.totalIncome.toFixed(2)),
      despesas: Number(summary.totalExpenses.toFixed(2)),
      despesasBanco: Number(summary.bankExpenses.toFixed(2)),
      despesasCartao: Number(summary.cardExpenses.toFixed(2)),
      saldoMensal: Number(summary.monthlyCashFlow.toFixed(2)),
      patrimonioMes: Number(summary.monthlyNetWorth.toFixed(2)),
    });
  }

  return {
    data,
    yearTotalIncome,
    yearTotalExpenses,
    yearNetResult,
  };
}

export interface AnnualChartPoint {
  year: string;
  receitas: number;
  despesas: number;
  despesasBanco: number;
  despesasCartao: number;
  saldoAnual: number;
  patrimonioAnual: number;
  savingsRate: number;
}

/**
 * Build multi-year Annual Income vs Expense chart series across all years present in transactions.
 */
export function buildAnnualIncomeExpenseSeries(
  bankTxs: BankTransaction[],
  cardTxs: CardTransaction[],
  invTxs: InvestmentTransaction[]
): AnnualChartPoint[] {
  const { years } = getAvailableMonthsAndYears(bankTxs, cardTxs, invTxs);
  const ascendingYears = [...years].sort((a, b) => a - b);

  return ascendingYears.map((y) => {
    const yearPrefix = `${y}-`;
    let bankIncomes = 0;
    let bankExpenses = 0;
    let cardExpenses = 0;
    let investmentYields = 0;
    let investmentNetMovement = 0;

    for (const tx of bankTxs) {
      if (!tx.date || !tx.date.startsWith(yearPrefix)) continue;
      if (isArtifactTransaction(tx.description)) continue;
      if (tx.amount > 0) bankIncomes += tx.amount;
      else if (tx.amount < 0) bankExpenses += Math.abs(tx.amount);
    }

    for (const ctx of cardTxs) {
      if (!ctx.invoiceMonth || !ctx.invoiceMonth.startsWith(yearPrefix)) continue;
      if (isArtifactTransaction(ctx.description)) continue;
      cardExpenses += Math.abs(ctx.amount || 0);
    }

    for (const itx of invTxs) {
      if (!itx.date || !itx.date.startsWith(yearPrefix)) continue;
      investmentNetMovement += itx.amount || 0;
      if (itx.type === 'Rendimento' && itx.amount > 0) {
        investmentYields += itx.amount;
      }
    }

    const receitas = Number((bankIncomes + investmentYields).toFixed(2));
    const despesas = Number((bankExpenses + cardExpenses).toFixed(2));
    const saldoAnual = Number((receitas - despesas).toFixed(2));
    const patrimonioAnual = Number(((bankIncomes - bankExpenses) + investmentNetMovement - cardExpenses).toFixed(2));
    const savingsRate = receitas > 0 ? ((receitas - despesas) / receitas) * 100 : 0;

    return {
      year: String(y),
      receitas,
      despesas,
      despesasBanco: Number(bankExpenses.toFixed(2)),
      despesasCartao: Number(cardExpenses.toFixed(2)),
      saldoAnual,
      patrimonioAnual,
      savingsRate,
    };
  });
}

/**
 * Detects spurious statement lines or non-transaction headers/artifacts like:
 * - "Saldo do Dia", "SDO DO DIA", "Saldo Anterior", "Saldo Atual", etc.
 * - "Conta / Débito", "Débito em Conta", "Total Débitos", etc.
 * - "Movimentações de", "Movimentações", "Movimentação", etc.
 * - "Compra / Débito", "Recebimento / Crédito", etc.
 */
export function isArtifactTransaction(description?: string): boolean {
  if (!description) return true;
  const d = description.toLowerCase().trim();
  if (d.length < 2) return true;

  // Saldo
  if (
    d.includes('saldo do dia') ||
    d.includes('sdo do dia') ||
    d === 'saldo dia' ||
    d.includes('saldo final do dia') ||
    d.includes('sdo dia') ||
    d.includes('saldo em') ||
    d.includes('saldo anterior') ||
    d.includes('saldo atual') ||
    d.includes('saldo da conta') ||
    d.includes('saldo bloqueado') ||
    d.includes('saldo de investimentos')
  ) {
    return true;
  }

  // Conta Débito / Total Débitos / Limites / Totais
  if (
    d.includes('conta / debito') ||
    d.includes('conta / débito') ||
    d.includes('conta/debito') ||
    d.includes('conta/débito') ||
    d.includes('conta debito') ||
    d.includes('conta débito') ||
    d.includes('debito em conta') ||
    d.includes('débito em conta') ||
    d.includes('total débitos') ||
    d.includes('total debitos') ||
    d.includes('total créditos') ||
    d.includes('total creditos')
  ) {
    return true;
  }

  // Movimentações de / Cabeçalhos de extrato
  if (
    d.includes('movimentações') ||
    d.includes('movimentacoes') ||
    d.includes('movimentação') ||
    d.includes('movimentacao') ||
    d.includes('extrato de conta') ||
    d.includes('extrato consolidado')
  ) {
    return true;
  }

  // Compra / Débito (resíduo gerado quando o banco não tinha descrição)
  if (
    d.includes('compra / debito') ||
    d.includes('compra / débito') ||
    d.includes('compra/debito') ||
    d.includes('compra/débito') ||
    d.includes('compra debito') ||
    d.includes('compra débito') ||
    d.includes('recebimento / credito') ||
    d.includes('recebimento / crédito') ||
    d.includes('recebimento/credito') ||
    d.includes('recebimento/crédito')
  ) {
    return true;
  }

  return false;
}

/**
 * Smart Regex-based local parser for copypasted Brazilian bank & credit card statements.
 * Works offline or as fallback for Gemini AI!
 */
export function smartParseTextLocally(
  rawText: string,
  targetType: 'bank' | 'card' | 'investment'
): ParsedStatementItem[] {
  if (!rawText || !rawText.trim()) return [];

  // Pre-normalize text by putting newlines before dates (DD/MM/YYYY or DD/MM) so that unformatted/continuous strings split properly
  const normalizedText = rawText
    .replace(/(?:^|\s)(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)/g, '\n$1')
    .replace(/\r/g, '');

  const lines = normalizedText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  const items: ParsedStatementItem[] = [];

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthStr = getCurrentYearMonth();

  // Common line match patterns (use only / and - to avoid matching 1.500,00 currency dots)
  const dateRegex = /(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/;
  const amountRegex = /(?:R\$\s*)?([-+]?\s*\d{1,3}(?:\.\d{3})*,\d{2}|\b[-+]?\d+[\.,]\d{2}\b)/i;
  const parcelRegex = /(?:parc|parcela|x)\s*(\d{1,2})\s*[\/\-de]\s*(\d{1,2})/i;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];

    // Filter out summary/header/footer lines that are not individual transactions
    const lower = line.toLowerCase();
    if (
      lower.includes('saldo anterior') ||
      lower.includes('saldo atual') ||
      lower.includes('saldo da conta') ||
      lower.includes('saldo bloqueado') ||
      lower.includes('saldo do dia') ||
      lower.includes('sdo do dia') ||
      lower.includes('saldo dia') ||
      lower.includes('saldo final do dia') ||
      lower.includes('sdo dia') ||
      lower.includes('saldo em') ||
      lower.includes('conta / debito') ||
      lower.includes('conta / débito') ||
      lower.includes('conta/debito') ||
      lower.includes('conta/débito') ||
      lower.includes('conta debito') ||
      lower.includes('conta débito') ||
      lower.includes('compra / debito') ||
      lower.includes('compra / débito') ||
      lower.includes('compra/debito') ||
      lower.includes('compra/débito') ||
      lower.includes('movimentações') ||
      lower.includes('movimentacoes') ||
      lower.includes('movimentação') ||
      lower.includes('movimentacao') ||
      lower.includes('debito em conta') ||
      lower.includes('débito em conta') ||
      lower.includes('total débitos') ||
      lower.includes('total debitos') ||
      lower.includes('total créditos') ||
      lower.includes('total creditos') ||
      lower.includes('limite cheque') ||
      lower.includes('limite disponível') ||
      lower.includes('limite disponivel') ||
      lower.includes('taxa de juros') ||
      lower.includes('vencimento do cheque') ||
      lower.includes('custo efetivo') ||
      lower.includes('ouvidoria') ||
      lower.includes('sac 0800') ||
      lower.includes('período de') ||
      lower.includes('periodo de') ||
      lower.includes('lançamentos a conferir') ||
      lower.includes('saldo de investimentos')
    ) {
      continue;
    }

    // Check if line contains a date and amount
    const dateMatch = line.match(dateRegex);
    const amountMatch = line.match(amountRegex);

    if (dateMatch && amountMatch) {
      // Complete transaction line
      const day = dateMatch[1].padStart(2, '0');
      const month = dateMatch[2].padStart(2, '0');
      let year = dateMatch[3] ? dateMatch[3] : String(currentYear);
      if (year.length === 2) year = '20' + year;

      const dateFormatted = `${year}-${month}-${day}`;

      // Clean amount
      let rawVal = amountMatch[1].replace(/\s+/g, '').replace('R$', '');
      let isNegative =
        rawVal.includes('-') ||
        line.includes(' -') ||
        line.endsWith('-') ||
        /\b\d+[.,]\d{2}\s*D\b/i.test(line) ||
        line.trim().endsWith(' D') ||
        line.trim().endsWith('D');
      let isPositive =
        rawVal.includes('+') ||
        line.includes(' +') ||
        line.endsWith('+') ||
        /\b\d+[.,]\d{2}\s*C\b/i.test(line) ||
        line.trim().endsWith(' C') ||
        line.trim().endsWith('C');
      
      // Parse float number from BR format 1.234,56
      let numStr = rawVal.replace(/[-+]/g, '').replace(/\./g, '').replace(',', '.');
      let numVal = parseFloat(numStr) || 0;
      if (isNaN(numVal) || numVal === 0) continue;

      // Determine income or expense
      const upperLine = line.toUpperCase();
      const isExplicitPayment =
        upperLine.includes('PAGAMENTO') ||
        upperLine.includes('PAGTO') ||
        upperLine.includes('PGTO') ||
        upperLine.includes('PAG.') ||
        upperLine.includes('FATURA') ||
        upperLine.includes('COMPRA') ||
        upperLine.includes('DEBITO') ||
        upperLine.includes('DÉBITO') ||
        upperLine.includes('TARIFA') ||
        upperLine.includes('JUROS') ||
        upperLine.includes('CESTA') ||
        upperLine.includes('PIX_DEB') ||
        upperLine.includes('SAQUE');

      const isExplicitCredit =
        !isExplicitPayment &&
        (
          isPositive ||
          upperLine.includes('RECEBIMENTO') ||
          upperLine.includes('PIX_CRED') ||
          upperLine.includes('SALARIO') ||
          upperLine.includes('SALÁRIO') ||
          upperLine.includes('PRO-LABORE') ||
          upperLine.includes('PROLABORE') ||
          upperLine.includes('REMUNERACAO') ||
          upperLine.includes('DEPOSITO') ||
          upperLine.includes('DEPÓSITO') ||
          upperLine.includes('RESGATE') ||
          upperLine.includes('RENDIMENTO') ||
          (
            upperLine.includes('CREDITO') &&
            !upperLine.includes('CARTAO') &&
            !upperLine.includes('CARTÃO') &&
            !upperLine.includes('FATURA') &&
            !upperLine.includes('CREDITO PESSOAL') &&
            !upperLine.includes('CREDITO IMOBILIARIO') &&
            !upperLine.includes('CREDITO CONSIGNADO')
          )
        );

      let isExpense = true;
      if (isNegative || isExplicitPayment) {
        isExpense = true;
      } else if (isExplicitCredit) {
        isExpense = false;
      } else if (targetType === 'card') {
        isExpense = true;
      }

      // Determine final amount (+ for income, - for expense in bank)
      let finalAmount = isExpense ? -Math.abs(numVal) : Math.abs(numVal);
      if (targetType === 'card') {
        finalAmount = Math.abs(numVal); // Card expenses stored positive
      }

      // Clean description: remove dates, all amounts, doc codes, CPFs/CNPJs
      let desc = line
        .replace(dateMatch[0], '')
        .replace(/(?:R\$\s*)?[-+]?\d{1,3}(?:\.\d{3})*,\d{2}/gi, '')
        .replace(/\b(PIX_DEB|PIX_CRED|CX\d+|VE\d+|ENC\d+|SAESASC-C)\b/gi, '')
        .replace(/\b\d{8,14}\b/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!desc || desc.length < 2 || isArtifactTransaction(desc)) continue;

      // Check parcelment
      let currentInstallment = 1;
      let totalInstallments = 1;
      const parcelMatch = line.match(parcelRegex);
      if (parcelMatch) {
        currentInstallment = parseInt(parcelMatch[1], 10) || 1;
        totalInstallments = parseInt(parcelMatch[2], 10) || 1;
      }

      // Categorize automatically
      const category = autoCategorize(desc);
      const type = autoDetectType(desc);

      items.push({
        id: `parsed_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 5)}`,
        date: dateFormatted,
        description: desc,
        amount: finalAmount,
        isExpense,
        category,
        type,
        currentInstallment,
        totalInstallments,
        invoiceMonth: `${year}-${month}`,
      });
    }
  }

  // Fallback if line-by-line regex didn't catch, try splitting by spaces/tokens
  if (items.length === 0 && lines.length > 0) {
    const textBlob = lines.join(' ');
    const allAmounts = [...textBlob.matchAll(/(?:R\$\s*)?([-+]?\d{1,3}(?:\.\d{3})*,\d{2})/gi)];
    
    allAmounts.forEach((m, i) => {
      let rawVal = m[1].replace(/\./g, '').replace(',', '.');
      let val = Math.abs(parseFloat(rawVal) || 50.0);
      items.push({
        id: `parsed_fallback_${Date.now()}_${i}`,
        date: `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}-05`,
        description: `Lançamento ${i + 1} (${m[0]})`,
        amount: targetType === 'card' ? val : -val,
        isExpense: true,
        category: 'Outros',
        type: 'Outros',
        currentInstallment: 1,
        totalInstallments: 1,
        invoiceMonth: currentMonthStr,
      });
    });
  }

  return items;
}

/**
 * Auto categorize transaction based on Brazilian keywords
 */
export function autoCategorize(description: string): TransactionCategory {
  const d = description.toLowerCase();

  if (d.includes('mercado') || d.includes('supermercado') || d.includes('ifood') || d.includes('padaria') || d.includes('restaurante') || d.includes('refeicao') || d.includes('alimento') || d.includes('carrefour') || d.includes('pao de acucar') || d.includes('outback')) {
    return 'Alimentação';
  }
  if (d.includes('uber') || d.includes('99') || d.includes('posto') || d.includes('gasolina') || d.includes('estacionamento') || d.includes('pedagio') || d.includes('combustivel') || d.includes('ipva')) {
    return 'Transporte';
  }
  if (d.includes('aluguel') || d.includes('condominio') || d.includes('luz') || d.includes('enel') || d.includes('copel') || d.includes('sabesp') || d.includes('internet') || d.includes('vivo') || d.includes('claro') || d.includes('iptu')) {
    return 'Moradia';
  }
  if (d.includes('farmacia') || d.includes('drogasil') || d.includes('droga raia') || d.includes('hospital') || d.includes('consulta') || d.includes('medico') || d.includes('unimed') || d.includes('exame')) {
    return 'Saúde';
  }
  if (d.includes('netflix') || d.includes('spotify') || d.includes('cinema') || d.includes('steam') || d.includes('playstation') || d.includes('bar') || d.includes('viagem') || d.includes('ingresso') || d.includes('shopee') || d.includes('shein')) {
    return 'Lazer';
  }
  if (d.includes('faculdade') || d.includes('escola') || d.includes('curso') || d.includes('udemy') || d.includes('livro') || d.includes('estudo')) {
    return 'Educação';
  }
  if (d.includes('salario') || d.includes('prolabore') || d.includes('pagamento recebido') || d.includes('pix recebido de emp') || d.includes('remuneracao')) {
    return 'Salário';
  }
  if (d.includes('tarifa') || d.includes('taxa') || d.includes('imposto') || d.includes('iof') || d.includes('anuidade')) {
    return 'Tarifa/Imposto';
  }
  if (d.includes('cdb') || d.includes('tesouro') || d.includes('investimento') || d.includes('ações') || d.includes('fundo') || d.includes('aporte') || d.includes('xp') || d.includes('btg')) {
    return 'Investimentos';
  }
  if (d.includes('rendimento') || d.includes('provento') || d.includes('jcp') || d.includes('dividendo')) {
    return 'Rendimento';
  }
  if (d.includes('pix') || d.includes('ted') || d.includes('transf')) {
    return 'Transferência';
  }

  return 'Outros';
}

/**
 * Auto detect payment method type
 */
export function autoDetectType(description: string): TransactionType {
  const d = description.toLowerCase();
  if (d.includes('pix')) return 'PIX';
  if (d.includes('ted') || d.includes('doc')) return 'TED';
  if (d.includes('boleto') || d.includes('pagto') || d.includes('convenio')) return 'Boleto';
  if (d.includes('cartao') || d.includes('compra')) return 'Cartão';
  if (d.includes('tarifa') || d.includes('anuidade')) return 'Tarifa';
  if (d.includes('rendimento')) return 'Rendimento';
  return 'Outros';
}

/**
 * Calculate the first invoice month (YYYY-MM) for a purchase based on card closing day.
 * If purchase day >= closingDay, the current month invoice is closed and the first installment
 * will be in the next month's invoice.
 * If purchase day < closingDay, the purchase enters the current month's invoice.
 */
export function calculateFirstInvoiceMonth(purchaseDate: string, closingDay: number): string {
  if (!purchaseDate) return getCurrentYearMonth();
  const parts = purchaseDate.split('-').map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = parts[1] || new Date().getMonth() + 1;
  const day = parts[2] || 1;

  // If purchase is made on or after the closing day (melhor dia), it enters the next month's invoice
  if (day >= (closingDay || 5)) {
    const nextDate = new Date(year, month, 1); // month is 1-indexed in date arithmetic here
    const nextYear = nextDate.getFullYear();
    const nextMonth = String(nextDate.getMonth() + 1).padStart(2, '0');
    return `${nextYear}-${nextMonth}`;
  } else {
    return `${year}-${String(month).padStart(2, '0')}`;
  }
}

/**
 * Get the next invoice month tag (YYYY-MM) relative to a given invoice month or current month.
 */
export function getNextInvoiceMonth(monthStr?: string): string {
  const base = monthStr || getCurrentYearMonth();
  const [year, month] = base.split('-').map(Number);
  const nextDate = new Date(year, month, 1);
  return `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Get the previous invoice month tag (YYYY-MM) relative to a given invoice month or current month.
 */
export function getPreviousInvoiceMonth(monthStr?: string): string {
  const base = monthStr || getCurrentYearMonth();
  const [year, month] = base.split('-').map(Number);
  const prevDate = new Date(year, month - 2, 1);
  return `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Calculate the projected calendar date (YYYY-MM-DD) for an installment in a specific invoice month.
 * Uses the day of the purchase (or card due day), safely clamped to the number of days in that month.
 */
export function calculateInstallmentDate(invoiceMonth: string, preferredDay: number): string {
  if (!invoiceMonth) return new Date().toISOString().split('T')[0];
  const [yearNum, monthNum] = invoiceMonth.split('-').map(Number);
  // Get max days in target month (day 0 of monthNum gives last day of monthNum - 1, so monthNum is next month)
  const maxDays = new Date(yearNum, monthNum, 0).getDate();
  const clampedDay = Math.min(Math.max(1, preferredDay || 1), maxDays);
  return `${yearNum}-${String(monthNum).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Generate a complete schedule of future installments for a credit card purchase.
 */
export function generateInstallmentsSchedule(options: {
  card: CreditCard;
  description: string;
  totalAmount: number;
  totalInstallments: number;
  purchaseDate: string;
  firstInvoiceMonth?: string;
  category: TransactionCategory;
}): Omit<CardTransaction, 'id'>[] {
  const {
    card,
    description,
    totalAmount,
    totalInstallments,
    purchaseDate,
    firstInvoiceMonth,
    category,
  } = options;

  const numParc = Math.max(1, totalInstallments || 1);
  const totalVal = Math.abs(totalAmount) || 0;
  const baseInstallmentAmount = Math.floor((totalVal / numParc) * 100) / 100;
  const remainder = Math.round((totalVal - baseInstallmentAmount * numParc) * 100) / 100;

  const initialInvoiceMonth =
    firstInvoiceMonth || calculateFirstInvoiceMonth(purchaseDate, card.closingDay);
  const [startYear, startMonth] = initialInvoiceMonth.split('-').map(Number);
  const purchaseParts = purchaseDate.split('-').map(Number);
  const purchaseDay = purchaseParts[2] || 1;

  const currentMonth = getCurrentYearMonth();
  const purchaseGroupId = `group_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const schedule: Omit<CardTransaction, 'id'>[] = [];

  for (let i = 0; i < numParc; i++) {
    // Add i months to starting invoice month
    const targetDate = new Date(startYear, startMonth - 1 + i, 1);
    const invoiceMonthTag = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
    
    // Calculate installment date for that month
    const installmentDate = calculateInstallmentDate(invoiceMonthTag, purchaseDay);

    // Give remainder cents to 1st installment so sum strictly matches totalVal
    const installmentAmount = i === 0 ? baseInstallmentAmount + remainder : baseInstallmentAmount;

    let status: 'Faturado' | 'Aberto' | 'Futuro' = 'Futuro';
    if (invoiceMonthTag < currentMonth) {
      status = 'Faturado';
    } else if (invoiceMonthTag === currentMonth) {
      status = 'Aberto';
    } else {
      status = 'Futuro';
    }

    schedule.push({
      cardId: card.id,
      date: installmentDate, // Future projected date for this installment
      purchaseDate: purchaseDate, // Original purchase date preserved
      description: description.trim(),
      amount: Math.round(installmentAmount * 100) / 100,
      category,
      currentInstallment: i + 1,
      totalInstallments: numParc,
      invoiceMonth: invoiceMonthTag,
      status,
      purchaseGroupId,
    });
  }

  return schedule;
}

/**
 * Adds an exact number of days to a date string in YYYY-MM-DD format
 */
export function addDaysToDate(dateStr: string, days: number): string {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generate future payments schedule with 30-day intervals for each installment
 * (Calcula vencimentos para cada data espaçada em 30 dias)
 */
export function generateFuturePaymentInstallments(options: {
  description: string;
  totalAmount: number;
  totalInstallments: number;
  firstDueDate: string;
  category: TransactionCategory;
  type: PaymentNature;
  notes?: string;
  isAmountPerInstallment?: boolean;
}): Omit<FuturePayment, 'id'>[] {
  const {
    description,
    totalAmount,
    totalInstallments,
    firstDueDate,
    category,
    type,
    notes,
    isAmountPerInstallment = false,
  } = options;

  const numParc = Math.max(1, totalInstallments || 1);
  const totalVal = Math.abs(totalAmount) || 0;

  const installmentAmount = isAmountPerInstallment
    ? totalVal
    : Math.floor((totalVal / numParc) * 100) / 100;

  const totalDivided = installmentAmount * numParc;
  const remainder = isAmountPerInstallment ? 0 : Math.round((totalVal - totalDivided) * 100) / 100;

  const todayStr = new Date().toISOString().split('T')[0];
  const installmentGroupId = `fpg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const schedule: Omit<FuturePayment, 'id'>[] = [];

  for (let i = 0; i < numParc; i++) {
    // Vencimentos para cada data de 30 dias:
    // Parcela 1: firstDueDate
    // Parcela 2: firstDueDate + 30 dias
    // Parcela 3: firstDueDate + 60 dias (30 * i dias)
    const dueDate = addDaysToDate(firstDueDate, i * 30);
    const amount = i === 0 ? installmentAmount + remainder : installmentAmount;
    const computedStatus: PaymentStatus = dueDate < todayStr ? 'Pendente' : 'Em Aberto';
    const installmentDesc = numParc > 1 ? `${description.trim()} (${i + 1}/${numParc})` : description.trim();

    schedule.push({
      dueDate,
      description: installmentDesc,
      expectedAmount: Math.round(amount * 100) / 100,
      category,
      type,
      paymentType: type,
      notes: notes ? notes.trim() : (numParc > 1 ? `Parcela ${i + 1}/${numParc}` : undefined),
      status: computedStatus,
      currentInstallment: i + 1,
      totalInstallments: numParc,
      installmentGroupId,
    });
  }

  return schedule;
}

/**
 * Generate bank transactions with 30-day intervals for each installment
 */
export function generateBankTransactionInstallments(options: {
  accountId: string;
  description: string;
  totalAmount: number;
  totalInstallments: number;
  firstDate: string;
  category: TransactionCategory;
  type: TransactionType;
  notes?: string;
  isAmountPerInstallment?: boolean;
}): Omit<BankTransaction, 'id'>[] {
  const {
    accountId,
    description,
    totalAmount,
    totalInstallments,
    firstDate,
    category,
    type,
    notes,
    isAmountPerInstallment = false,
  } = options;

  const numParc = Math.max(1, totalInstallments || 1);
  const sign = totalAmount < 0 ? -1 : 1;
  const absVal = Math.abs(totalAmount) || 0;

  const installmentAmount = isAmountPerInstallment
    ? absVal
    : Math.floor((absVal / numParc) * 100) / 100;

  const totalDivided = installmentAmount * numParc;
  const remainder = isAmountPerInstallment ? 0 : Math.round((absVal - totalDivided) * 100) / 100;

  const installmentGroupId = `btg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const schedule: Omit<BankTransaction, 'id'>[] = [];

  for (let i = 0; i < numParc; i++) {
    const date = addDaysToDate(firstDate, i * 30);
    const val = (i === 0 ? installmentAmount + remainder : installmentAmount) * sign;
    const installmentDesc = numParc > 1 ? `${description.trim()} (${i + 1}/${numParc})` : description.trim();

    schedule.push({
      accountId,
      date,
      description: installmentDesc,
      amount: Math.round(val * 100) / 100,
      category,
      type,
      status: 'Concluído',
      notes: notes ? notes.trim() : (numParc > 1 ? `Parcela ${i + 1}/${numParc}` : undefined),
      currentInstallment: i + 1,
      totalInstallments: numParc,
      installmentGroupId,
    });
  }

  return schedule;
}


