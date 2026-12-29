import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import dbRoutes from "./src/routes/dbRoutes.ts";
import authRoutes from "./src/routes/authRoutes.ts";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "10mb" }));
app.use("/api/auth", authRoutes);
app.use("/api/db", dbRoutes);

// Server-side Gemini AI Client initialization
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

// Helper to extract text from PDF buffer on server
async function extractTextFromPdfBase64(base64: string): Promise<string> {
  try {
    const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const buffer = Buffer.from(base64, "base64");
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
    let text = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 30); i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map((it: any) => it.str).join(" ");
      text += pageText + "\n";
    }
    return text.trim();
  } catch (err) {
    console.warn("Aviso ao extrair PDF no servidor:", err);
    return "";
  }
}

// Local smart parser on server
function parseStatementLocally(rawText: string, targetType: string) {
  if (!rawText || !rawText.trim()) return [];
  const normalizedText = rawText
    .replace(/(?:^|\s)(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)/g, '\n$1')
    .replace(/\r/g, '');
  const lines = normalizedText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const items: any[] = [];
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  
  const dateRegex = /(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/;
  const amountRegex = /(?:R\$\s*)?([-+]?\s*\d{1,3}(?:\.\d{3})*,\d{2}|\b[-+]?\d+[\.,]\d{2}\b)/i;
  
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const lower = line.toLowerCase();
    if (
      lower.includes('saldo anterior') ||
      lower.includes('saldo atual') ||
      lower.includes('saldo da conta') ||
      lower.includes('saldo bloqueado') ||
      lower.includes('limite cheque') ||
      lower.includes('ouvidoria') ||
      lower.includes('sac 0800') ||
      lower.includes('período de') ||
      lower.includes('periodo de') ||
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
      lower.includes('debito em conta') ||
      lower.includes('débito em conta') ||
      lower.includes('compra / debito') ||
      lower.includes('compra / débito') ||
      lower.includes('compra/debito') ||
      lower.includes('compra/débito') ||
      lower.includes('movimentações') ||
      lower.includes('movimentacoes') ||
      lower.includes('movimentação') ||
      lower.includes('movimentacao') ||
      lower.includes('extrato de conta') ||
      lower.includes('extrato de') ||
      lower.includes('total débitos') ||
      lower.includes('total debitos')
    ) {
      continue;
    }
    const dateMatch = line.match(dateRegex);
    const amountMatch = line.match(amountRegex);

    if (dateMatch && amountMatch) {
      const day = dateMatch[1].padStart(2, '0');
      const month = dateMatch[2].padStart(2, '0');
      let year = dateMatch[3] ? dateMatch[3] : String(currentYear);
      if (year.length === 2) year = '20' + year;
      const dateFormatted = `${year}-${month}-${day}`;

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

      let numStr = rawVal.replace(/[-+]/g, '').replace(/\./g, '').replace(',', '.');
      let numVal = parseFloat(numStr) || 0;
      if (isNaN(numVal) || numVal === 0) continue;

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

      let desc = line
        .replace(dateMatch[0], '')
        .replace(amountMatch[0], '')
        .replace(/[+\-]/g, '')
        .replace(/R\$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      
      // If there is no real merchant description, it is a subtotal/summary line. Never fabricate "Compra / Débito"!
      if (!desc || desc.length < 2) continue;

      const descLower = desc.toLowerCase();
      if (
        descLower.includes('movimentações') ||
        descLower.includes('movimentacoes') ||
        descLower.includes('movimentação') ||
        descLower.includes('movimentacao') ||
        descLower.includes('compra / debito') ||
        descLower.includes('compra / débito') ||
        descLower.includes('compra/debito') ||
        descLower.includes('compra/débito') ||
        descLower.includes('saldo do dia') ||
        descLower.includes('sdo do dia') ||
        descLower.includes('saldo dia') ||
        descLower.includes('saldo final do dia') ||
        descLower.includes('saldo em') ||
        descLower.includes('conta / debito') ||
        descLower.includes('conta / débito') ||
        descLower.includes('conta/debito') ||
        descLower.includes('conta/débito') ||
        descLower.includes('conta debito') ||
        descLower.includes('conta débito') ||
        descLower.includes('debito em conta') ||
        descLower.includes('débito em conta') ||
        descLower.includes('total débitos') ||
        descLower.includes('total debitos')
      ) {
        continue;
      }

      let category = 'Outros';
      const uDesc = desc.toUpperCase();
      if (uDesc.includes('MERCADO') || uDesc.includes('IFOOD') || uDesc.includes('RESTAURANTE') || uDesc.includes('PADARIA') || uDesc.includes('LANCHES')) {
        category = 'Alimentação';
      } else if (uDesc.includes('UBER') || uDesc.includes('POSTO') || uDesc.includes('COMBUSTIVEL') || uDesc.includes('SHELL') || uDesc.includes('IPIRANGA')) {
        category = 'Transporte';
      } else if (uDesc.includes('ENEL') || uDesc.includes('LUZ') || uDesc.includes('AGUA') || uDesc.includes('CONDOMINIO') || uDesc.includes('ALUGUEL')) {
        category = 'Moradia';
      } else if (uDesc.includes('FARMACIA') || uDesc.includes('DROGASIL') || uDesc.includes('HOSPITAL') || uDesc.includes('MEDICO') || uDesc.includes('CLINICA')) {
        category = 'Saúde';
      } else if (uDesc.includes('SALARIO') || uDesc.includes('PRO-LABORE') || uDesc.includes('REMUNERACAO')) {
        category = 'Salário';
      } else if (uDesc.includes('NETFLIX') || uDesc.includes('SPOTIFY') || uDesc.includes('CINEMA') || uDesc.includes('STREAMING')) {
        category = 'Lazer';
      }

      let type = 'Outros';
      if (uDesc.includes('PIX')) type = 'PIX';
      else if (uDesc.includes('TED') || uDesc.includes('DOC')) type = 'TED';
      else if (uDesc.includes('BOLETO')) type = 'Boleto';
      else if (targetType === 'card' || uDesc.includes('CARTAO')) type = 'Cartão';

      items.push({
        date: dateFormatted,
        description: desc,
        amount: Math.abs(numVal),
        isExpense,
        category,
        type,
        currentInstallment: 1,
        totalInstallments: 1,
        invoiceMonth: currentMonthStr,
      });
    }
  }
  return items;
}

// API Route for Smart Statement Parsing with Gemini & Local Fallback
app.post("/api/parse-statement", async (req, res) => {
  try {
    const { rawText, targetType, fileBase64, mimeType, fileName } = req.body;

    if (!rawText && !fileBase64) {
      return res.status(400).json({ error: "Texto do extrato ou arquivo é obrigatório." });
    }

    // 1. If fileBase64 is provided and text is not yet extracted, extract text on server
    let effectiveText = rawText || "";
    if (fileBase64 && (!effectiveText || effectiveText.trim().length < 10)) {
      const lowerName = (fileName || "").toLowerCase();
      if (lowerName.endsWith(".pdf") || (mimeType && mimeType.includes("pdf"))) {
        const extracted = await extractTextFromPdfBase64(fileBase64);
        if (extracted) {
          effectiveText = extracted;
        }
      }
    }

    // 2. Try Gemini AI if configured
    const ai = getGeminiClient();
    if (ai) {
      try {
        const prompt = `
Você é um especialista em processamento de extratos bancários, faturas de cartão e recibos do Brasil.
Extraia TODAS as transações financeiras reais do extrato sem omitir nenhuma.
Documento/Texto (${targetType === 'card' ? 'Cartão de Crédito' : 'Conta Bancária'}):
${effectiveText ? `\n"""\n${effectiveText}\n"""\n` : ''}

Campos obrigatórios para cada transação:
- date: YYYY-MM-DD
- description: nome limpo do estabelecimento / favorecido
- amount: valor numérico positivo da transação (exato, sem erros de centavos ou dígitos)
- isExpense: true se débito/compra/saída/pagamento, false se crédito/salário/entrada
- category: Alimentação, Transporte, Moradia, Saúde, Lazer, Educação, Salário, Serviços, Tarifa/Imposto, Investimentos, Transferência, Outros
- type: PIX, TED, Boleto, Cartão, Rendimento, Outros

REGRAS CRÍTICAS DE SINAL E CLASSIFICAÇÃO (isExpense):
1. Em Conta Bancária:
   - Todo "PAGAMENTO DE FATURA" ou "PAGAMENTO DE CARTÃO DE CRÉDITO" (ou "PAGTO CARTAO", "PGTO FATURA", "PAGTO TITULO") é OBRIGATORIAMENTE UMA SAÍDA/DESPESA (isExpense: true). O termo "crédito" faz parte de "cartão de crédito", NUNCA significa entrada de dinheiro!
   - Todo pagamento de contas, boletos, tributos, tarifas, débitos, compras, transferências enviadas, PIX enviados e qualquer linha com sinal de menos (-) ou 'D' É DESPESA (isExpense: true).
   - isExpense só é false para ENTRADAS REAIS de dinheiro (Salário, Pro-labore, Depósitos, PIX recebido, Transferência recebida, Rendimento, Resgate) ou linhas com sinal (+) ou 'C' (que não sejam cartão de crédito).

REGRAS DE PRECISÃO NUMÉRICA (NÃO CONFUNDIR DÍGITOS):
- NUNCA confunda dígitos parecidos como 8 e 9, ou 3 e 8. Se o extrato diz 1.695,45, o amount DEVE SER 1695.45 (NUNCA 1685.45). Utilize sempre a grafia exata do texto fornecido.

REGRAS CRÍTICAS DE EXCLUSÃO (O QUE NUNCA EXTRAIR):
1. NUNCA extraia linhas informativas de saldo como "SALDO DO DIA", "SDO DO DIA", "SALDO FINAL DO DIA", "SALDO ANTERIOR", "SALDO ATUAL", "SALDO DISPONÍVEL". Elas NÃO são transações financeiras. Ignore-as completamente.
2. NUNCA extraia cabeçalhos de coluna, seções do extrato ou resumos como "CONTA / DÉBITO", "CONTA/DEBITO", "CONTA DÉBITO", "CONTA / DEBITO", "TOTAL DÉBITOS", "TOTAL CRÉDITOS", "MOVIMENTAÇÕES DE", "MOVIMENTAÇÕES".
`;

        const parts: any[] = [];
        if (fileBase64 && typeof fileBase64 === 'string') {
          let fileMime = mimeType || 'application/pdf';
          const name = (fileName || '').toLowerCase();
          if (name.endsWith('.pdf')) fileMime = 'application/pdf';
          else if (name.endsWith('.png')) fileMime = 'image/png';
          else if (name.endsWith('.jpg') || name.endsWith('.jpeg')) fileMime = 'image/jpeg';
          if (fileMime.startsWith('application/pdf') || fileMime.startsWith('image/')) {
            parts.push({
              inlineData: { mimeType: fileMime, data: fileBase64 },
            });
          }
        }
        parts.push({ text: prompt });

        // Timeout of 8 seconds for AI response
        const aiPromise = ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: parts,
          config: {
            systemInstruction: "Você é uma IA especialista em extração de extratos bancários brasileiros. Seja extremamente fiel aos números e sinais.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  description: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  isExpense: { type: Type.BOOLEAN },
                  category: { type: Type.STRING },
                  type: { type: Type.STRING },
                  currentInstallment: { type: Type.INTEGER },
                  totalInstallments: { type: Type.INTEGER },
                  invoiceMonth: { type: Type.STRING },
                },
                required: ["date", "description", "amount", "category"],
              },
            },
          },
        });

        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Timeout IA Gemini")), 8000)
        );

        const response: any = await Promise.race([aiPromise, timeoutPromise]);
        const jsonText = response.text?.trim() || "[]";
        let transactions = JSON.parse(jsonText);

        if (Array.isArray(transactions) && transactions.length > 0) {
          // 1. Strictly filter out any saldo do dia, conta/debito or header artifact transactions
          transactions = transactions.filter((t: any) => {
            const desc = (t.description || '').toLowerCase();
            const isSaldo = desc.includes('saldo do dia') ||
                            desc.includes('sdo do dia') ||
                            desc === 'saldo dia' ||
                            desc.includes('saldo final do dia') ||
                            desc.includes('saldo em') ||
                            desc.includes('saldo anterior') ||
                            desc.includes('saldo atual');
            const isContaDebito = desc.includes('conta / debito') ||
                                  desc.includes('conta / débito') ||
                                  desc.includes('conta/debito') ||
                                  desc.includes('conta/débito') ||
                                  desc.includes('conta debito') ||
                                  desc.includes('conta débito') ||
                                  desc.includes('debito em conta') ||
                                  desc.includes('débito em conta') ||
                                  desc.includes('total débitos') ||
                                  desc.includes('total debitos');
            const isMovimentacoes = desc.includes('movimentações') ||
                                    desc.includes('movimentacoes') ||
                                    desc.includes('movimentação') ||
                                    desc.includes('movimentacao');
            const isCompraDebito = desc.includes('compra / debito') ||
                                   desc.includes('compra / débito') ||
                                   desc.includes('compra/debito') ||
                                   desc.includes('compra/débito') ||
                                   desc === 'compra / débito' ||
                                   desc === 'compra / debito';
            return !isSaldo && !isContaDebito && !isMovimentacoes && !isCompraDebito;
          });

          // 2. Post-process: Guarantee invoice payments & bank debits have isExpense = true
          transactions = transactions.map((t: any) => {
            const desc = (t.description || '').toLowerCase();
            let isExp = Boolean(t.isExpense);
            if (targetType !== 'card') {
              if (
                desc.includes('pagamento') ||
                desc.includes('pagto') ||
                desc.includes('pgto') ||
                desc.includes('fatura') ||
                desc.includes('cartao') ||
                desc.includes('cartão') ||
                desc.includes('debito') ||
                desc.includes('débito') ||
                desc.includes('tarifa') ||
                desc.includes('juros') ||
                desc.includes('boleto')
              ) {
                if (!desc.includes('recebimento') && !desc.includes('estorno') && !desc.includes('devolvido') && !desc.includes('salario') && !desc.includes('salário')) {
                  isExp = true;
                }
              }
            }
            return {
              ...t,
              isExpense: isExp,
              amount: typeof t.amount === 'number' ? Math.abs(t.amount) : 0,
            };
          });

          // 3. Digital text reconciliation: correct any OCR character confusion (e.g. 9 vs 8, 1695.45 vs 1685.45)
          if (effectiveText) {
            const localGroundTruth = parseStatementLocally(effectiveText, targetType || 'bank');
            if (localGroundTruth.length > 0) {
              transactions = transactions.map((t: any) => {
                const match = localGroundTruth.find((loc: any) =>
                  loc.date === t.date &&
                  (Math.abs(loc.amount - t.amount) < 0.01 ||
                   Math.abs(loc.amount - t.amount) === 10 ||
                   Math.abs(loc.amount - t.amount) === 100)
                );
                if (match) {
                  return {
                    ...t,
                    amount: match.amount,
                    isExpense: match.isExpense,
                  };
                }
                return t;
              });
            }
          }

          return res.json({
            success: true,
            source: "ai",
            count: transactions.length,
            transactions,
            extractedText: effectiveText,
          });
        }
      } catch (aiErr: any) {
        console.warn("IA Gemini indisponível ou timeout, ativando leitor local do servidor:", aiErr?.message || aiErr);
      }
    }

    // 3. Fallback: Parse with local parser on the extracted text
    const localTxs = parseStatementLocally(effectiveText, targetType || 'bank');
    return res.json({
      success: true,
      source: "smart-local",
      count: localTxs.length,
      transactions: localTxs,
      extractedText: effectiveText,
    });
  } catch (err: any) {
    console.error("Erro no endpoint /api/parse-statement:", err);
    return res.status(200).json({
      success: true,
      source: "empty-fallback",
      count: 0,
      transactions: [],
      error: "Não foi possível extrair lançamentos: " + (err.message || String(err)),
    });
  }
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    asaasConfigured: Boolean(process.env.ASAAS_API_KEY),
  });
});

