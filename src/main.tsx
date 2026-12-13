import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import { supabase } from "./integrations/supabase/client";
import { LoginScreen } from "./components/LoginScreen";
import { HomeDashboard, type AppTab } from "./components/HomeDashboard";
import { ComprasScreen, type ShoppingItem } from "./components/ComprasScreen";
import { ProfileScreen, type UserProfileData } from "./components/ProfileScreen";
import { CestouLogo, IconHome } from "./components/CestouIcons";
import type { User } from "@supabase/supabase-js";

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    return localStorage.getItem("cestou_guest") === "true";
  });
  const [checkingAuth, setCheckingAuth] = useState<boolean>(Boolean(supabase));
  const [activeTab, setActiveTab] = useState<AppTab>("home");

  const [profile, setProfile] = useState<UserProfileData>(() => {
    try {
      const saved = localStorage.getItem("cestou_profile");
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      username: "fabricio",
      fullName: "Fabricio",
      avatarUrl: "",
    };
  });

  const [budget, setBudget] = useState<number>(() => {
    const saved = localStorage.getItem("cestou_budget");
    return saved ? parseFloat(saved) : 500;
  });

  const [items, setItems] = useState<ShoppingItem[]>(() => {
    try {
      const saved = localStorage.getItem("cestou_items");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("cestou_profile", JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    localStorage.setItem("cestou_budget", String(budget));
  }, [budget]);

  useEffect(() => {
    localStorage.setItem("cestou_items", JSON.stringify(items));
  }, [items]);

  const syncProfileFromUser = (u: User | null) => {
    if (!u) return;
    const meta = u.user_metadata || {};
    setProfile((prev) => ({
      username:
        meta.username ||
        prev.username ||
        u.email?.split("@")[0] ||
        "usuario",
      fullName:
        meta.full_name ||
        meta.name ||
        prev.fullName ||
        u.email?.split("@")[0] ||
        "Usuário Cestou",
      avatarUrl: meta.avatar_url || meta.picture || prev.avatarUrl || "",
    }));
  };

  useEffect(() => {
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      syncProfileFromUser(currentUser);
      setCheckingAuth(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      syncProfileFromUser(currentUser);
      if (currentUser) {
        setGuestMode(false);
        localStorage.removeItem("cestou_guest");
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3">
        <CestouLogo size={64} />
        <p className="text-sm font-semibold text-[#4169E1]">Carregando Cestou...</p>
      </div>
    );
  }

  if (!user && !guestMode) {
    return (
      <LoginScreen
        onContinueOffline={() => {
          localStorage.setItem("cestou_guest", "true");
          setGuestMode(true);
        }}
      />
    );
  }

  const firstName =
    profile.fullName?.trim().split(" ")[0] ||
    profile.username ||
    "Fabricio";

  const handleLogout = async () => {
    if (user && supabase) {
      await supabase.auth.signOut();
      setUser(null);
    }
    localStorage.removeItem("cestou_guest");
    setGuestMode(false);
    setActiveTab("home");
  };

  const handleAccountDeleted = () => {
    localStorage.removeItem("cestou_profile");
    localStorage.removeItem("cestou_budget");
    localStorage.removeItem("cestou_items");
    localStorage.removeItem("cestou_guest");
    setUser(null);
    setGuestMode(false);
    setItems([]);
    setBudget(500);
    setProfile({ username: "usuario", fullName: "Usuário Cestou", avatarUrl: "" });
    setActiveTab("home");
  };

  if (activeTab === "perfil") {
    return (
      <ProfileScreen
        user={user}
        profile={profile}
        onUpdateProfile={setProfile}
        onBackHome={() => setActiveTab("home")}
        onLogout={handleLogout}
        onAccountDeleted={handleAccountDeleted}
      />
    );
  }

  if (activeTab === "home") {
    return (
      <HomeDashboard
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        userName={firstName}
        avatarUrl={profile.avatarUrl}
        itensListaCount={items.length}
      />
    );
  }

  if (activeTab === "compras") {
    return (
      <ComprasScreen
        budget={budget}
        onChangeBudget={setBudget}
        items={items}
        onChangeItems={setItems}
        onBackHome={() => setActiveTab("home")}
      />
    );
  }

  const titulos: Record<AppTab, string> = {
    home: "Home",
    perfil: "Meu Perfil",
    compras: "Ir às Compras",
    despensa: "Despensa",
    compartilhada: "Compra em Conjunto",
    cardapio: "Cardápio",
    "cardapio-especial": "Cardápio Especial",
    "custo-kg": "Custo por Kg",
    "nota-fiscal": "Nota Fiscal",
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-20">
      <header className="bg-white px-5 py-4 shadow-sm border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CestouLogo size={38} />
          <h1 className="text-lg font-bold text-[#4169E1]">{titulos[activeTab]}</h1>
        </div>
        <button
          onClick={() => setActiveTab("home")}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EEF3FF] text-[#4169E1] text-xs font-bold"
        >
          <IconHome size={20} />
          Voltar
        </button>
      </header>

      <main className="p-6 text-center mt-10">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs">
          <p className="text-base font-bold text-[#1E293B]">{titulos[activeTab]}</p>
          <p className="text-sm text-[#64748B] mt-2">
            Tela pronta para construirmos esta função passo a passo!
          </p>
          <button
            onClick={() => setActiveTab("home")}
            className="mt-5 w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-sm font-bold"
          >
            Voltar para a Tela Inicial
          </button>
        </div>
      </main>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
