// Regras de cálculo do Cestou: total do carrinho, orçamento, alerta de preço e custo por kg/L.

export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function parseNumber(value: string): number {
  const cleaned = value.replace(/\s/g, "").replace(/R\$/i, "");
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

export interface CartLine {
  is_checked: boolean | null;
  quantity: number | null;
  unit_price: number | null;
}

/** Soma de quantidade x preço unitário dos itens marcados. */
export function cartTotal(items: readonly CartLine[]): number {
  const total = items.reduce(
    (sum, item) => (item.is_checked ? sum + (item.quantity ?? 0) * (item.unit_price ?? 0) : sum),
    0,
  );
  return Math.round(total * 100) / 100;
}

export type BudgetStatus = "sem-teto" | "ok" | "alerta" | "estourado";

export interface BudgetSummary {
  status: BudgetStatus;
  remaining: number;
  /** 0 a 1 (limitado a 1 quando estoura). */
  progress: number;
}

/** Azul até 80% do teto, âmbar a partir de 80% e vermelho quando estoura. */
export function budgetSummary(limit: number, total: number): BudgetSummary {
  if (!(limit > 0)) return { status: "sem-teto", remaining: 0, progress: 0 };
  const ratio = total / limit;
  const status: BudgetStatus = total > limit ? "estourado" : ratio >= 0.8 ? "alerta" : "ok";
  return {
    status,
    remaining: Math.round((limit - total) * 100) / 100,
    progress: Math.min(Math.max(ratio, 0), 1),
  };
}

export type PriceAlertLevel = "sem-historico" | "bom" | "normal" | "acima" | "muito-alto";

export interface PriceAlert {
  level: PriceAlertLevel;
  average: number;
  last: number;
  /** Diferença percentual em relação à média (positivo = mais caro). */
  diffPct: number;
}

/**
 * Compara o preço digitado com o histórico (mais recente primeiro).
 * Acima da média ou da última compra = "acima"; 20% ou mais acima da média = "muito-alto".
 */
export function priceAlert(price: number, history: readonly number[]): PriceAlert {
  const valid = history.filter((p) => p > 0);
  const last = valid[0];
  if (!(price > 0) || last === undefined) {
    return { level: "sem-historico", average: 0, last: 0, diffPct: 0 };
  }
  const average = valid.reduce((a, b) => a + b, 0) / valid.length;
  const diffPct = ((price - average) / average) * 100;
  let level: PriceAlertLevel = "normal";
  if (price >= average * 1.2) level = "muito-alto";
  else if (price > average + 0.004 || price > last + 0.004) level = "acima";
  else if (price <= average * 0.95) level = "bom";
  return { level, average: Math.round(average * 100) / 100, last, diffPct };
}

export type MeasureUnit = "g" | "kg" | "ml" | "L";
export type MeasureBase = "kg" | "L";

export function measureBase(unit: MeasureUnit): MeasureBase {
  return unit === "g" || unit === "kg" ? "kg" : "L";
}

/** Preço por 1 kg ou 1 L. */
export function pricePerBase(price: number, amount: number, unit: MeasureUnit): number | null {
  if (!(price > 0) || !(amount > 0)) return null;
  const inBase = unit === "g" || unit === "ml" ? amount / 1000 : amount;
  return price / inBase;
}

export interface CompareInput {
  price: number;
  amount: number;
  unit: MeasureUnit;
}

export interface CompareResult {
  perBase: (number | null)[];
  bases: MeasureBase[];
  /** Índice da opção mais barata, ou null quando há menos de duas opções válidas. */
  bestIndex: number | null;
  /** Quanto a mais barata economiza frente a cada opção, em % (null para ela mesma ou inválidas). */
  savingsPct: (number | null)[];
  /** Verdadeiro quando há peso e volume misturados (não comparáveis). */
  mixed: boolean;
}

export function compareOptions(options: readonly CompareInput[]): CompareResult {
  const perBase = options.map((o) => pricePerBase(o.price, o.amount, o.unit));
  const bases = options.map((o) => measureBase(o.unit));
  const validIdx = perBase.flatMap((v, i) => (v === null ? [] : [i]));
  const mixed = new Set(validIdx.map((i) => bases[i])).size > 1;
  let bestIndex: number | null = null;
  if (validIdx.length >= 2 && !mixed) {
    for (const i of validIdx) {
      const v = perBase[i];
      const best = bestIndex === null ? null : perBase[bestIndex];
      if (v !== null && v !== undefined && (best === null || best === undefined || v < best)) {
        bestIndex = i;
      }
    }
  }
  const bestValue = bestIndex === null ? null : (perBase[bestIndex] ?? null);
  const savingsPct = perBase.map((v, i) =>
    bestValue === null || v === null || i === bestIndex ? null : ((v - bestValue) / v) * 100,
  );
  return { perBase, bases, bestIndex, savingsPct, mixed };
}

/** Quantidade em gramas quando o item é vendido por peso. */
export function weightInGrams(quantity: number, unit: string): number | null {
  if (unit === "kg") return quantity * 1000;
  if (unit === "g") return quantity;
  return null;
}
