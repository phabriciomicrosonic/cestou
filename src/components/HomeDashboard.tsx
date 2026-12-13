import React from "react";
import {
  CestouLogo,
  IconHome,
  IconDespensa,
  IconCardapio,
  IconIrAsCompras,
  IconCustoKg,
} from "./CestouIcons";

export type AppTab =
  | "home"
  | "perfil"
  | "amigos"
  | "despensa"
  | "cardapio"
  | "compras"
  | "custo-kg";

interface HomeDashboardProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  userName?: string;
  avatarUrl?: string;
  itensListaCount?: number;
  despensaCount?: number;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  activeTab,
  onSelectTab,
  userName = "Fabricio",
  avatarUrl = "",
  itensListaCount = 0,
  despensaCount = 0,
  unreadNotificationsCount = 0,
  onOpenNotifications,
}) => {
  const menuItems: {
    id: AppTab;
    label: string;
    subtitle: string;
    Icon: React.FC<{ size?: number; className?: string }>;
  }[] = [
    {
      id: "despensa",
      label: "Despensa",
      subtitle: `${despensaCount} ${despensaCount === 1 ? "item em casa" : "itens em casa"} • Nota Fiscal`,
      Icon: IconDespensa,
    },
    {
      id: "cardapio",
      label: "Cardápio",
      subtitle: "Rotina & receitas especiais",
      Icon: IconCardapio,
    },
    {
      id: "compras",
      label: "Ir às Compras",
      subtitle: `${itensListaCount} ${itensListaCount === 1 ? "item na lista" : "itens na lista"} • Em conjunto`,
      Icon: IconIrAsCompras,
    },
    {
      id: "custo-kg",
      label: "Custo por Kg",
      subtitle: "Comparar embalagens",
      Icon: IconCustoKg,
    },
  ];

  const initial = (userName || "C").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] pb-24 max-w-md mx-auto">
      <header className="bg-white px-5 pt-6 pb-5 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <CestouLogo size={44} />
            <div className="truncate">
              <h1 className="text-xl font-extrabold tracking-tight text-[#4169E1]">
                Cestou
              </h1>
              <p className="text-xs text-[#64748B] truncate">Olá, {userName}!</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative w-9 h-9 rounded-full bg-[#EEF3FF] text-[#4169E1] flex items-center justify-center text-sm font-bold hover:bg-[#E0E9FF] transition"
              title="Notificações"
            >
              🔔
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectTab("amigos")}
              className="px-2.5 py-1.5 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold hover:bg-[#E0E9FF] transition"
            >
              Amigos
            </button>

            <button
              type="button"
              onClick={() => onSelectTab("perfil")}
              className="flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold hover:bg-[#E0E9FF] transition"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={userName}
                  className="w-6 h-6 rounded-full object-cover border border-white"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-[#4169E1] text-white flex items-center justify-center text-xs font-extrabold">
                  {initial}
                </span>
              )}
              Perfil
            </button>
          </div>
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
                <Icon size={60} />
              </div>
              <span className="text-sm font-bold text-[#1E293B] leading-tight">
                {label}
              </span>
              <span className="text-[11px] text-[#64748B] mt-1 leading-snug">
                {subtitle}
              </span>
            </button>
          ))}
        </div>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 px-2 py-2 flex justify-around items-center z-20">
        {[
          { id: "home" as AppTab, label: "Home", Icon: IconHome },
          { id: "despensa" as AppTab, label: "Despensa", Icon: IconDespensa },
          { id: "cardapio" as AppTab, label: "Cardápio", Icon: IconCardapio },
          { id: "compras" as AppTab, label: "Compras", Icon: IconIrAsCompras },
          { id: "custo-kg" as AppTab, label: "Custo/Kg", Icon: IconCustoKg },
        ].map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className="flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition"
            >
              <Icon
                size={26}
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