// Asaas Gateway Endpoints
const paymentsStore = new Map<string, any>();

app.post("/api/asaas/create-checkout", async (req, res) => {
  try {
    const { userId, userEmail, userName, userCpfCnpj, userPhone, planId, billingType, config } = req.body;
    const allowedPlans = new Set(["FREE", "PRO_MENSAL", "PRO_ANUAL", "ENTERPRISE"]);
    const allowedBillingTypes = new Set(["PIX", "BOLETO", "CREDIT_CARD"]);
    if (!userId || !userEmail || !allowedPlans.has(planId) || !allowedBillingTypes.has(billingType)) {
      return res.status(400).json({ success: false, error: "Dados de checkout inválidos." });
    }
    const apiKey = config?.apiKey || process.env.ASAAS_API_KEY;
    const isProd = config?.environment === 'production' || process.env.ASAAS_ENV === 'production' || Boolean(apiKey && apiKey.includes('prod'));
    const baseUrl = isProd ? "https://api.asaas.com/v3" : "https://sandbox.asaas.com/api/v3";


    const planPrices: Record<string, number> = {
      FREE: 0,
      PRO_MENSAL: 39.9,
      PRO_ANUAL: 349.9,
      ENTERPRISE: 119.9,
    };
    const value = planPrices[planId] || 39.9;
    const paymentId = `pay_asaas_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + (billingType === 'BOLETO' ? 3 : 1));
    const dueDateStr = dueDate.toISOString().split("T")[0];

    // If real Asaas API Key is present, make the actual call
    if (apiKey && apiKey.trim().length > 15) {
      try {
        // 1. Create or get customer on Asaas
        const custRes = await fetch(`${baseUrl}/customers`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "access_token": apiKey.trim(),
          },
          body: JSON.stringify({
            name: userName || "Cliente FinFlow",
            email: userEmail,
            cpfCnpj: userCpfCnpj || undefined,
            phone: userPhone || undefined,
            notificationDisabled: false,
          }),
        });

        const custData = await custRes.json();
        let asaasCustomerId = custData.id;

        // If customer already exists with this email, fetch existing customer ID
        if (!asaasCustomerId && userEmail) {
          try {
            const findRes = await fetch(`${baseUrl}/customers?email=${encodeURIComponent(userEmail)}`, {
              headers: { "access_token": apiKey.trim() },
            });
            if (findRes.ok) {
              const findData = await findRes.json();
              if (findData.data && findData.data.length > 0) {
                asaasCustomerId = findData.data[0].id;
              }
            }
          } catch (findErr) {
            console.warn("Could not query existing customer by email:", findErr);
          }
        }

        if (asaasCustomerId) {
          // 2. Create Payment / Subscription on Asaas

          const payRes = await fetch(`${baseUrl}/payments`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "access_token": apiKey.trim(),
            },
            body: JSON.stringify({
              customer: asaasCustomerId,
              billingType: billingType || "PIX",
              value,
              dueDate: dueDateStr,
              description: `Assinatura FinFlow ${planId} - Gestão Financeira`,
            }),
          });

          const payData = await payRes.json();
          if (payData.id) {
            let pixQr = undefined;
            if (billingType === "PIX") {
              const qrRes = await fetch(`${baseUrl}/payments/${payData.id}/pixQrCode`, {
                headers: { "access_token": apiKey.trim() },
              });
              if (qrRes.ok) {
                pixQr = await qrRes.json();
              }
            }

            paymentsStore.set(payData.id, {
              userId,
              planId,
              status: payData.status || "PENDING",
              value,
              billingType,
            });

            return res.json({
              success: true,
              planId,
              status: payData.status || "PENDING",
              paymentId: payData.id,
              customerId: asaasCustomerId,
              billingType,
              value,
              dueDate: dueDateStr,
              invoiceUrl: payData.invoiceUrl,
              bankSlipUrl: payData.bankSlipUrl,
              pixQrCode: pixQr,
            });
          }
        }
      } catch (asaasApiErr) {
        console.warn("Falha na chamada direta à API do Asaas, gerando fallback:", asaasApiErr);
      }
    }

    // Fallback: Sandbox local simulation with valid Pix payload
    const simulatedPayload = `00020101021226830014br.gov.bcb.pix2561pix-qr.asaas.com/qr/v3/${paymentId}520400005303986540${value.toFixed(2).length}${value.toFixed(2)}5802BR5914FINFLOW GESTAO6009SAO PAULO62070503***6304`;
    
    paymentsStore.set(paymentId, {
      userId,
      planId,
      status: billingType === "CREDIT_CARD" ? "CONFIRMED" : "PENDING",
      value,
      billingType,
    });

    return res.json({
      success: true,
      planId,
      status: billingType === "CREDIT_CARD" ? "ACTIVE" : "PENDING",
      paymentId,
      customerId: `cus_${Math.random().toString(36).substring(2, 9)}`,
      billingType,
      value,
      dueDate: dueDateStr,
      invoiceUrl: `https://sandbox.asaas.com/i/${paymentId}`,
      bankSlipUrl: billingType === "BOLETO" ? `https://sandbox.asaas.com/b/pdf/${paymentId}` : undefined,
      pixQrCode: billingType === "PIX" ? {
        encodedImage: "", // Will be rendered via SVG on frontend
        payload: simulatedPayload,
        expirationDate: `${dueDateStr} 23:59:59`,
      } : undefined,
    });
  } catch (err: any) {
    console.error("Erro no checkout Asaas:", err);
    return res.status(500).json({ success: false, error: err.message || "Erro interno" });
  }
});

