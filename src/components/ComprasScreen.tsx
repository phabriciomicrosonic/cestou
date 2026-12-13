import React, { useState } from "react";
import { CestouLogo, IconHome } from "./CestouIcons";

export interface ShoppingItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  checked: boolean;
}

interface ComprasScreenProps {
  budget: number;
  onChangeBudget: (value: number) => void;
  items: ShoppingItem[];
  onChangeItems: (items: ShoppingItem[]) => void;
  onBackHome: () => void;
}

export const ComprasScreen: React.FC<ComprasScreenProps> = ({
  budget,
  onChangeBudget,
  items,
  onChangeItems,
  onBackHome,
}) => {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(budget));
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");

  const totalCarrinho = items
    .filter((i) => i.checked)
    .reduce((acc, item) => acc + item.qty * item.price, 0);

  const totalLista = items.reduce((acc, item) => acc + item.qty * item.price, 0);

  const percentual = budget > 0 ? Math.min(100, Math.round((totalCarrinho / budget) * 100)) : 0;
  const estourou = budget > 0 && totalCarrinho > budget;

  const formatMoney = (val: number) =>
    val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(budgetInput.replace(",", "."));
    if (!isNaN(parsed) && parsed >= 0) {
      onChangeBudget(parsed);
    }
    setEditingBudget(false);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedQty = Math.max(1, parseFloat(qty.replace(",", ".")) || 1);
    const parsedPrice = Math.max(0, parseFloat(price.replace(",", ".")) || 0);

    const newItem: ShoppingItem = {
      id: Date.now().toString(),
      name: name.trim(),
      qty: parsedQty,
      price: parsedPrice,
      checked: false,
    };

    onChangeItems([newItem, ...items]);
    setName("");
    setQty("1");
    setPrice("");
  };

  const toggleItem = (id: string) => {
    onChangeItems(
      items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const removeItem = (id: string) => {
    onChangeItems(items.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-24">
      <header className="bg-white px-5 pt-5 pb-5 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={38} />
            <h1 className="text-lg font-extrabold text-[#4169E1]">Ir às Compras</h1>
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

        <div
          className={`mt-4 rounded-2xl p-4 text-white shadow-sm transition-colors ${
            estourou ? "bg-red-600" : "bg-[#4169E1]"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-blue-100">
            <span>Pré-orçamento no carrinho</span>
            <button
              type="button"
              onClick={() => {
                setBudgetInput(String(budget));
                setEditingBudget(!editingBudget);
              }}
              className="underline font-semibold text-white"
            >
              {editingBudget ? "Cancelar" : "Definir limite"}
            </button>
          </div>

          {editingBudget ? (
            <form onSubmit={handleSaveBudget} className="mt-2 flex gap-2">
              <input
                type="number"
                step="0.01"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="w-full rounded-xl px-3 py-1.5 text-sm text-[#1E293B] bg-white font-bold"
                placeholder="Ex: 500.00"
                autoFocus
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-white text-[#4169E1] font-bold text-xs"
              >
                Salvar
              </button>
            </form>
          ) : (
            <>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold">{formatMoney(totalCarrinho)}</span>
                <span className="text-xs text-blue-100">
                  de {formatMoney(budget)} ({percentual}%)
                </span>
              </div>

              <div className="mt-3 h-2 w-full rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: `${percentual}%` }}
                />
              </div>

              <div className="mt-2 flex justify-between text-[11px] text-blue-100">
                <span>
                  {estourou
                    ? `Passou ${formatMoney(totalCarrinho - budget)} do limite`
                    : `Restam ${formatMoney(Math.max(0, budget - totalCarrinho))}`}
                </span>
                <span>Total previsto: {formatMoney(totalLista)}</span>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="px-5 mt-5 space-y-4">
        <form
          onSubmit={handleAddItem}
          className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-2.5"
        >
          <p className="text-xs font-bold text-[#1E293B]">Adicionar item à lista</p>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome do produto (ex: Arroz 5kg)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="0.01"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="Qtd"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
            />
            <input
              type="number"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Preço R$"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#4169E1] text-white font-bold text-sm hover:bg-[#3155C7] transition"
            >
              + Incluir
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {items.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-100 text-center text-sm text-[#64748B]">
              Sua lista está vazia. Adicione os primeiros itens acima!
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className={`bg-white p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                  item.checked ? "border-[#4169E1]/40 bg-[#EEF3FF]/40" : "border-slate-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="flex items-center gap-3 text-left flex-1"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center text-xs font-bold ${
                      item.checked
                        ? "bg-[#4169E1] border-[#4169E1] text-white"
                        : "border-slate-300 text-transparent"
                    }`}
                  >
                    ✓
                  </span>
                  <div>
                    <p
                      className={`text-sm font-bold ${
                        item.checked ? "line-through text-[#64748B]" : "text-[#1E293B]"
                      }`}
                    >
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {item.qty}x {formatMoney(item.price)}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-extrabold text-[#4169E1]">
                    {formatMoney(item.qty * item.price)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="text-xs text-slate-400 hover:text-red-500 px-1.5 py-1"
                    title="Remover"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
};
