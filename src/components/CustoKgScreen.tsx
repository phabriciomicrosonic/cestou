import React, { useState } from "react";
import { CestouLogo, IconCustoKg, IconHome } from "./CestouIcons";

type MeasureCategory = "weight" | "volume" | "unit";

interface CompareOption {
  id: string;
  label: string;
  amount: string;
  unit: string;
  price: string;
}

interface CustoKgScreenProps {
  onAddProductToList: (name: string, price: number) => void;
  onBackHome: () => void;
}

export const CustoKgScreen: React.FC<CustoKgScreenProps> = ({
  onAddProductToList,
  onBackHome,
}) => {
  const [category, setCategory] = useState<MeasureCategory>("weight");
  const [options, setOptions] = useState<CompareOption[]>([
    { id: "1", label: "Marca A", amount: "", unit: "g", price: "" },
    { id: "2", label: "Marca B", amount: "", unit: "kg", price: "" },
  ]);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  const handleCategoryChange = (newCat: MeasureCategory) => {
    setCategory(newCat);
    const defaultUnit = newCat === "weight" ? "g" : newCat === "volume" ? "ml" : "un";
    setOptions((prev) =>
      prev.map((opt) => ({
        ...opt,
        unit: defaultUnit,
      }))
    );
  };

  const updateOption = (id: string, field: keyof CompareOption, value: string) => {
    setOptions((prev) =>
      prev.map((opt) => (opt.id === id ? { ...opt, [field]: value } : opt))
    );
  };

  const addOption = () => {
    const nextLetter = String.fromCharCode(65 + options.length);
    const defaultUnit = category === "weight" ? "g" : category === "volume" ? "ml" : "un";
    setOptions((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        label: `Marca ${nextLetter}`,
        amount: "",
        unit: defaultUnit,
        price: "",
      },
    ]);
  };

  const removeOption = (id: string) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((opt) => opt.id !== id));
  };

  const clearAll = () => {
    const defaultUnit = category === "weight" ? "g" : category === "volume" ? "ml" : "un";
    setOptions([
      { id: "1", label: "Marca A", amount: "", unit: defaultUnit, price: "" },
      { id: "2", label: "Marca B", amount: "", unit: defaultUnit, price: "" },
    ]);
    setAddedFeedback(null);
  };

  const baseUnitLabel = category === "weight" ? "kg" : category === "volume" ? "L" : "un";

  const calculateNormalizedUnitCost = (opt: CompareOption): number => {
    const rawAmount = parseFloat(opt.amount.replace(",", ".")) || 0;
    const rawPrice = parseFloat(opt.price.replace(",", ".")) || 0;
    if (rawAmount <= 0 || rawPrice <= 0) return 0;

    if (category === "weight") {
      const amountInKg = opt.unit === "g" ? rawAmount / 1000 : rawAmount;
      return rawPrice / amountInKg;
    }
    if (category === "volume") {
      const amountInL = opt.unit === "ml" ? rawAmount / 1000 : rawAmount;
      return rawPrice / amountInL;
    }
    return rawPrice / rawAmount;
  };

  const evaluated = options.map((opt) => ({
    ...opt,
    unitCost: calculateNormalizedUnitCost(opt),
    numericPrice: parseFloat(opt.price.replace(",", ".")) || 0,
  }));

  const validItems = evaluated.filter((item) => item.unitCost > 0);
  const minCost = validItems.length > 0 ? Math.min(...validItems.map((i) => i.unitCost)) : 0;
  const maxCost = validItems.length > 0 ? Math.max(...validItems.map((i) => i.unitCost)) : 0;

  const winner =
    validItems.length >= 2
      ? validItems.find((item) => item.unitCost === minCost) || null
      : null;

  const formatMoney = (val: number) =>
    val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const handleSendWinnerToList = () => {
    if (!winner) return;
    const productName = `${winner.label} (${winner.amount}${winner.unit})`;
    onAddProductToList(productName, winner.numericPrice);
    setAddedFeedback(`"${productName}" adicionado à sua lista de compras!`);
    setTimeout(() => setAddedFeedback(null), 3500);
  };

  const unitChoices =
    category === "weight"
      ? ["g", "kg"]
      : category === "volume"
      ? ["ml", "L"]
      : ["un"];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-24">
      <header className="bg-white px-5 py-4 shadow-sm border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CestouLogo size={38} />
          <div>
            <h1 className="text-lg font-extrabold text-[#4169E1]">Custo por Kg</h1>
            <p className="text-[11px] text-[#64748B]">Compare embalagens e tamanhos</p>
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
      </header>

      <main className="px-5 mt-5 space-y-4">
        {/* Seletor de tipo de medida */}
        <div className="bg-white p-1.5 rounded-2xl border border-slate-100 shadow-xs grid grid-cols-3 gap-1">
          {[
            { id: "weight" as MeasureCategory, label: "Peso (g / kg)" },
            { id: "volume" as MeasureCategory, label: "Líquido (ml / L)" },
            { id: "unit" as MeasureCategory, label: "Unidades (un)" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleCategoryChange(tab.id)}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition ${
                category === tab.id
                  ? "bg-[#4169E1] text-white shadow-xs"
                  : "text-[#64748B] hover:text-[#1E293B]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Cartão de Resultado Vencedor */}
        {winner && (
          <div className="bg-emerald-600 text-white rounded-3xl p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-100">
                Melhor custo-benefício
              </span>
              {maxCost > minCost && (
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">
                  Economia de {Math.round(((maxCost - minCost) / maxCost) * 100)}%
                </span>
              )}
            </div>

            <div>
              <p className="text-lg font-extrabold">
                {winner.label} ({winner.amount}
                {winner.unit})
              </p>
              <p className="text-xs text-emerald-100">
                Sai a <strong>{formatMoney(winner.unitCost)} / {baseUnitLabel}</strong>
                {maxCost > minCost
                  ? ` (até ${formatMoney(maxCost - minCost)} mais barato por ${baseUnitLabel})`
                  : ""}
              </p>
            </div>

            <button
              type="button"
              onClick={handleSendWinnerToList}
              className="w-full py-2.5 rounded-xl bg-white text-emerald-700 font-extrabold text-xs hover:bg-emerald-50 transition"
            >
              + Adicionar "{winner.label}" à lista de compras
            </button>
          </div>
        )}

        {addedFeedback && (
          <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-2xl text-center">
            {addedFeedback}
          </p>
        )}

        {/* Cards das Opções para Comparar */}
        <div className="space-y-3">
          {evaluated.map((opt, index) => {
            const isWinner = winner && opt.id === winner.id;
            return (
              <div
                key={opt.id}
                className={`bg-white p-4 rounded-2xl border transition space-y-3 ${
                  isWinner
                    ? "border-emerald-500 ring-2 ring-emerald-500/20"
                    : "border-slate-100 shadow-xs"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1">
                    <span
                      className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center ${
                        isWinner
                          ? "bg-emerald-600 text-white"
                          : "bg-[#EEF3FF] text-[#4169E1]"
                      }`}
                    >
                      {index + 1}
                    </span>
                    <input
                      type="text"
                      value={opt.label}
                      onChange={(e) => updateOption(opt.id, "label", e.target.value)}
                      placeholder="Nome ou marca"
                      className="text-sm font-bold text-[#1E293B] focus:outline-none w-full"
                    />
                  </div>

                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeOption(opt.id)}
                      className="text-xs text-slate-400 hover:text-red-500 px-1.5"
                      title="Remover opção"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-5">
                    <label className="block text-[10px] font-semibold text-[#64748B] mb-1">
                      Quantidade
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={opt.amount}
                      onChange={(e) => updateOption(opt.id, "amount", e.target.value)}
                      placeholder={category === "weight" ? "Ex: 500" : "Ex: 1"}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
                    />
                  </div>

                  <div className="col-span-3">
                    <label className="block text-[10px] font-semibold text-[#64748B] mb-1">
                      Unidade
                    </label>
                    <select
                      value={opt.unit}
                      onChange={(e) => updateOption(opt.id, "unit", e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-2 py-2 text-sm bg-white font-bold text-[#4169E1] focus:outline-none"
                    >
                      {unitChoices.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-4">
                    <label className="block text-[10px] font-semibold text-[#64748B] mb-1">
                      Preço R$
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={opt.price}
                      onChange={(e) => updateOption(opt.id, "price", e.target.value)}
                      placeholder="0,00"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
                    />
                  </div>
                </div>

                {opt.unitCost > 0 && (
                  <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-[#64748B]">Custo unitário:</span>
                    <span
                      className={`text-sm font-extrabold ${
                        isWinner ? "text-emerald-600" : "text-[#4169E1]"
                      }`}
                    >
                      {formatMoney(opt.unitCost)} / {baseUnitLabel}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Botões de ação */}
        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={addOption}
            className="flex-1 py-2.5 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-xs transition"
          >
            + Adicionar outra embalagem
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-[#64748B] font-bold text-xs hover:bg-slate-50 transition"
          >
            Limpar
          </button>
        </div>
      </main>
    </div>
  );
};
