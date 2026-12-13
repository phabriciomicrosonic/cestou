import jsQR from "jsqr";
import { detectCategoryByName } from "./categories";

export interface CleanedReceiptItem {
  id: string;
  name: string;
  qty: number;
  unit: string;
  price: number;
  category: string;
}

export interface QrScanResult {
  rawValue: string;
  isFiscalQr: boolean;
  accessKey?: string;
}

export interface ListComparisonEntry {
  id: string;
  status: "matched" | "price_or_qty_diff" | "extra_in_receipt" | "missing_in_receipt";
  receiptItem?: CleanedReceiptItem;
  listItemId?: string;
  name: string;
  category: string;
  listQty?: number;
  listPrice?: number;
  receiptQty?: number;
  receiptPrice?: number;
}

export function decodeQrFromImageData(imageData: ImageData): QrScanResult | null {
  const code = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "dontInvert",
  });
  if (!code?.data) return null;

  const rawValue = code.data.trim();
  const digitsOnly = rawValue.replace(/\D/g, "");
  const keyMatch = digitsOnly.match(/\d{44}/);
  const isFiscalQr =
    Boolean(keyMatch) ||
    /nfce|sat|fazenda|sefaz|chave=|chNFe|p=/i.test(rawValue);

  return {
    rawValue,
    isFiscalQr,
    accessKey: keyMatch ? keyMatch[0] : undefined,
  };
}

export async function scanQrFromFile(file: File): Promise<QrScanResult | null> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const canvas = document.createElement("canvas");
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return decodeQrFromImageData(imageData);
}

const NOISE_PATTERNS = [
  /cnpj/i,
  /inscricao estadual|i\.e\./i,
  /danfe|nfc-e|nfce|cupom fiscal|extrato sat|documento auxiliar/i,
  /chave de acesso|consulte pela chave/i,
  /subtotal|total a pagar|valor total|troco|dinheiro|cartao|credito|debito|pix/i,
  /trib aprox|icms|pis|cofins|ibpt|fcp/i,
  /obrigado pela preferencia|volte sempre/i,
  /^[\d\s.,:/-]+$/,
];

export function cleanReceiptText(rawText: string): CleanedReceiptItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const parsedItems: CleanedReceiptItem[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (NOISE_PATTERNS.some((rx) => rx.test(line))) continue;

    const priceMatch = line.match(/(\d+[.,]\d{2})\s*$/);
    if (!priceMatch) continue;

    const price = parseFloat(priceMatch[1].replace(",", "."));
    if (isNaN(price) || price <= 0 || price > 10000) continue;

    let withoutPrice = line.slice(0, priceMatch.index).trim();
    withoutPrice = withoutPrice
      .replace(/^\d{1,3}\s+/, "")
      .replace(/^\d{6,14}\s+/, "")
      .replace(/\b(un|und|kg|g|gr|ml|l|lt|cx|pct)\b\s*$/i, "")
      .trim();

    let qty = 1;
    let unit = "un";
    const qtyUnitMatch = withoutPrice.match(/\b(\d+(?:[.,]\d+)?)\s*(x|un|und|kg|g|gr|ml|l|lt)\b/i);
    if (qtyUnitMatch) {
      const qVal = parseFloat(qtyUnitMatch[1].replace(",", "."));
      if (!isNaN(qVal) && qVal > 0 && qVal < 500) {
        qty = qVal;
      }
      const rawUnit = qtyUnitMatch[2].toLowerCase();
      unit =
        rawUnit === "und" || rawUnit === "x"
          ? "un"
          : rawUnit === "gr"
          ? "g"
          : rawUnit === "lt"
          ? "L"
          : rawUnit;
      withoutPrice = withoutPrice.replace(qtyUnitMatch[0], " ").trim();
    }

    const cleanName = withoutPrice
      .replace(/[^a-zA-ZÀ-ÿ0-9\s.%/-]/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (cleanName.length < 2) continue;

    const formattedName = cleanName
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());

    parsedItems.push({
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: formattedName,
      qty,
      unit,
      price,
      category: detectCategoryByName(formattedName),
    });
  }

  return parsedItems;
}

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function namesMatch(a: string, b: string): boolean {
  const na = normalizeToken(a);
  const nb = normalizeToken(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;

  const wordsA = na.split(" ").filter((w) => w.length >= 3);
  const wordsB = new Set(nb.split(" ").filter((w) => w.length >= 3));
  return wordsA.some((w) => wordsB.has(w));
}

export function compareReceiptWithShoppingList(
  receiptItems: CleanedReceiptItem[],
  shoppingItems: { id: string; name: string; qty: number; price: number; category?: string }[]
): ListComparisonEntry[] {
  const matchedListIds = new Set<string>();
  const entries: ListComparisonEntry[] = [];

  for (const rItem of receiptItems) {
    const candidate = shoppingItems.find(
      (sItem) => !matchedListIds.has(sItem.id) && namesMatch(rItem.name, sItem.name)
    );

    if (!candidate) {
      entries.push({
        id: `extra-${rItem.id}`,
        status: "extra_in_receipt",
        receiptItem: rItem,
        name: rItem.name,
        category: rItem.category || detectCategoryByName(rItem.name),
        receiptQty: rItem.qty,
        receiptPrice: rItem.price,
      });
      continue;
    }

    matchedListIds.add(candidate.id);
    const qtyDiff = Math.abs(candidate.qty - rItem.qty) > 0.01;
    const priceDiff = Math.abs(candidate.price - rItem.price) > 0.01;

    entries.push({
      id: `cmp-${candidate.id}-${rItem.id}`,
      status: qtyDiff || priceDiff ? "price_or_qty_diff" : "matched",
      receiptItem: rItem,
      listItemId: candidate.id,
      name: candidate.name,
      category: candidate.category || rItem.category || detectCategoryByName(candidate.name),
      listQty: candidate.qty,
      listPrice: candidate.price,
      receiptQty: rItem.qty,
      receiptPrice: rItem.price,
    });
  }

  for (const sItem of shoppingItems) {
    if (!matchedListIds.has(sItem.id)) {
      entries.push({
        id: `missing-${sItem.id}`,
        status: "missing_in_receipt",
        listItemId: sItem.id,
        name: sItem.name,
        category: sItem.category || detectCategoryByName(sItem.name),
        listQty: sItem.qty,
        listPrice: sItem.price,
      });
    }
  }

  return entries;
}
