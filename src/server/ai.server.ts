import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: string };

interface AskOptions {
  name: string;
  schema: Record<string, unknown>;
  instructions: string;
  text?: string;
  imageDataUrl?: string;
}

function friendlyError(error: unknown): string {
  if (error instanceof GatewayError) {
    console.error("[ai]", error.code, error.httpStatus, error.message);
    if (error.httpStatus === 402) return "Os créditos de IA acabaram. Recarregue para continuar usando.";
    if (error.httpStatus === 429) return "Muitas leituras ao mesmo tempo. Aguarde um instante e tente de novo.";
  } else {
    console.error("[ai]", error);
  }
  return "A IA não conseguiu responder agora. Tente novamente.";
}

/** Pede ao modelo uma resposta em JSON no formato do schema (texto e/ou foto como entrada). */
export async function askJson<T>(opts: AskOptions): Promise<AiResult<T>> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: opts.instructions,
      input: [
        {
          role: "user",
          content: [
            ...(opts.text ? [{ type: "input_text" as const, text: opts.text }] : []),
            ...(opts.imageDataUrl
              ? [{ type: "input_image" as const, image_url: opts.imageDataUrl, detail: "auto" as const }]
              : []),
          ],
        },
      ],
      text: { format: { type: "json_schema", name: opts.name, schema: opts.schema, strict: true } },
    });
    let output = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") output += event.delta;
    }
    return { ok: true, data: JSON.parse(output) as T };
  } catch (error) {
    return { ok: false, error: friendlyError(error) };
  }
}

const CATEGORY_LIST =
  "Geral, Hortifruti, Carnes, Laticínios, Padaria, Mercearia, Bebidas, Congelados, Limpeza, Higiene";
const UNIT_LIST = "un, kg, g, L, ml, pct, cx, dz";

export interface IdentifiedProduct {
  found: boolean;
  name: string;
  category: string;
  quantity: number;
  unit: string;
}

export function identifyProductFromPhoto(imageDataUrl: string) {
  return askJson<IdentifiedProduct>({
    name: "produto",
    imageDataUrl,
    instructions: `Você identifica produtos de supermercado em fotos de embalagens, para um app brasileiro de lista de compras. Responda em português do Brasil. "name": nome curto e claro do produto com marca e tamanho quando visíveis (ex.: "Arroz Tio João 5 kg"). "category": uma de ${CATEGORY_LIST}. "quantity" e "unit" (${UNIT_LIST}): quanto comprar por padrão, normalmente 1 un. Se a foto não mostrar um produto reconhecível, use found=false e name vazio.`,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["found", "name", "category", "quantity", "unit"],
      properties: {
        found: { type: "boolean" },
        name: { type: "string" },
        category: { type: "string" },
        quantity: { type: "number" },
        unit: { type: "string" },
      },
    },
  });
}

export interface PriceLabel {
  found: boolean;
  name: string;
  price: number;
  amount: number;
  unit: string;
}

export function readPriceLabelFromPhoto(imageDataUrl: string) {
  return askJson<PriceLabel>({
    name: "etiqueta",
    imageDataUrl,
    instructions: `Você lê etiquetas de preço de prateleira de supermercados brasileiros. "name": nome do produto. "price": preço total do item em reais (número, ponto decimal), não o preço por kg/L impresso em letras pequenas. "amount" e "unit": peso ou volume da embalagem, com unit sendo exatamente g, kg, ml ou L. Se não conseguir ler preço ou tamanho, use 0 nesse campo. Se a foto não for uma etiqueta ou embalagem legível, use found=false.`,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["found", "name", "price", "amount", "unit"],
      properties: {
        found: { type: "boolean" },
        name: { type: "string" },
        price: { type: "number" },
        amount: { type: "number" },
        unit: { type: "string", enum: ["g", "kg", "ml", "L"] },
      },
    },
  });
}

