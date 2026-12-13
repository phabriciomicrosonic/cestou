import React, { useRef, useState } from "react";
import { CestouLogo, IconHome, IconNotaFiscal } from "./CestouIcons";
import {
  SUPERMARKET_CATEGORIES,
  detectCategoryByName,
} from "@/lib/categories";
import Tesseract from "tesseract.js";

export interface PantryItem {
  id: string;
  name: string;
  qty: number;
  unit: string;
  category?: string;
  updatedAt: string;
}

interface DespensaScreenProps {
  pantryItems: PantryItem[];
  onChangePantry: (items: PantryItem[]) => void;
  onSendToShoppingList: (name: string, category?: string) => void;
  onBackHome: () => void;
}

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
  const [selectedFilterCat, setSelectedFilterCat] = useState<string>("all");
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Modal de Nota Fiscal integrado dentro da Despensa
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptText, setReceiptText] = useState("");
  const [readingReceipt, setReadingReceipt] = useState(false);
  const [parsedReceiptItems, setParsedReceiptItems] = useState<
    { id: string; name: string; qty: number; category: string; selected: boolean }[]
  >([]);
  const receiptFileRef = useRef<HTMLInputElement | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!manualCategory) {
      setCategory(detectCategoryByName(val));
    }
  };

  const handleAddPantryItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedQty = Math.max(0.1, parseFloat(qty.replace(",", ".")) || 1);

    const existingIdx = pantryItems.findIndex(
      (i) => i.name.trim().toLowerCase() === name.trim().toLowerCase()
    );

    if (existingIdx >= 0) {
      const updated = [...pantryItems];
      updated[existingIdx] = {
        ...updated[existingIdx],
        qty: Number((updated[existingIdx].qty + parsedQty).toFixed(2)),
        category,
        updatedAt: new Date().toISOString(),
      };
      onChangePantry(updated);
    } else {
      onChangePantry([
        {
          id: Date.now().toString(),
          name: name.trim(),
          qty: parsedQty,
          unit,
          category,
          updatedAt: new Date().toISOString(),
        },
        ...pantryItems,
      ]);
    }

    setName("");
    setQty("1");
    setCategory("mercearia");
    setManualCategory(false);
    showFeedback("Item salvo na Despensa!");
  };

  const adjustQty = (id: string, delta: number) => {
    onChangePantry(
      pantryItems
        .map((item) =>
          item.id === id
            ? {
                ...item,
                qty: Math.max(0, Number((item.qty + delta).toFixed(2))),
                updatedAt: new Date().toISOString(),
              }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const removePantryItem = (id: string) => {
    onChangePantry(pantryItems.filter((i) => i.id !== id));
  };

  // Leitura de Nota Fiscal por texto colado ou foto
  const parseReceiptLines = (raw: string) => {
    const lines = raw
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length >= 3);

    const extracted: {
      id: string;
      name: string;
      qty: number;
      category: string;
      selected: boolean;
    }[] = [];

    for (const line of lines) {
      // Remove códigos numéricos longos e valores monetários no fim da linha
      const cleaned = line
        .replace(/^\d{3,14}\s+/, "")
        .replace(/R\$\s*\d+[,.]\d{2}.*$/i, "")
        .replace(/\d+[,.]\d{2}\s*$/, "")
        .replace(/\s{2,}/g, " ")
        .trim();

      if (cleaned.length >= 3 && !/^(total|subtotal|troco|cartao|cartão|cpf|cnpj|valor|qtd)/i.test(cleaned)) {
        extracted.push({
          id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
          name: cleaned.slice(0, 45),
          qty: 1,
          category: detectCategoryByName(cleaned),
          selected: true,
        });
      }
    }

    setParsedReceiptItems(extracted);
  };

  const handleReceiptPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReadingReceipt(true);
    try {
      const res = await Tesseract.recognize(file, "por");
      const text = res.data.text || "";
      setReceiptText(text);
      parseReceiptLines(text);
    } finally {
      setReadingReceipt(false);
      if (receiptFileRef.current) receiptFileRef.current.value = "";
    }
  };

  const handleImportSelectedReceiptItems = () => {
    const toImport = parsedReceiptItems.filter((i) => i.selected);
    if (toImport.length === 0) return;

    const updated = [...pantryItems];
    for (const item of toImport) {
      const idx = updated.findIndex(
        (p) => p.name.trim().toLowerCase() === item.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        updated[idx] = {
          ...updated[idx],
          qty: Number((updated[idx].qty + item.qty).toFixed(2)),
          updatedAt: new Date().toISOString(),
        };
      } else {
        updated.unshift({
          id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
          name: item.name,
          qty: item.qty,
          unit: "un",
          category: item.category,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    onChangePantry(updated);
    setShowReceiptModal(false);
    setReceiptText("");
    setParsedReceiptItems([]);
    showFeedback(`${toImport.length} item(ns) da Nota Fiscal guardado(s) na Despensa!`);
  };

  const filteredItems =
    selectedFilterCat === "all"
      ? pantryItems
      : pantryItems.filter((i) => (i.category || "mercearia") === selectedFilterCat);

  const groupedCategories = SUPERMARKET_CATEGORIES.map((cat) => ({
    category: cat,
    items: filteredItems.filter((i) => (i.category || "mercearia") === cat.id),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-24">
      <header className="bg-white px-5 pt-5 pb-4 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={38} />
            <div>
              <h1 className="text-lg font-extrabold text-[#4169E1]">Despensa</h1>
              <p className="text-[11px] text-[#64748B]">Estoque organizado por setor</p>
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

        {/* Botão integrado de Nota Fiscal dentro da Despensa */}
        <button
          type="button"
          onClick={() => setShowReceiptModal(true)}
          className="mt-4 w-full py-2.5 px-4 rounded-2xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-xs flex items-center justify-center gap-2 transition"
        >
          <IconNotaFiscal size={24} />
          Dar entrada rápida via Nota Fiscal
        </button>
      </header>

      <main className="px-5 mt-5 space-y-4">
        {feedbackMsg && (
          <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl text-center">
            {feedbackMsg}
          </p>
        )}

        {/* Cadastro manual rápido na Despensa */}
        <form
          onSubmit={handleAddPantryItem}
          className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-2.5"
        >
          <p className="text-xs font-bold text-[#1E293B]">Adicionar item em casa</p>
          <input
            type="text"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Ex: Feijão Carioca, Leite Integral, Sabonete"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
          />

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setManualCategory(true);
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1E293B] bg-white focus:outline-none focus:border-[#4169E1]"
          >
            {SUPERMARKET_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.emoji} {cat.label} ({cat.storageHint})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="0.1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="Qtd"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
            />
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="rounded-xl border border-slate-200 px-2 py-2 text-sm bg-white font-bold text-[#4169E1]"
            >
              <option value="un">un</option>
              <option value="kg">kg</option>
              <option value="g">g</option>
              <option value="L">L</option>
              <option value="ml">ml</option>
              <option value="pct">pct</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-[#4169E1] text-white font-bold text-sm hover:bg-[#3155C7] transition"
            >
              + Guardar
            </button>
          </div>
        </form>

        {/* Filtro por setor */}
        {pantryItems.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedFilterCat("all")}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
                selectedFilterCat === "all"
                  ? "bg-[#4169E1] text-white"
                  : "bg-white text-[#64748B] border border-slate-200"
              }`}
            >
              Todos ({pantryItems.length})
            </button>
            {SUPERMARKET_CATEGORIES.filter((c) =>
              pantryItems.some((i) => (i.category || "mercearia") === c.id)
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedFilterCat(cat.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
                  selectedFilterCat === cat.id
                    ? "bg-[#4169E1] text-white"
                    : "bg-white text-[#64748B] border border-slate-200"
                }`}
              >
                {cat.emoji} {cat.label}
              </button>
            ))}
          </div>
        )}

        {/* Estoque agrupado por setor com dica de armazenamento */}
        <div className="space-y-4">
          {pantryItems.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-100 text-center text-sm text-[#64748B]">
              Sua despensa está vazia. Adicione itens acima, importe pela Nota Fiscal ou finalize uma
              compra em <strong>Ir às Compras</strong>!
            </div>
          ) : (
            groupedCategories.map(({ category: cat, items: catItems }) => (
              <div key={cat.id} className="space-y-2">
                <div className="px-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#4169E1]">
                      {cat.emoji} {cat.label}
                    </span>
                    <span className="text-[10px] text-[#64748B]">{cat.storageHint}</span>
                  </div>
                </div>

                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#1E293B] truncate">{item.name}</p>
                      <button
                        type="button"
                        onClick={() => {
                          onSendToShoppingList(item.name, item.category);
                          showFeedback(`"${item.name}" enviado para Ir às Compras!`);
                        }}
                        className="text-[11px] font-semibold text-[#4169E1] hover:underline mt-0.5"
                      >
                        + Repor na lista de compras
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustQty(item.id, -1)}
                        className="w-7 h-7 rounded-lg bg-[#EEF3FF] text-[#4169E1] font-extrabold text-sm"
                      >
                        -
                      </button>
                      <span className="px-2 text-xs font-extrabold text-[#1E293B] min-w-[46px] text-center">
                        {item.qty} {item.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQty(item.id, 1)}
                        className="w-7 h-7 rounded-lg bg-[#EEF3FF] text-[#4169E1] font-extrabold text-sm"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => removePantryItem(item.id)}
                        className="text-xs text-slate-400 hover:text-red-500 pl-1"
                        title="Remover"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </main>

      {/* Modal de Nota Fiscal dentro da Despensa */}
      {showReceiptModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3.5 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconNotaFiscal size={28} />
                <h2 className="text-base font-extrabold text-[#4169E1]">Nota Fiscal</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 px-2 py-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#64748B]">
              Tire foto do cupom fiscal ou cole a lista de produtos da nota para guardar tudo de uma
              vez na Despensa:
            </p>

            <button
              type="button"
              onClick={() => receiptFileRef.current?.click()}
              disabled={readingReceipt}
              className="w-full py-2.5 rounded-xl bg-[#EEF3FF] text-[#4169E1] font-bold text-xs flex items-center justify-center gap-2"
            >
              <span>📷</span>
              {readingReceipt ? "Lendo cupom fiscal..." : "Tirar foto / Escolher foto da Nota"}
            </button>
            <input
              ref={receiptFileRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleReceiptPhoto}
              className="hidden"
            />

            <textarea
              rows={4}
              value={receiptText}
              onChange={(e) => {
                setReceiptText(e.target.value);
                parseReceiptLines(e.target.value);
              }}
              placeholder="Ou cole aqui os itens da Nota Fiscal (um por linha)..."
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus:border-[#4169E1]"
            />

            {parsedReceiptItems.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#1E293B]">
                  Itens identificados ({parsedReceiptItems.filter((i) => i.selected).length}):
                </p>
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {parsedReceiptItems.map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center gap-2 p-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() =>
                          setParsedReceiptItems((prev) =>
                            prev.map((p) =>
                              p.id === item.id ? { ...p, selected: !p.selected } : p
                            )
                          )
                        }
                      />
                      <span className="flex-1 truncate font-semibold">{item.name}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleImportSelectedReceiptItems}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs"
                >
                  Guardar selecionados na Despensa
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
