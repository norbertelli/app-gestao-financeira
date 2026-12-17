import React, { useState, useEffect, useRef } from 'react';
import {
  BankAccount,
  CategoryItem,
  CreditCard,
  ParsedStatementItem,
  TransactionCategory,
} from '../types';
import { INITIAL_CATEGORIES } from '../data/initialData';
import {
  formatCurrency,
  formatDateBR,
  smartParseTextLocally,
  isArtifactTransaction,
} from '../utils/financeUtils';
import { useLanguage } from '../context/LanguageContext';
import {
  Sparkles,
  FileText,
  Building2,
  CreditCard as CardIcon,
  CheckCircle2,
  Trash2,
  ArrowRight,
  Clipboard,
  Zap,
  Upload,
  ExternalLink,
  Check,
} from 'lucide-react';

interface SmartReaderViewProps {
  accounts: BankAccount[];
  cards: CreditCard[];
  categories?: CategoryItem[];
  onBatchImportBankTransactions: (accountId: string, items: ParsedStatementItem[]) => void;
  onBatchImportCardTransactions: (cardId: string, items: ParsedStatementItem[]) => void;
  onNavigateToAccounts?: () => void;
}

export const SmartReaderView: React.FC<SmartReaderViewProps> = ({
  accounts,
  cards,
  categories = INITIAL_CATEGORIES,
  onBatchImportBankTransactions,
  onBatchImportCardTransactions,
  onNavigateToAccounts,
}) => {
  const { t } = useLanguage();
  const activeCategories = categories && categories.length > 0 ? categories : INITIAL_CATEGORIES;
  const [inputMode, setInputMode] = useState<'upload' | 'text'>('upload');
  const [rawText, setRawText] = useState('');
  const [targetType, setTargetType] = useState<'bank' | 'card'>('bank');
  
  // Initialize with fallback to first account/card
  const [selectedTargetId, setSelectedTargetId] = useState<string>(() => {
    return accounts[0]?.id || cards[0]?.id || '';
  });

  const [isLoading, setIsLoading] = useState(false);
  const [parsedItems, setParsedItems] = useState<ParsedStatementItem[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [autoSaveOnDrop, setAutoSaveOnDrop] = useState<boolean>(true);
  const [importSuccess, setImportSuccess] = useState<{
    count: number;
    targetName: string;
    isAutoSaved?: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Synchronize selectedTargetId whenever accounts or cards load asynchronously
  useEffect(() => {
    if (targetType === 'bank') {
      if (!selectedTargetId || !accounts.some((a) => a.id === selectedTargetId)) {
        if (accounts.length > 0) {
          setSelectedTargetId(accounts[0].id);
        }
      }
    } else {
      if (!selectedTargetId || !cards.some((c) => c.id === selectedTargetId)) {
        if (cards.length > 0) {
          setSelectedTargetId(cards[0].id);
        }
      }
    }
  }, [accounts, cards, targetType, selectedTargetId]);

  // Window drag & drop listeners so user can drag a PDF from their computer anywhere into the window
  useEffect(() => {
    let dragCounter = 0;

    const handleWindowDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounter++;
      if (e.dataTransfer && e.dataTransfer.types.includes('Files')) {
        setIsDragActive(true);
      }
    };

    const handleWindowDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (!isDragActive && e.dataTransfer && e.dataTransfer.types.includes('Files')) {
        setIsDragActive(true);
      }
    };

    const handleWindowDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setIsDragActive(false);
      }
    };

    const handleWindowDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDragActive(false);
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        handleFileUpload(file);
      }
    };

    window.addEventListener('dragenter', handleWindowDragEnter);
    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragleave', handleWindowDragLeave);
    window.addEventListener('drop', handleWindowDrop);

    return () => {
      window.removeEventListener('dragenter', handleWindowDragEnter);
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, [accounts, cards, targetType, selectedTargetId, autoSaveOnDrop]);

  // Sample templates to quickly test copypaste
  const sampleBankText = `01/08/2026 SALARIO EMPRESA BRASIL R$ 8.500,00 +
02/08/2026 PIX RECEBIDO JOAO SILVA R$ 150,00
03/08/2026 SUPERMERCADO PAO DE ACUCAR R$ 342,50 -
04/08/2026 UBER *TRIP SAO PAULO R$ 45,90 -
05/08/2026 ENEL ENERGIA ELETRICA R$ 180,00 -`;

  const sampleCardText = `02/08/2026 RESTAURANTE FOGO DE CHAO R$ 280,00
03/08/2026 DROGASIL PHARMA R$ 89,90
04/08/2026 DELL COMPUTADORES PARC 03/10 R$ 450,00
05/08/2026 NETFLIX ASSINATURA R$ 55,90`;

  // Helper to extract text from PDF using pdfjs-dist
  const extractPdfText = async (file: File): Promise<string> => {
    try {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
      let text = '';

      for (let i = 1; i <= Math.min(pdf.numPages, 10); i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        text += pageText + '\n';
      }

      return text;
    } catch (err) {
      console.warn('Extração client-side do PDF opcional falhou, servidor fará a leitura:', err);
      return '';
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!file) return;

    setIsLoading(true);
    setSelectedFileName(file.name);
    setImportSuccess(null);
    setStatusMessage(`${t('Lendo arquivo')} "${file.name}"...`);

    let extractedText = '';

    try {
      // 1. Read file to Base64
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = reader.result as string;
          resolve(res.includes(',') ? res.split(',')[1] : res);
        };
        reader.onerror = (e) => reject(e);
        reader.readAsDataURL(file);
      });

      // 2. Client-side extraction for PDF or text if possible
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
        setStatusMessage(t('Extraindo dados do PDF...'));
        extractedText = await extractPdfText(file);
      } else if (
        lowerName.endsWith('.ofx') ||
        lowerName.endsWith('.csv') ||
        lowerName.endsWith('.txt')
      ) {
        extractedText = await file.text();
      }

      if (extractedText) {
        setRawText(extractedText);
      }

      setStatusMessage(t('Processando extrato bancário com IA e Leitor Inteligente...'));

      const textToParse = extractedText || rawText;
      const localItems = textToParse ? smartParseTextLocally(textToParse, targetType) : [];

      // 3. Call server endpoint with fileBase64 and extractedText
      const response = await fetch('/api/parse-statement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: extractedText,
          fileBase64: base64Data,
          mimeType: file.type || 'application/pdf',
          fileName: file.name,
          targetType,
        }),
      });

      const data = await response.json();

      let geminiItems: ParsedStatementItem[] = [];
      if (data.success && Array.isArray(data.transactions)) {
        geminiItems = data.transactions
          .filter((t: any) => !isArtifactTransaction(t.description))
          .map((t: any, idx: number) => {
            const desc = (t.description || 'Lançamento').trim();
            const descLower = desc.toLowerCase();
            let isExp = Boolean(t.isExpense);
            if (targetType === 'bank') {
              if (
                descLower.includes('pagamento') ||
                descLower.includes('pagto') ||
                descLower.includes('pgto') ||
                descLower.includes('fatura') ||
                descLower.includes('cartao') ||
                descLower.includes('cartão') ||
                descLower.includes('debito') ||
                descLower.includes('débito') ||
                descLower.includes('tarifa') ||
                descLower.includes('juros') ||
                descLower.includes('boleto')
              ) {
                if (!descLower.includes('recebimento') && !descLower.includes('estorno') && !descLower.includes('devolvido') && !descLower.includes('salario') && !descLower.includes('salário')) {
                  isExp = true;
                }
              }
            }
            return {
              id: `parsed_pdf_${Date.now()}_${idx}`,
              date: t.date || new Date().toISOString().split('T')[0],
              description: desc,
              amount: typeof t.amount === 'number' ? Math.abs(t.amount) : 0,
              isExpense: isExp,
              category: (t.category as TransactionCategory) || 'Outros',
              type: t.type || 'Outros',
              currentInstallment: t.currentInstallment || 1,
              totalInstallments: t.totalInstallments || 1,
              invoiceMonth: t.invoiceMonth || new Date().toISOString().substring(0, 7),
            };
          });
      }

      // Reconcile geminiItems with localItems to fix any OCR character confusion (e.g. 1695.45 vs 1685.45)
      if (geminiItems.length > 0 && localItems.length > 0) {
        geminiItems = geminiItems.map((gItem) => {
          const match = localItems.find(
            (lItem) =>
              lItem.date === gItem.date &&
              (Math.abs(lItem.amount - gItem.amount) < 0.01 ||
               Math.abs(lItem.amount - gItem.amount) === 10 ||
               Math.abs(lItem.amount - gItem.amount) === 100)
          );
          if (match) {
            return {
              ...gItem,
              amount: match.amount,
              isExpense: match.isExpense,
            };
          }
          return gItem;
        });
      }

      // Pick whichever parser found MORE items
      const finalItems =
        geminiItems.length >= localItems.length && geminiItems.length > 0
          ? geminiItems
          : localItems;

      if (finalItems.length > 0) {
        setParsedItems(finalItems);

        // Auto-save directly into the bank account / database
        if (autoSaveOnDrop) {
          const targetBankId = selectedTargetId || accounts[0]?.id || '';
          const targetCardId = selectedTargetId || cards[0]?.id || '';

          if (targetType === 'bank' && targetBankId) {
            onBatchImportBankTransactions(targetBankId, finalItems);
            const targetAcc = accounts.find((a) => a.id === targetBankId);
            setImportSuccess({
              count: finalItems.length,
              targetName: targetAcc ? `${targetAcc.bankName} (${targetAcc.accountNumber})` : 'Conta Bancária',
              isAutoSaved: true,
            });
            setStatusMessage(`${finalItems.length} ${t('lançamentos identificados e salvos com sucesso na conta bancária!')}`);
          } else if (targetType === 'card' && targetCardId) {
            onBatchImportCardTransactions(targetCardId, finalItems);
            const targetCard = cards.find((c) => c.id === targetCardId);
            setImportSuccess({
              count: finalItems.length,
              targetName: targetCard ? `${targetCard.name}` : 'Cartão de Crédito',
              isAutoSaved: true,
            });
            setStatusMessage(`${finalItems.length} ${t('lançamentos identificados e salvos com sucesso no cartão de crédito!')}`);
          } else {
            setStatusMessage(`${finalItems.length} ${t('lançamentos identificados. Selecione uma conta para salvar.')}`);
          }
        } else {
          setStatusMessage(`${t('Sucesso!')} ${finalItems.length} ${t('lançamentos extraídos do extrato. Revise e confirme abaixo.')}`);
        }
      } else {
        setStatusMessage(t('Nenhum lançamento identificado no arquivo. Tente copiar e colar o texto na aba ao lado.'));
      }
    } catch (err: any) {
      console.error('Erro no processamento do PDF/Arquivo:', err);
      const fallbackText = extractedText || rawText;
      const localItems = fallbackText ? smartParseTextLocally(fallbackText, targetType) : [];
      if (localItems.length > 0) {
        setParsedItems(localItems);
        if (autoSaveOnDrop) {
          const targetBankId = selectedTargetId || accounts[0]?.id || '';
          if (targetType === 'bank' && targetBankId) {
            onBatchImportBankTransactions(targetBankId, localItems);
            const targetAcc = accounts.find((a) => a.id === targetBankId);
            setImportSuccess({
              count: localItems.length,
              targetName: targetAcc ? `${targetAcc.bankName} (${targetAcc.accountNumber})` : 'Conta Bancária',
              isAutoSaved: true,
            });
          }
        }
        setStatusMessage(`${t('Processado via leitor local:')} ${localItems.length} ${t('lançamentos extraídos.')}`);
      } else {
        setStatusMessage(t('Erro ao ler o arquivo. Você também pode copiar o texto do PDF e colar na aba "Copiar & Colar".'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleParseText = async () => {
    if (!rawText.trim()) {
      setStatusMessage(t('Cole o texto do extrato para poder analisar.'));
      return;
    }

    setIsLoading(true);
    setImportSuccess(null);
    setStatusMessage(t('Analisando extrato com Leitor Inteligente...'));

    const localItems = smartParseTextLocally(rawText, targetType);

    try {
      const response = await fetch('/api/parse-statement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText, targetType }),
      });

      const data = await response.json();

      let geminiItems: ParsedStatementItem[] = [];
      if (data.success && Array.isArray(data.transactions)) {
        geminiItems = data.transactions
          .filter((t: any) => !isArtifactTransaction(t.description))
          .map((t: any, idx: number) => {
            const desc = (t.description || 'Lançamento').trim();
            const descLower = desc.toLowerCase();
            let isExp = Boolean(t.isExpense);
            if (targetType === 'bank') {
              if (
                descLower.includes('pagamento') ||
                descLower.includes('pagto') ||
                descLower.includes('pgto') ||
                descLower.includes('fatura') ||
                descLower.includes('cartao') ||
                descLower.includes('cartão') ||
                descLower.includes('debito') ||
                descLower.includes('débito') ||
                descLower.includes('tarifa') ||
                descLower.includes('juros') ||
                descLower.includes('boleto')
              ) {
                if (!descLower.includes('recebimento') && !descLower.includes('estorno') && !descLower.includes('devolvido') && !descLower.includes('salario') && !descLower.includes('salário')) {
                  isExp = true;
                }
              }
            }
            return {
              id: `parsed_ai_${Date.now()}_${idx}`,
              date: t.date || new Date().toISOString().split('T')[0],
              description: desc,
              amount: typeof t.amount === 'number' ? Math.abs(t.amount) : 0,
              isExpense: isExp,
              category: (t.category as TransactionCategory) || 'Outros',
              type: t.type || 'Outros',
              currentInstallment: t.currentInstallment || 1,
              totalInstallments: t.totalInstallments || 1,
              invoiceMonth: t.invoiceMonth || new Date().toISOString().substring(0, 7),
            };
          });
      }

      // Reconcile geminiItems with localItems to fix any OCR character confusion (e.g. 1695.45 vs 1685.45)
      if (geminiItems.length > 0 && localItems.length > 0) {
        geminiItems = geminiItems.map((gItem) => {
          const match = localItems.find(
            (lItem) =>
              lItem.date === gItem.date &&
              (Math.abs(lItem.amount - gItem.amount) < 0.01 ||
               Math.abs(lItem.amount - gItem.amount) === 10 ||
               Math.abs(lItem.amount - gItem.amount) === 100)
          );
          if (match) {
            return {
              ...gItem,
              amount: match.amount,
              isExpense: match.isExpense,
            };
          }
          return gItem;
        });
      }

      const finalItems =
        geminiItems.length >= localItems.length && geminiItems.length > 0
          ? geminiItems
          : localItems;

      if (finalItems.length > 0) {
        setParsedItems(finalItems);
        setStatusMessage(`${t('Sucesso!')} ${finalItems.length} ${t('lançamentos identificados e organizados.')}`);
      } else {
        setStatusMessage(t('Nenhum lançamento identificado. Verifique se o texto possui datas e valores.'));
      }
    } catch (err) {
      console.error('Erro na análise, usando leitor inteligente local:', err);
      if (localItems.length > 0) {
        setParsedItems(localItems);
        setStatusMessage(`${t('Leitor inteligente local:')} ${localItems.length} ${t('lançamentos extraídos.')}`);
      } else {
        setStatusMessage(t('Ocorreu um erro ao analisar o texto.'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteParsedItem = (id: string) => {
    setParsedItems(parsedItems.filter((i) => i.id !== id));
  };

  const handleUpdateCategory = (id: string, newCat: TransactionCategory) => {
    setParsedItems(
      parsedItems.map((item) => (item.id === id ? { ...item, category: newCat } : item))
    );
  };

  const handleConfirmBatchImport = () => {
    if (parsedItems.length === 0) return;

    const validBankTargetId = selectedTargetId || accounts[0]?.id || '';
    const validCardTargetId = selectedTargetId || cards[0]?.id || '';

    if (targetType === 'bank') {
      if (!validBankTargetId) {
        setStatusMessage(t('Crie ou selecione uma conta bancária antes de importar lançamentos.'));
        return;
      }
      onBatchImportBankTransactions(validBankTargetId, parsedItems);
      const targetAcc = accounts.find((a) => a.id === validBankTargetId);
      setImportSuccess({
        count: parsedItems.length,
        targetName: targetAcc ? `${targetAcc.bankName} (${targetAcc.accountNumber})` : 'Conta Bancária',
        isAutoSaved: false,
      });
    } else {
      if (!validCardTargetId) {
        setStatusMessage(t('Cadastre ou selecione um cartão de crédito antes de importar faturas.'));
        return;
      }
      onBatchImportCardTransactions(validCardTargetId, parsedItems);
      const targetCard = cards.find((c) => c.id === validCardTargetId);
      setImportSuccess({
        count: parsedItems.length,
        targetName: targetCard ? `${targetCard.name} (**** ${targetCard.lastFourDigits})` : 'Cartão de Crédito',
        isAutoSaved: false,
      });
    }

    setParsedItems([]);
    setRawText('');
    setSelectedFileName(null);
    setStatusMessage(t('Lançamentos importados e salvos no banco de dados com sucesso!'));
  };

  return (
    <div className="space-y-6 pb-12 relative">
      {/* Full-screen drag overlay when file is dragged over window */}
      {isDragActive && (
        <div className="fixed inset-0 z-50 bg-indigo-900/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-white text-center pointer-events-none animate-in fade-in">
          <div className="w-24 h-24 rounded-3xl bg-indigo-600/60 border-2 border-indigo-400 border-dashed flex items-center justify-center mb-4 shadow-2xl animate-bounce">
            <Upload className="w-12 h-12 text-white" />
          </div>
          <h3 className="text-2xl font-black">{t('Solte o arquivo PDF aqui')}</h3>
          <p className="text-indigo-200 text-sm mt-1 max-w-md">
            {t('O extrato será processado e os lançamentos serão salvos na conta selecionada.')}
          </p>
        </div>
      )}

      {/* Banner */}
      <div className="bg-gradient-to-r from-indigo-950 via-purple-900 to-slate-900 text-white p-6 sm:p-8 rounded-2xl shadow-xl border border-indigo-800/50">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-400/20 text-amber-300 border border-amber-400/30 rounded-full text-xs font-semibold mb-3">
          <Zap className="w-3.5 h-3.5 text-amber-300" />
          <span>{t('Leitor Inteligente de Extratos & Faturas')}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          {t('Importação Inteligente de Extratos em PDF')}
        </h1>
        <p className="text-slate-300 text-sm mt-1 max-w-2xl">
          {t('Arraste seu arquivo PDF de extrato bancário ou fatura de cartão. O sistema lê, categoriza e salva automaticamente os lançamentos na conta desejada.')}
        </p>
      </div>

      {/* Success Notification Banner */}
      {importSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md animate-in fade-in duration-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                {importSuccess.count} {t('lançamentos salvos com sucesso no banco de dados!')}
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                {t('Destino:')} <strong>{importSuccess.targetName}</strong>. {t('Os lançamentos já foram computados no saldo e no extrato.')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {onNavigateToAccounts && (
              <button
                type="button"
                onClick={onNavigateToAccounts}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
              >
                <span>{t('Ver Extrato da Conta')}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setImportSuccess(null)}
              className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold"
            >
              {t('Fechar')}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Box (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              <span>{t('1. Selecione o Destino e o Arquivo')}</span>
            </h2>
          </div>

          {/* Mode Selector Tabs */}
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setInputMode('upload')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
                inputMode === 'upload'
                  ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>{t('Enviar PDF / Arquivo')}</span>
            </button>

            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
                inputMode === 'text'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Clipboard className="w-4 h-4" />
              <span>{t('Copiar & Colar Texto')}</span>
            </button>
          </div>

          {/* Destination Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {t('Destino dos Lançamentos:')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTargetType('bank');
                  if (accounts.length > 0) setSelectedTargetId(accounts[0].id);
                }}
                className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                  targetType === 'bank'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>{t('Conta Bancária')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTargetType('card');
                  if (cards.length > 0) setSelectedTargetId(cards[0].id);
                }}
                className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                  targetType === 'card'
                    ? 'bg-purple-600 text-white border-purple-600 shadow-md'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <CardIcon className="w-4 h-4" />
                <span>{t('Cartão de Crédito')}</span>
              </button>
            </div>

            {targetType === 'bank' ? (
              accounts.length > 0 ? (
                <select
                  value={selectedTargetId}
                  onChange={(e) => setSelectedTargetId(e.target.value)}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-medium text-slate-800 dark:text-slate-100"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.bankName} - Ag: {a.agency} / C/C: {a.accountNumber}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-amber-600 dark:text-amber-400 p-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800">
                  {t('Nenhuma conta bancária cadastrada. Cadastre uma conta primeiro na aba Contas Bancárias.')}
                </p>
              )
            ) : cards.length > 0 ? (
              <select
                value={selectedTargetId}
                onChange={(e) => setSelectedTargetId(e.target.value)}
                className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-medium text-slate-800 dark:text-slate-100"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (**** {c.lastFourDigits})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-amber-600 dark:text-amber-400 p-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800">
                {t('Nenhum cartão cadastrado. Cadastre um cartão na aba Cartões de Crédito.')}
              </p>
            )}

            {/* Auto-Save Toggle */}
            <div className="pt-2">
              <label className="flex items-center gap-2.5 p-2 bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/80 rounded-xl cursor-pointer text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                <input
                  type="checkbox"
                  checked={autoSaveOnDrop}
                  onChange={(e) => setAutoSaveOnDrop(e.target.checked)}
                  className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
                <span>{t('Salvar automaticamente no banco ao arrastar o arquivo PDF')}</span>
              </label>
            </div>
          </div>

          {/* Mode 1: PDF Upload Dropzone */}
          {inputMode === 'upload' ? (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.ofx,.csv,.txt"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileUpload(e.target.files[0]);
                  }
                  if (e.target) e.target.value = '';
                }}
                className="hidden"
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all space-y-3 ${
                  isDragActive
                    ? 'border-indigo-600 bg-indigo-100/90 dark:bg-indigo-900/50 scale-[1.02]'
                    : 'border-purple-200 dark:border-purple-900/60 hover:border-purple-500 bg-purple-50/40 dark:bg-purple-950/20'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center text-purple-600 dark:text-purple-400 mx-auto shadow-inner">
                  <Upload className="w-6 h-6" />
                </div>

                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {t('Clique aqui ou arraste seu arquivo em PDF')}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {t('Suporta PDF, OFX, CSV e imagens de faturas/extratos bancários')}
                  </p>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
                  >
                    {t('Procurar no Computador')}
                  </button>
                </div>
              </div>

              {selectedFileName && (
                <div className="flex items-center gap-2 p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs text-slate-700 dark:text-slate-300">
                  <FileText className="w-4 h-4 text-purple-500" />
                  <span className="truncate font-medium flex-1">{selectedFileName}</span>
                </div>
              )}
            </div>
          ) : (
            /* Mode 2: Copy & Paste Text */
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('Texto do Extrato (Copiar e Colar)')}
                </label>

                <button
                  type="button"
                  onClick={() => setRawText(targetType === 'bank' ? sampleBankText : sampleCardText)}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                >
                  {t('Carregar Exemplo')}
                </button>
              </div>

              <textarea
                rows={7}
                placeholder={t('Cole aqui o texto copiado do seu extrato bancário ou fatura do cartão...')}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                className="w-full p-3 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-800 dark:text-slate-100"
              />

              <button
                type="button"
                onClick={handleParseText}
                disabled={isLoading}
                className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{isLoading ? t('Analisando...') : t('Analisar Texto Copiado')}</span>
              </button>
            </div>
          )}

          {statusMessage && (
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-500 shrink-0 animate-pulse" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Parsed Preview & Batch Import (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('2. Lançamentos Identificados')}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('Revise e ajuste os valores e categorias antes ou depois de importar')}
                </p>
              </div>

              {parsedItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleConfirmBatchImport}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t('Salvar Lançamentos na Conta')} ({parsedItems.length})</span>
                </button>
              )}
            </div>

            {parsedItems.length === 0 ? (
              <div className="text-center py-16 text-slate-400 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <FileText className="w-10 h-10 mx-auto opacity-50 text-purple-500" />
                <p className="font-semibold text-slate-600 dark:text-slate-300 text-sm">
                  {t('Nenhum arquivo ou extrato analisado ainda.')}
                </p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {t('Arraste seu arquivo PDF ou cole o texto do extrato ao lado para que o sistema extraia e salve na sua conta bancária.')}
                </p>
              </div>
            ) : (
              <div className="max-h-[380px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="pb-2 px-2">{t('Data')}</th>
                      <th className="pb-2 px-2">{t('Descrição')}</th>
                      <th className="pb-2 px-2">{t('Categoria')}</th>
                      <th className="pb-2 px-2 text-right">{t('Valor')}</th>
                      <th className="pb-2 px-2 text-center">{t('Ações')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {parsedItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-2.5 px-2 font-medium whitespace-nowrap">{formatDateBR(item.date)}</td>
                        <td className="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100">
                          {item.description}
                          {(item.amount === 0 || item.description.toLowerCase().includes('saldo do dia')) && (
                            <span className="ml-2 px-1.5 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded font-semibold border border-slate-200 dark:border-slate-700">
                              {t('Informativo')}
                            </span>
                          )}
                          {item.totalInstallments > 1 && (
                            <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-800 rounded font-bold">
                              Parc {item.currentInstallment}/{item.totalInstallments}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <select
                            value={item.category}
                            onChange={(e) => handleUpdateCategory(item.id, e.target.value as TransactionCategory)}
                            className="p-1 text-xs bg-slate-100 dark:bg-slate-800 border rounded text-slate-800 dark:text-slate-200 font-medium"
                          >
                            {activeCategories.map((cat) => (
                              <option key={cat.id} value={cat.name}>
                                {cat.name}
                              </option>
                            ))}
                            {item.category && !activeCategories.some((c) => c.name === item.category) && (
                              <option value={item.category}>{item.category}</option>
                            )}
                          </select>
                        </td>
                        <td className={`py-2.5 px-2 text-right font-bold whitespace-nowrap ${
                          item.amount === 0 || item.description.toLowerCase().includes('saldo do dia')
                            ? 'text-slate-500 dark:text-slate-400'
                            : item.amount >= 0 && !item.isExpense
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-500 font-bold'
                        }`}>
                          {item.amount === 0 || item.description.toLowerCase().includes('saldo do dia') ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                              {formatCurrency(0)} <span className="text-[10px] opacity-75">({t('Zero na soma')})</span>
                            </span>
                          ) : item.amount >= 0 && !item.isExpense ? (
                            `+${formatCurrency(item.amount)}`
                          ) : (
                            `-${formatCurrency(item.amount)}`
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteParsedItem(item.id)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            title={t('Excluir item')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {parsedItems.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-semibold text-slate-500">
                {t('Total de')} {parsedItems.length} {t('transações identificadas')}
              </span>

              <button
                type="button"
                onClick={handleConfirmBatchImport}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center gap-2"
              >
                <span>{t('Confirmar e Salvar no Banco')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
