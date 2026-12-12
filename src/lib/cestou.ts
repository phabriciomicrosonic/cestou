export const CATEGORIES = [
  "Geral",
  "Hortifruti",
  "Carnes",
  "Laticínios",
  "Padaria",
  "Mercearia",
  "Bebidas",
  "Congelados",
  "Limpeza",
  "Higiene",
] as const;

export const UNITS = ["un", "kg", "g", "L", "ml", "pct", "cx", "dz"] as const;

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const qty = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export const formatBRL = (value: number | null | undefined) => brl.format(value ?? 0);
export const formatQty = (value: number | null | undefined) => qty.format(value ?? 0);
export const formatPct = (value: number) => `${pct.format(value)}%`;

/** Valor para preencher um campo numérico em formato brasileiro. */
export const toInput = (value: number | null | undefined) =>
  value ? String(value).replace(".", ",") : "";

export function matchCategory(value: string | null | undefined): string {
  const found = CATEGORIES.find((c) => c.toLowerCase() === (value ?? "").trim().toLowerCase());
  return found ?? "Geral";
}

export function matchUnit(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  const found = UNITS.find((u) => u.toLowerCase() === v.toLowerCase());
  return found ?? "un";
}
