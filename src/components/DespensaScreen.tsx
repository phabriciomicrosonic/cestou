import React, { useRef, useState } from "react";
import { CestouLogo, IconHome } from "./CestouIcons";
import {
  cleanReceiptText,
  scanQrFromFile,
  type CleanedReceiptItem,
} from "@/lib/qrAndReceiptService";
import {
  SUPERMARKET_CATEGORIES,
  detectCategoryByName,
  getCategoryLabel,
} from "@/lib/categories";

export interface PantryItem {
  id: string;
  name: string;
  qty: number;
  unit: string;
  category: string;
  updatedAt: string;
}

interface DespensaScreenProps {
  pantryItems: PantryItem[];
  onChangePantry: (items: PantryItem[]) => void;
  onSendToShoppingList: (prodName: string, prodCategory?: string) => void;
  onBackHome: () => void;
}

const STORAGE_TIPS: Record<string, string> = {
  hortifruti: "Folhosos lavados e secos em pote; frutas maduras na geladeira.",
  acougue: "Manter refrigerado entre 0°C e 4°C ou congelar por porções.",
  laticinios: "Guardar na prateleira central da geladeira (evite a porta).",
  padaria: "Pães em saco fechado ou pote hermético; não deixe ao sol.",
  mercearia: "Local seco, fresco e ao abrigo de luz e umidade.",
  bebidas: "Conservar em local fresco; refrigerar após abrir.",
  limpeza: "Manter longe de alimentos e fora do alcance de crianças/pets.",
  higiene: "Guardar em local seco e arejado, longe da umidade excessiva.",
  congelados: "Manter no freezer a -18°C ou mais frio sem quebrar a cadeia de frio.",
  outros: "Armazenar conforme orientação do fabricante na embalagem.",
};

