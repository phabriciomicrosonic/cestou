import React, { useRef, useState } from "react";
import {
  CestouLogo,
  IconCompraCompartilhada,
  IconCustoKg,
  IconHome,
} from "./CestouIcons";
import { extractProductFromPhoto } from "@/lib/photoOcr";
import {
  SUPERMARKET_CATEGORIES,
  detectCategoryByName,
  getCategoryById,
} from "@/lib/categories";

export interface ShoppingItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  checked: boolean;
  category?: string;
  photoUrl?: string;
}

interface ComprasScreenProps {
  budget: number;
  onChangeBudget: (value: number) => void;
  items: ShoppingItem[];
  onChangeItems: (items: ShoppingItem[]) => void;
  onFinishPurchase: (purchasedItems: ShoppingItem[], totalPaid: number) => void;
  onOpenSharedModal?: () => void;
  onBackHome: () => void;
}

export const ComprasScreen: React.FC<ComprasScreenProps> = ({
  budget,
  onChangeBudget,
  items,
  onChangeItems,
  onFinishPurchase,
  onOpenSharedModal,
  onBackHome,
}) => {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(budget));
  const [name, setName] = useState("");
  const [category, setCategory] = useState("mercearia");
  const [manualCategory, setManualCategory] = useState(false);
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [selectedFilterCat, setSelectedFilterCat] = useState<string>("all");

  // Modal rápido de Custo por Kg dentro de Ir às Compras
  const [showKgModal, setShowKgModal] = useState(false);
  const [kgUnit, setKgUnit] = useState<"g" | "kg" | "ml" | "L">("g");
  const [prodAName, setProdAName] = useState("Opção A");
  const [prodAWeight, setProdAWeight] = useState("");
  const [prodAPrice, setProdAPrice] = useState("");
  const [prodBName, setProdBName] = useState("Opção B");
  const [prodBWeight, setProdBWeight] = useState("");
  const [prodBPrice, setProdBPrice] = useState("");

  // Confirmação de finalizar compra
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const checkedItems = items.filter((i) => i.checked);
  const totalCarrinho = checkedItems.reduce((acc, item) => acc + item.qty * item.price, 0);
  const totalLista = items.reduce((acc, item) => acc + item.qty * item.price, 0);

  const percentual = budget > 0 ? Math.min(100, Math.round((totalCarrinho / budget) * 100)) : 0;
  const estourou = budget > 0 && totalCarrinho > budget;

  const formatMoney = (val: number) =>
    val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const handleNameChange = (value: string) => {
    setName(value);
    if (!manualCategory) {
      setCategory(detectCategoryByName(value));
    }
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(budgetInput.replace(",", "."));
    if (!isNaN(parsed) && parsed >= 0) {
      onChangeBudget(parsed);
    }
    setEditingBudget(false);
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReadingPhoto(true);
    setPhotoNotice(null);

    try {
      const extracted = await extractProductFromPhoto(file);
      setPhotoPreview(extracted.previewUrl);
      if (extracted.name && !name.trim()) {
        setName(extracted.name);
        if (!manualCategory) {
          setCategory(detectCategoryByName(extracted.name));
        }
      }
      if (extracted.price) setPrice(extracted.price);

      if (extracted.name || extracted.price) {
        setPhotoNotice("Dados lidos da foto! Confira nome, corredor e preço antes de incluir.");
      } else {
        setPhotoNotice("Foto anexada! Preencha os dados abaixo.");
      }
    } catch {
      setPhotoNotice("Não foi possível ler o texto da foto, mas você pode preencher manualmente.");
    } finally {
      setReadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedQty = Math.max(0.01, parseFloat(qty.replace(",", ".")) || 1);
    const parsedPrice = Math.max(0, parseFloat(price.replace(",", ".")) || 0);

    const newItem: ShoppingItem = {
      id: Date.now().toString(),
      name: name.trim(),
      qty: parsedQty,
      price: parsedPrice,
      checked: false,
      category,
      photoUrl: photoPreview || undefined,
    };

    onChangeItems([newItem, ...items]);
    setName("");
    setQty("1");
    setPrice("");
    setCategory("mercearia");
    setManualCategory(false);
    setPhotoPreview("");
    setPhotoNotice(null);
  };

  const toggleItem = (id: string) => {
    onChangeItems(
      items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const removeItem = (id: string) => {
    onChangeItems(items.filter((item) => item.id !== id));
  };

  const toBaseFactor = kgUnit === "g" || kgUnit === "ml" ? 1000 : 1;
  const baseLabel = kgUnit === "g" || kgUnit === "kg" ? "kg" : "L";

  const wA = parseFloat(prodAWeight.replace(",", ".")) || 0;
  const pA = parseFloat(prodAPrice.replace(",", ".")) || 0;
  const unitCostA = wA > 0 && pA > 0 ? (pA / wA) * toBaseFactor : 0;

  const wB = parseFloat(prodBWeight.replace(",", ".")) || 0;
  const pB = parseFloat(prodBPrice.replace(",", ".")) || 0;
  const unitCostB = wB > 0 && pB > 0 ? (pB / wB) * toBaseFactor : 0;

  const applyWinnerToForm = (winnerLabel: string, winnerWeight: string, winnerPrice: string) => {
    const fullLabel = `${winnerLabel} (${winnerWeight}${kgUnit})`;
    setName(fullLabel);
    setCategory(detectCategoryByName(fullLabel));
    setPrice(winnerPrice);
    setQty("1");
    setShowKgModal(false);
  };

  const handleConfirmFinish = () => {
    if (checkedItems.length === 0) return;
    onFinishPurchase(checkedItems, totalCarrinho);
    setShowFinishConfirm(false);
  };

  // Agrupamento por corredor do supermercado
  const filteredItems =
    selectedFilterCat === "all"
      ? items
      : items.filter((i) => (i.category || "mercearia") === selectedFilterCat);

  const groupedCategories = SUPERMARKET_CATEGORIES.map((cat) => ({
    category: cat,
    items: filteredItems.filter((i) => (i.category || "mercearia") === cat.id),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-28">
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

        {/* Cartão de Pré-orçamento */}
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

        {/* Atalhos internos: Custo por Kg + Compra em Conjunto */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setShowKgModal(true)}
            className="py-2 px-2.5 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
          >
            <IconCustoKg size={22} />
            Custo por Kg
          </button>

          <button
            type="button"
            onClick={onOpenSharedModal}
            className="py-2 px-2.5 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
          >
            <IconCompraCompartilhada size={22} />
            Compra em Conjunto
          </button>
        </div>
      </header>

      <main className="px-5 mt-5 space-y-4">
        {/* Formulário para incluir produto */}
        <form
          onSubmit={handleAddItem}
          className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#1E293B]">Adicionar item à lista</p>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={readingPhoto}
              className="px-2.5 py-1 rounded-lg bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] text-[11px] font-bold flex items-center gap-1.5 transition disabled:opacity-60"
            >
              <span>📷</span>
              {readingPhoto ? "Lendo foto..." : "Importar por foto"}
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelected}
              className="hidden"
            />
          </div>

          {photoNotice && (
            <p className="text-[11px] text-[#4169E1] bg-[#EEF3FF] px-3 py-1.5 rounded-lg">
              {photoNotice}
            </p>
          )}

          {photoPreview && (
            <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2">
                <img
                  src={photoPreview}
                  alt="Prévia do produto"
                  className="w-10 h-10 rounded-lg object-cover"
                />
                <span className="text-[11px] text-[#64748B]">Foto vinculada ao item</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPhotoPreview("");
                  setPhotoNotice(null);
                }}
                className="text-xs text-red-500 font-bold px-2"
              >
                Remover
              </button>
            </div>
          )}

          <input
            type="text"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Nome do produto (ex: Arroz 5kg, Frango, Leite)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
          />

          {/* Seletor de Corredor / Categoria */}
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
                {cat.emoji} {cat.label}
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

        {/* Filtro rápido por corredor */}
        {items.length > 0 && (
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
              Todos ({items.length})
            </button>
            {SUPERMARKET_CATEGORIES.filter((c) =>
              items.some((i) => (i.category || "mercearia") === c.id)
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

        {/* Lista agrupada por corredor do supermercado */}
        <div className="space-y-4">
          {items.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-100 text-center text-sm text-[#64748B]">
              Sua lista está vazia. Adicione itens acima ou importe por foto!
            </div>
          ) : (
            groupedCategories.map(({ category: cat, items: catItems }) => (
              <div key={cat.id} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-extrabold text-[#4169E1]">
                    {cat.emoji} {cat.label}
                  </span>
                  <span className="text-[10px] text-[#64748B]">
                    {catItems.length} {catItems.length === 1 ? "item" : "itens"}
                  </span>
                </div>

                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className={`bg-white p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      item.checked ? "border-[#4169E1]/40 bg-[#EEF3FF]/40" : "border-slate-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0"
                    >
                      <span
                        className={`w-5 h-5 shrink-0 rounded-md border flex items-center justify-center text-xs font-bold ${
                          item.checked
                            ? "bg-[#4169E1] border-[#4169E1] text-white"
                            : "border-slate-300 text-transparent"
                        }`}
                      >
                        ✓
                      </span>
                      {item.photoUrl && (
                        <img
                          src={item.photoUrl}
                          alt={item.name}
                          className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200"
                        />
                      )}
                      <div className="truncate">
                        <p
                          className={`text-sm font-bold truncate ${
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

                    <div className="flex items-center gap-2 shrink-0">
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
                ))}
              </div>
            ))
          )}
        </div>
      </main>

      {/* Barra flutuante para Finalizar Compra */}
      {checkedItems.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 p-4 z-20 shadow-lg">
          <button
            type="button"
            onClick={() => setShowFinishConfirm(true)}
            className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-sm transition flex items-center justify-between px-5"
          >
            <span>Finalizar compra ({checkedItems.length})</span>
            <span>{formatMoney(totalCarrinho)}</span>
          </button>
        </div>
      )}

      {/* Modal de Confirmação de Finalizar Compra */}
      {showFinishConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-5 z-30">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-[#1E293B]">Finalizar compra?</h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Os <strong>{checkedItems.length} itens marcados</strong> (total de{" "}
              <strong className="text-[#4169E1]">{formatMoney(totalCarrinho)}</strong>) serão
              enviados automaticamente para a sua <strong>Despensa</strong> organizados por
              categoria de armazenamento!
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowFinishConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-[#64748B]"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmFinish}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                Confirmar e enviar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Atalho Rápido: Comparar Custo por Kg / L */}
      {showKgModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-30">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconCustoKg size={28} />
                <h2 className="text-base font-extrabold text-[#4169E1]">Custo por {baseLabel}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowKgModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-1.5 bg-[#F8FAFC] p-1 rounded-xl">
              {(["g", "kg", "ml", "L"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setKgUnit(u)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                    kgUnit === u ? "bg-[#4169E1] text-white" : "text-[#64748B]"
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            <div className="p-3 rounded-2xl border border-slate-200 space-y-2">
              <input
                type="text"
                value={prodAName}
                onChange={(e) => setProdAName(e.target.value)}
                className="w-full text-xs font-bold text-[#1E293B] focus:outline-none"
                placeholder="Nome Opção A"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={prodAWeight}
                  onChange={(e) => setProdAWeight(e.target.value)}
                  placeholder={`Peso/Vol (${kgUnit})`}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  value={prodAPrice}
                  onChange={(e) => setProdAPrice(e.target.value)}
                  placeholder="Preço R$"
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              {unitCostA > 0 && (
                <p className="text-xs font-extrabold text-[#4169E1]">
                  Sai a {formatMoney(unitCostA)} / {baseLabel}
                </p>
              )}
            </div>

            <div className="p-3 rounded-2xl border border-slate-200 space-y-2">
              <input
                type="text"
                value={prodBName}
                onChange={(e) => setProdBName(e.target.value)}
                className="w-full text-xs font-bold text-[#1E293B] focus:outline-none"
                placeholder="Nome Opção B"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={prodBWeight}
                  onChange={(e) => setProdBWeight(e.target.value)}
                  placeholder={`Peso/Vol (${kgUnit})`}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  value={prodBPrice}
                  onChange={(e) => setProdBPrice(e.target.value)}
                  placeholder="Preço R$"
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              {unitCostB > 0 && (
                <p className="text-xs font-extrabold text-[#4169E1]">
                  Sai a {formatMoney(unitCostB)} / {baseLabel}
                </p>
              )}
            </div>

            {unitCostA > 0 && unitCostB > 0 && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <p className="text-xs font-extrabold text-emerald-800">
                  {unitCostA === unitCostB
                    ? "Ambas têm exatamente o mesmo custo!"
                    : unitCostA < unitCostB
                    ? `${prodAName} compensa mais! (Economia de ${formatMoney(
                        unitCostB - unitCostA
                      )}/${baseLabel})`
                    : `${prodBName} compensa mais! (Economia de ${formatMoney(
                        unitCostA - unitCostB
                      )}/${baseLabel})`}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    unitCostA <= unitCostB
                      ? applyWinnerToForm(prodAName, prodAWeight, prodAPrice)
                      : applyWinnerToForm(prodBName, prodBWeight, prodBPrice)
                  }
                  className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Usar o mais barato na lista
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
