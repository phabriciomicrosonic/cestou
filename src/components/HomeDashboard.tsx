import React from "react";
import {
  CestouLogo,
  IconHome,
  IconIrAsCompras,
  IconDespensa,
  IconCompraCompartilhada,
  IconCardapio,
  IconCardapioEspecial,
  IconCustoKg,
  IconNotaFiscal,
} from "./CestouIcons";

export type AppTab =
  | "home"
  | "compras"
  | "despensa"
  | "compartilhada"
  | "cardapio"
  | "cardapio-especial"
  | "custo-kg"
  | "nota-fiscal";

interface HomeDashboardProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  totalCarrinho?: number;
  orcamentoLimite?: number;
  itensPendentes?: number;
  itensAcabando?: number;
  userName?: string;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  activeTab,
  onSelectTab,
  totalCarrinho = 0,
  orcamentoLimite = 500,
  itensPendentes = 0,
  itensAcabando = 0,
  userName = "Fabricio",
}) => {
  const percentual =
    orcamentoLimite > 0 ? Math.min(100, Math.round((totalCarrinho / orcamentoLimite) * 100)) : 0;

  const atalhos: { id: AppTab; label: string; sub: string; icon: React.ReactNode }[] = [
    {
      id: "compras",
      label: "Ir às Compras",
      sub: `${itensPendentes} itens na lista`,
      icon: <IconIrAsCompras size={54} />,
    },
    {
      id: "despensa",
      label: "Despensa",
      sub: itensAcabando > 0 ? `${itensAcabando} acabando` : "Estoque em dia",
      icon: <IconDespensa size={54} />,
    },
    {
      id: "compartilhada",
      label: "Compra em Conjunto",
      sub: "Sincronizar ao vivo",
      icon: <IconCompraCompartilhada size={54} />,
    },
    {
      id: "cardapio",
      label: "Cardápio",
      sub: "Rotina semanal/mensal",
      icon: <IconCardapio size={54} />,
    },
    {
      id: "cardapio-especial",
      label: "Cardápio Especial",
      sub: "Receitas + o que falta",
      icon: <IconCardapioEspecial size={54} />,
    },
    {
      id: "custo-kg",
      label: "Custo por Kg",
      sub: "Comparar preços",
      icon: <IconCustoKg size={54} />,
    },
    {
      id: "nota-fiscal",
      label: "Nota Fiscal",
      sub: "Dar entrada rápida",
      icon: <IconNotaFiscal size={54} />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] pb-24 max-w-md mx-auto shadow-sm">
      {/* Cabeçalho com Logomarca Cestou */}
      <header className="bg-white px-5 pt-5 pb-4 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={46} />
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#4169E1] leading-none">
                Cestou
              </h1>
              <p className="text-xs text-[#64748B] mt-1">Olá, {userName}!</p>
            </div>
          </div>

          <button
            onClick={() => onSelectTab("compartilhada")}
            className="px-3 py-1.5 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-semibold hover:bg-blue-100 transition"
          >
            + Convidar
          </button>
        </div>

        {/* Card Resumo do Pré-Orçamento */}
        <div
          onClick={() => onSelectTab("compras")}
          className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-[#4169E1] to-[#2B4EC2] text-white cursor-pointer active:scale-[0.99] transition"
        >
          <div className="flex justify-between items-center text-xs text-blue-100">
            <span>Pré-orçamento da compra atual</span>
            <span>{percentual}% usado</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold">
              R$ {totalCarrinho.toFixed(2).replace(".", ",")}
            </span>
            <span className="text-xs text-blue-100">
              de R$ {orcamentoLimite.toFixed(2).replace(".", ",")}
            </span>
          </div>
          <div className="mt-2.5 w-full h-2 bg-white/25 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                percentual >= 100
                  ? "bg-red-400"
                  : percentual >= 80
                  ? "bg-amber-300"
                  : "bg-emerald-300"
              }`}
              style={{ width: `${percentual}%` }}
            />
          </div>
        </div>
      </header>

      {/* Grade de Funções com os Ícones Oficiais */}
      <main className="px-5 mt-5">
        <h2 className="text-sm font-bold text-[#1E293B] mb-3">O que vamos fazer agora?</h2>

        <div className="grid grid-cols-2 gap-3">
          {atalhos.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs hover:border-[#4169E1]/40 hover:shadow-md transition flex flex-col items-center text-center active:scale-[0.98]"
            >
              {item.icon}
              <span className="mt-2.5 text-sm font-bold text-[#1E293B] leading-tight">
                {item.label}
              </span>
              <span className="mt-0.5 text-[11px] text-[#64748B]">{item.sub}</span>
            </button>
          ))}
        </div>
      </main>

      {/* Barra de Navegação Inferior */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 px-3 py-2 flex justify-around items-center z-40">
        <button
          onClick={() => onSelectTab("home")}
          className={`flex flex-col items-center gap-0.5 ${
            activeTab === "home" ? "opacity-100 scale-105" : "opacity-65"
          } transition`}
        >
          <IconHome size={34} />
          <span className="text-[10px] font-bold text-[#4169E1]">Home</span>
        </button>

        <button
          onClick={() => onSelectTab("compras")}
          className={`flex flex-col items-center gap-0.5 ${
            activeTab === "compras" ? "opacity-100 scale-105" : "opacity-65"
          } transition`}
        >
          <IconIrAsCompras size={34} />
          <span className="text-[10px] font-bold text-[#4169E1]">Compras</span>
        </button>

        <button
          onClick={() => onSelectTab("despensa")}
          className={`flex flex-col items-center gap-0.5 ${
            activeTab === "despensa" ? "opacity-100 scale-105" : "opacity-65"
          } transition`}
        >
          <IconDespensa size={34} />
          <span className="text-[10px] font-bold text-[#4169E1]">Despensa</span>
        </button>

        <button
          onClick={() => onSelectTab("cardapio")}
          className={`flex flex-col items-center gap-0.5 ${
            activeTab === "cardapio" ? "opacity-100 scale-105" : "opacity-65"
          } transition`}
        >
          <IconCardapio size={34} />
          <span className="text-[10px] font-bold text-[#4169E1]">Cardápio</span>
        </button>
      </nav>
    </div>
  );
};