export const DespensaScreen: React.FC<DespensaScreenProps> = ({
  pantryItems,
  onChangePantry,
  onSendToShoppingList,
  onBackHome,
}) => {
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [unit, setUnit] = useState("un");
  const [category, setCategory] = useState("mercearia");
  const [manualCategory, setManualCategory] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptText, setReceiptText] = useState("");
  const [qrSummary, setQrSummary] = useState<string | null>(null);
  const [previewItems, setPreviewItems] = useState<CleanedReceiptItem[]>([]);

  const qrInputRef = useRef<HTMLInputElement | null>(null);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!manualCategory) {
      setCategory(detectCategoryByName(value));
    }
  };

  const upsertPantryList = (
    incoming: { name: string; qty: number; unit: string; category: string }[]
  ) => {
    const next = [...pantryItems];
    for (const item of incoming) {
      const idx = next.findIndex(
        (p) => p.name.trim().toLowerCase() === item.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        next[idx] = {
          ...next[idx],
          qty: Number((next[idx].qty + item.qty).toFixed(2)),
          category: item.category || next[idx].category,
          updatedAt: new Date().toISOString(),
        };
      } else {
        next.unshift({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: item.name,
          qty: item.qty,
          unit: item.unit || "un",
          category: item.category || detectCategoryByName(item.name),
          updatedAt: new Date().toISOString(),
        });
      }
    }
    onChangePantry(next);
  };

  const handleAddPantryItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedQty = Math.max(0.01, parseFloat(qty.replace(",", ".")) || 1);
    upsertPantryList([
      {
        name: name.trim(),
        qty: parsedQty,
        unit,
        category,
      },
    ]);
    setName("");
    setQty("1");
    setUnit("un");
    setCategory("mercearia");
    setManualCategory(false);
  };

  const handleAdjustQty = (id: string, delta: number) => {
    onChangePantry(
      pantryItems
        .map((item) =>
          item.id === id
            ? {
                ...item,
                qty: Number(Math.max(0, item.qty + delta).toFixed(2)),
                updatedAt: new Date().toISOString(),
              }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleQrScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const decoded = await scanQrFromFile(file);
    if (decoded) {
      setQrSummary(
        decoded.isFiscalQr
          ? `QR Code fiscal detectado${
              decoded.accessKey ? ` (Chave ${decoded.accessKey.slice(0, 12)}...)` : ""
            }. Cole os itens do cupom abaixo para limpar e importar.`
          : `QR Code lido: ${decoded.rawValue.slice(0, 60)}`
      );
    } else {
      setQrSummary("Nenhum QR Code encontrado na foto. Cole o texto da nota abaixo.");
    }
    if (qrInputRef.current) qrInputRef.current.value = "";
  };

  const handleParseReceipt = () => {
    const cleaned = cleanReceiptText(receiptText);
    setPreviewItems(cleaned);
    if (cleaned.length === 0) {
      setQrSummary("Nenhum produto válido encontrado. Confira as linhas com nome e valor.");
    } else {
      setQrSummary(`${cleaned.length} produto(s) limpo(s) pronto(s) para entrar na Despensa.`);
    }
  };

  const handleConfirmReceiptImport = () => {
    if (previewItems.length === 0) return;
    upsertPantryList(previewItems);
    setSentNotice(`${previewItems.length} item(ns) da nota adicionados à Despensa.`);
    setTimeout(() => setSentNotice(null), 3500);
    setPreviewItems([]);
    setReceiptText("");
    setQrSummary(null);
    setShowReceiptModal(false);
  };

  const filteredPantry =
    selectedFilter === "all"
      ? pantryItems
      : pantryItems.filter((i) => (i.category || "mercearia") === selectedFilter);

  const groupedPantry = SUPERMARKET_CATEGORIES.map((cat) => ({
    category: cat,
    items: filteredPantry.filter((i) => (i.category || "mercearia") === cat.id),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-24">
      <header className="bg-white px-5 pt-5 pb-4 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={38} />
            <div>
              <h1 className="text-lg font-extrabold text-[#4169E1]">Despensa</h1>
              <p className="text-[11px] text-[#64748B]">Estoque em casa & armazenamento</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold"
          >
            <IconHome size={20} />
            Home
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowReceiptModal(true)}
          className="mt-3 w-full py-2.5 px-3 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] text-xs font-extrabold transition"
        >
          QR Code / Importar Nota Fiscal Limpa
        </button>
      </header>

      <main className="px-5 mt-5 space-y-4">
        {sentNotice && (
          <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-2xl text-center">
            {sentNotice}
          </p>
        )}

        <form
          onSubmit={handleAddPantryItem}
          className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-2.5"
        >
          <p className="text-xs font-bold text-[#1E293B]">Adicionar item manualmente</p>
          <input
            type="text"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Ex: Café, Feijão, Sabão em pó"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
          />

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setManualCategory(true);
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold bg-white focus:outline-none focus:border-[#4169E1]"
          >
            {SUPERMARKET_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="0.01"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="Qtd"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold bg-white"
            >
              <option value="un">un</option>
              <option value="kg">kg</option>
              <option value="g">g</option>
              <option value="L">L</option>
              <option value="ml">ml</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-[#4169E1] text-white font-bold text-sm"
            >
              + Guardar
            </button>
          </div>
        </form>

        {pantryItems.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedFilter("all")}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold ${
                selectedFilter === "all"
                  ? "bg-[#4169E1] text-white"
                  : "bg-white text-[#64748B] border border-slate-200"
              }`}
            >
              Tudo ({pantryItems.length})
            </button>
            {SUPERMARKET_CATEGORIES.filter((c) =>
              pantryItems.some((i) => (i.category || "mercearia") === c.id)
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedFilter(cat.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold ${
                  selectedFilter === cat.id
                    ? "bg-[#4169E1] text-white"
                    : "bg-white text-[#64748B] border border-slate-200"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-4">
          {pantryItems.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-100 text-center text-sm text-[#64748B]">
              Sua despensa está vazia. Finalize uma compra ou adicione itens acima.
            </div>
          ) : (
            groupedPantry.map(({ category: cat, items: catItems }) => (
              <div key={cat.id} className="space-y-2">
                <div className="px-1">
                  <span className="text-xs font-extrabold text-[#4169E1]">{cat.label}</span>
                  <p className="text-[10px] text-[#64748B]">{STORAGE_TIPS[cat.id]}</p>
                </div>

                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white p-3.5 rounded-2xl border border-slate-100 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1E293B] truncate">{item.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {item.qty} {item.unit} • {getCategoryLabel(item.category)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAdjustQty(item.id, -1)}
                        className="w-7 h-7 rounded-lg bg-slate-100 font-bold text-xs"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjustQty(item.id, 1)}
                        className="w-7 h-7 rounded-lg bg-slate-100 font-bold text-xs"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSendToShoppingList(item.name, item.category);
                          setSentNotice(`"${item.name}" enviado para Ir às Compras.`);
                          setTimeout(() => setSentNotice(null), 3000);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EEF3FF] text-[#4169E1] text-[10px] font-extrabold"
                      >
                        + Lista
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </main>

      {showReceiptModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3 shadow-xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#4169E1]">Nota Fiscal / QR Code</h2>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="text-xs font-bold text-slate-400 px-2 py-1"
              >
                ✕
              </button>
            </div>

            <button
              type="button"
              onClick={() => qrInputRef.current?.click()}
              className="w-full py-2 rounded-xl bg-[#EEF3FF] text-[#4169E1] text-xs font-bold"
            >
              Ler QR Code do Cupom
            </button>
            <input
              ref={qrInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleQrScan}
              className="hidden"
            />

            {qrSummary && (
              <p className="text-[11px] font-bold text-[#4169E1] bg-[#EEF3FF] px-3 py-2 rounded-xl">
                {qrSummary}
              </p>
            )}

            <textarea
              rows={4}
              value={receiptText}
              onChange={(e) => setReceiptText(e.target.value)}
              placeholder={"Cole as linhas do cupom fiscal:\n001 789123456 ARROZ 5KG 24,90\nTOTAL A PAGAR 24,90"}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus:border-[#4169E1]"
            />

            <button
              type="button"
              onClick={handleParseReceipt}
              className="w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-xs font-bold"
            >
              Limpar itens do cupom
            </button>

            {previewItems.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-[#1E293B]">Prévia limpa:</p>
                {previewItems.map((pi) => (
                  <div
                    key={pi.id}
                    className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold truncate">
                      {pi.name} ({pi.qty} {pi.unit})
                    </span>
                    <span className="text-[10px] font-bold text-[#4169E1] shrink-0 ml-2">
                      {getCategoryLabel(pi.category)}
                    </span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleConfirmReceiptImport}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Adicionar {previewItems.length} item(ns) à Despensa
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