export interface ReceiptItem {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

export interface Receipt {
  found: boolean;
  store_name: string;
  items: ReceiptItem[];
}

const RECEIPT_INSTRUCTIONS = `Você extrai os produtos de cupons fiscais e NFC-e de supermercados brasileiros. Para cada produto: "name" legível em português (expanda abreviações óbvias, ex.: "LEITE INT 1L" -> "Leite integral 1 L"), "category" (uma de ${CATEGORY_LIST}), "quantity" (número), "unit" (uma de ${UNIT_LIST}) e "unit_price" em reais (preço unitário, ponto decimal). "store_name": nome do estabelecimento, ou vazio. Ignore descontos, totais, impostos e formas de pagamento. Se o conteúdo não for um cupom com produtos, use found=false e items vazio.`;

const RECEIPT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["found", "store_name", "items"],
  properties: {
    found: { type: "boolean" },
    store_name: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "category", "quantity", "unit", "unit_price"],
        properties: {
          name: { type: "string" },
          category: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string" },
          unit_price: { type: "number" },
        },
      },
    },
  },
};

export function readReceiptFromPhoto(imageDataUrl: string) {
  return askJson<Receipt>({
    name: "cupom",
    imageDataUrl,
    instructions: RECEIPT_INSTRUCTIONS,
    schema: RECEIPT_SCHEMA,
  });
}

/** Só aceita páginas de consulta de NFC-e das secretarias da fazenda (domínios .gov.br). */
function isSefazUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.toLowerCase().endsWith(".gov.br");
  } catch {
    return false;
  }
}

export async function readReceiptFromLink(link: string): Promise<AiResult<Receipt>> {
  if (!isSefazUrl(link)) {
    return {
      ok: false,
      error: "Cole o link da consulta da NFC-e (endereço da Secretaria da Fazenda, terminado em .gov.br).",
    };
  }
  let text: string;
  try {
    const response = await fetch(link, {
      headers: { "user-agent": "Mozilla/5.0 (Cestou)", accept: "text/html" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok || !isSefazUrl(response.url)) throw new Error(`status ${response.status}`);
    const html = await response.text();
    text = html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24_000);
  } catch (error) {
    console.error("[nfce]", error);
    return {
      ok: false,
      error: "Não consegui abrir esse link da nota. Tente tirar uma foto do cupom.",
    };
  }
  if (text.length < 80) {
    return { ok: false, error: "A página da nota veio vazia. Tente tirar uma foto do cupom." };
  }
  return askJson<Receipt>({
    name: "cupom",
    text: `Conteúdo da página da NFC-e:\n${text}`,
    instructions: RECEIPT_INSTRUCTIONS,
    schema: RECEIPT_SCHEMA,
  });
}

export interface BudgetTipsInput {
  budget: number;
  total: number;
  items: { name: string; quantity: number; unit: string; unit_price: number; in_cart: boolean; average_price: number }[];
}

export interface BudgetTips {
  summary: string;
  tips: string[];
}

export function budgetTips(input: BudgetTipsInput) {
  return askJson<BudgetTips>({
    name: "dicas",
    text: JSON.stringify(input),
    instructions: `Você é o assistente de orçamento do Cestou, um app brasileiro de compras de supermercado. Recebe em JSON o teto de orçamento ("budget", 0 = sem teto), o total atual do carrinho ("total") e os itens da lista (in_cart = já no carrinho; unit_price 0 = ainda sem preço; average_price = média do histórico do usuário, 0 = sem histórico). Responda em português do Brasil, tom amigável e direto. "summary": uma frase com a situação do orçamento usando valores em R$. "tips": de 3 a 5 dicas práticas e específicas para estes itens (trocar marca, reduzir quantidade, adiar o que está acima da média, priorizar o essencial, quanto reservar para o que falta). Sem markdown, sem emojis, cada dica com no máximo 2 frases.`,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["summary", "tips"],
      properties: {
        summary: { type: "string" },
        tips: { type: "array", items: { type: "string" } },
      },
    },
  });
}
