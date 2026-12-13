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
  | "perfil"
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
  userName?: string;
  avatarUrl?: string;
  itensListaCount?: number;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  activeTab,
  onSelectTab,
  userName = "Fabricio",
  avatarUrl = "",
  itensListaCount = 0,
}) => {
  const menuItems: {
    id: AppTab;
    label: string;
    subtitle: string;
    Icon: React.FC<{ size?: number; className?: string }>;
  }[] = [
    {
      id: "compras",
      label: "Ir às Compras",
      subtitle: `${itensListaCount} ${itensListaCount === 1 ? "item na lista" : "itens na lista"}`,
      Icon: IconIrAsCompras,
    },
    {
      id: "despensa",
      label: "Despensa",
      subtitle: "Estoque em dia",
      Icon: IconDespensa,
    },
    {
      id: "compartilhada",
      label: "Compra em Conjunto",
      subtitle: "Sincronizar ao vivo",
      Icon: IconCompraCompartilhada,
    },
    {
      id: "cardapio",
      label: "Cardápio",
      subtitle: "Rotina semanal/mensal",
      Icon: IconCardapio,
    },
    {
      id: "cardapio-especial",
      label: "Cardápio Especial",
      subtitle: "Receitas + o que falta",
      Icon: IconCardapioEspecial,
    },
    {
      id: "custo-kg",
      label: "Custo por Kg",
      subtitle: "Comparar preços",
      Icon: IconCustoKg,
    },
    {
      id: "nota-fiscal",
      label: "Nota Fiscal",
      subtitle: "Dar entrada rápida",
      Icon: IconNotaFiscal,
    },
  ];

  const initial = (userName || "C").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] pb-24 max-w-md mx-auto">
      <header className="bg-white px-5 pt-6 pb-5 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={46} />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#4169E1]">
                Cestou
              </h1>
              <p className="text-xs text-[#64748B]">Olá, {userName}!</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab("perfil")}
            className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold hover:bg-[#E0E9FF] transition"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={userName}
                className="w-7 h-7 rounded-full object-cover border border-white"
              />
            ) : (
              <span className="w-7 h-7 rounded-full bg-[#4169E1] text-white flex items-center justify-center text-xs font-extrabold">
                {initial}
              </span>
            )}
            Meu Perfil
          </button>
        </div>
      </header>

      <main className="px-5 mt-6">
        <h2 className="text-sm font-bold text-[#1E293B] mb-3.5">
          O que vamos fazer agora?
        </h2>

        <div className="grid grid-cols-2 gap-3.5">
          {menuItems.map(({ id, label, subtitle, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs hover:border-[#4169E1]/40 hover:shadow-md active:scale-[0.98] transition-all flex flex-col items-center text-center"
            >
              <div className="mb-2.5">
                <Icon size={56} />
              </div>
              <span className="text-sm font-bold text-[#1E293B] leading-tight">
                {label}
              </span>
              <span className="text-[11px] text-[#64748B] mt-1">{subtitle}</span>
            </button>
          ))}
        </div>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 px-3 py-2 flex justify-around items-center z-20">
        {[
          { id: "home" as AppTab, label: "Home", Icon: IconHome },
          { id: "compras" as AppTab, label: "Compras", Icon: IconIrAsCompras },
          { id: "despensa" as AppTab, label: "Despensa", Icon: IconDespensa },
          { id: "cardapio" as AppTab, label: "Cardápio", Icon: IconCardapio },
        ].map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className="flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl transition"
            >
              <Icon
                size={28}
                className={isActive ? "ring-2 ring-[#4169E1] rounded-full" : "opacity-80"}
              />
              <span
                className={`text-[10px] font-bold ${
                  isActive ? "text-[#4169E1]" : "text-[#64748B]"
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
