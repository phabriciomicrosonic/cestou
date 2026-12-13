import React from "react";
import {
  CestouLogo,
  IconHome,
  IconDespensa,
  IconCardapio,
  IconIrAsCompras,
  IconCustoKg,
} from "./CestouIcons";
import { FeedAndCreateScreen } from "./FeedAndCreateScreen";
import type { PantryItem } from "./DespensaScreen";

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
  userId?: string | null;
  userName?: string;
  avatarUrl?: string;
  itensListaCount?: number;
  despensaCount?: number;
  pantryItems?: PantryItem[];
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onAddIngredientsToList?: (
    entries: Array<{ name: string; qty: number; unit: string; category: string }>
  ) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  activeTab,
  onSelectTab,
  userId,
  userName = "Fabricio",
  avatarUrl = "",
  itensListaCount = 0,
  despensaCount = 0,
  pantryItems = [],
  unreadNotificationsCount = 0,
  onOpenNotifications,
  onAddIngredientsToList,
}) => {
  const menuItems: {
    id: AppTab;
    label: string;
    subtitle: string;
    Icon: React.FC<{ size?: number; className?: string }>;
  }[] = [
    {
      id: "home",
      label: "Feed",
      subtitle: "Receitas da comunidade",
      Icon: IconHome,
    },
    {
      id: "despensa",
      label: "Despensa",
      subtitle: `${despensaCount} ${despensaCount === 1 ? "item" : "itens"}`,
      Icon: IconDespensa,
    },
    {
      id: "cardapio",
      label: "Cardápio",
      subtitle: "Rotina & especiais",
      Icon: IconCardapio,
    },
    {
      id: "compras",
      label: "Ir às Compras",
      subtitle: `${itensListaCount} ${itensListaCount === 1 ? "item" : "itens"}`,
      Icon: IconIrAsCompras,
    },
    {
      id: "custo-kg",
      label: "Custo / Kg",
      subtitle: "Comparar preços",
      Icon: IconCustoKg,
    },
  ];

  const initial = (userName || "C").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto px-4 pt-4 md:pt-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Menu lateral no desktop / topo no mobile */}
        <aside className="md:col-span-4 lg:col-span-3 bg-white rounded-3xl border border-slate-100 shadow-2xs p-4 md:sticky md:top-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 min-w-0">
              <CestouLogo size={38} />
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#4169E1] truncate">Cestou</p>
                <p className="text-[11px] text-[#64748B] truncate">Olá, {userName}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenNotifications && (
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  className="relative w-8 h-8 rounded-full bg-[#EEF3FF] text-[#4169E1] flex items-center justify-center text-xs font-bold"
                  title="Notificações"
                >
                  🔔
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => onSelectTab("perfil")}
                className="flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold hover:bg-[#E0E9FF] transition"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={userName}
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#4169E1] text-white flex items-center justify-center text-xs font-extrabold">
                    {initial}
                  </span>
                )}
                <span>Perfil</span>
              </button>
            </div>
          </div>

          <nav className="grid grid-cols-2 md:grid-cols-1 gap-2">
            {menuItems.map(({ id, label, subtitle, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`w-full text-left p-2.5 rounded-2xl border transition flex items-center gap-2.5 ${
                    isActive
                      ? "bg-[#4169E1] border-[#4169E1] text-white shadow-2xs"
                      : "bg-white border-slate-100 text-[#1E293B] hover:border-[#4169E1]/40"
                  }`}
                >
                  <Icon size={20} />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold truncate">{label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        isActive ? "text-blue-100" : "text-[#64748B]"
                      }`}
                    >
                      {subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Feed de receitas ao lado do menu */}
        <section className="md:col-span-8 lg:col-span-9">
          <FeedAndCreateScreen
            userId={userId}
            userName={userName}
            pantryItems={pantryItems}
            onAddIngredientsToList={(entries) => {
              if (onAddIngredientsToList) {
                onAddIngredientsToList(entries);
              }
            }}
          />
        </section>
      </div>

      {/* Barra inferior no mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-2 py-2 flex justify-around items-center z-20">
        {menuItems.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className="flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition"
            >
              <Icon size={20} />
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