app.get("/api/asaas/check-status/:paymentId", (req, res) => {
  const { paymentId } = req.params;
  const pmt = paymentsStore.get(paymentId);
  if (!pmt) {
    return res.json({ isPaid: false, status: "PENDING" });
  }

  const isPaid = pmt.status === "CONFIRMED" || pmt.status === "RECEIVED" || pmt.status === "ACTIVE";
  return res.json({
    isPaid,
    status: pmt.status,
    planId: pmt.planId,
    value: pmt.value,
    billingType: pmt.billingType,
  });
});

app.post("/api/asaas/simulate-payment", (req, res) => {
  const { paymentId, status = "CONFIRMED" } = req.body;
  const pmt = paymentsStore.get(paymentId);
  if (pmt) {
    pmt.status = status;
    paymentsStore.set(paymentId, pmt);
    return res.json({ success: true, payment: pmt });
  }
  paymentsStore.set(paymentId, { status, planId: "PRO_MENSAL" });
  return res.json({ success: true, payment: { status } });
});

// Asaas Webhook receiver
app.post("/api/asaas/webhook", (req, res) => {
  try {
    const webhookToken = process.env.ASAAS_WEBHOOK_TOKEN;
    const receivedToken = req.headers["asaas-access-token"];

    if (webhookToken && receivedToken !== webhookToken) {
      console.warn("[ASAAS WEBHOOK] Token de autenticação inválido.");
      return res.status(401).json({ error: "Unauthorized webhook token" });
    }

    const { event, payment } = req.body;
    console.log(`[ASAAS WEBHOOK] Evento recebido: ${event}`, payment?.id);

    if (payment && payment.id) {
      const pmt = paymentsStore.get(payment.id) || {};

      if (event === "PAYMENT_CONFIRMED" || event === "PAYMENT_RECEIVED") {
        pmt.status = "CONFIRMED";
      } else if (event === "PAYMENT_OVERDUE") {
        pmt.status = "OVERDUE";
      }
      paymentsStore.set(payment.id, { ...pmt, ...payment });
    }

    return res.status(200).json({ received: true });
  } catch (err: any) {
    console.error("Erro no processamento do webhook Asaas:", err);
    return res.status(500).json({ error: err.message });
  }
});


async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor FinFlow rodando em http://localhost:${PORT}`);
  });
}

startServer();
