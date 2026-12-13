import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import { supabase } from "./integrations/supabase/client";
import { LoginScreen } from "./components/LoginScreen";
import { HomeDashboard, type AppTab } from "./components/HomeDashboard";
import { ComprasScreen, type ShoppingItem } from "./components/ComprasScreen";
import { DespensaScreen, type PantryItem } from "./components/DespensaScreen";
import { CardapioScreen } from "./components/CardapioScreen";
import { CustoKgScreen } from "./components/CustoKgScreen";
import { ProfileScreen, type UserProfileData } from "./components/ProfileScreen";
import { AmigosScreen } from "./components/AmigosScreen";
import { CestouLogo, IconHome } from "./components/CestouIcons";
import { ensureUserProfileInDb } from "./lib/usernameService";
import { detectCategoryByName } from "./lib/categories";
import {
  type AppNotification,
  type FriendProfile,
  type SessionMode,
  triggerLocalPushNotification,
} from "./lib/sharedPurchaseService";
import type { User } from "@supabase/supabase-js";

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    return localStorage.getItem("cestou_guest") === "true";
  });
  const [checkingAuth, setCheckingAuth] = useState<boolean>(Boolean(supabase));
  const [activeTab, setActiveTab] = useState<AppTab>("home");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [sharedIntent, setSharedIntent] = useState<{
    friend: FriendProfile;
    mode: SessionMode;
  } | null>(null);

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

  const [pantryItems, setPantryItems] = useState<PantryItem[]>(() => {
    try {
      const saved = localStorage.getItem("cestou_pantry");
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

  useEffect(() => {
    localStorage.setItem("cestou_pantry", JSON.stringify(pantryItems));
  }, [pantryItems]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const syncProfileFromUser = async (u: User | null) => {
    if (!u) return;
    const ensured = await ensureUserProfileInDb(u);
    setProfile(ensured);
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

  // Carrega e escuta notificações em tempo real (solicitações de amizade, convites, compras)
  useEffect(() => {
    if (!user || !supabase) {
      setNotifications([]);
      return;
    }

    const loadNotifs = async () => {
      const { data } = await supabase
        .from("notifications" as any)
        .select("*")
        .eq("recipient_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (data) setNotifications(data as any[]);
    };

    loadNotifs();

    const channel = supabase
      .channel(`user-notifs-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${user.id}`,
        },
        (payload) => {
          const incoming = payload.new as AppNotification;
          setNotifications((prev) => [incoming, ...prev]);
          showToast(incoming.title);
          triggerLocalPushNotification(incoming.title, incoming.body);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const markAllNotificationsRead = async () => {
    if (!user || !supabase) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await supabase
      .from("notifications" as any)
      .update({ read: true })
      .eq("recipient_id", user.id)
      .eq("read", false);
  };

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
    localStorage.removeItem("cestou_pantry");
    localStorage.removeItem("cestou_guest");
    setUser(null);
    setGuestMode(false);
    setItems([]);
    setPantryItems([]);
    setBudget(500);
    setProfile({ username: "usuario", fullName: "Usuário Cestou", avatarUrl: "" });
    setActiveTab("home");
  };

  const handleFinishPurchase = (purchasedItems: ShoppingItem[], totalPaid: number) => {
    setPantryItems((prev) => {
      const updated = [...prev];
      for (const purchased of purchasedItems) {
        const existingIndex = updated.findIndex(
          (p) => p.name.trim().toLowerCase() === purchased.name.trim().toLowerCase()
        );
        if (existingIndex >= 0) {
          updated[existingIndex] = {
            ...updated[existingIndex],
            qty: Number((updated[existingIndex].qty + purchased.qty).toFixed(2)),
            category:
              purchased.category ||
              updated[existingIndex].category ||
              detectCategoryByName(purchased.name),
            updatedAt: new Date().toISOString(),
          };
        } else {
          updated.unshift({
            id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
            name: purchased.name,
            qty: purchased.qty,
            unit: "un",
            category: purchased.category || detectCategoryByName(purchased.name),
            updatedAt: new Date().toISOString(),
          });
        }
      }
      return updated;
    });

    try {
      const rawHist = localStorage.getItem("cestou_history");
      const hist = rawHist ? JSON.parse(rawHist) : [];
      hist.unshift({
        id: Date.now().toString(),
        date: new Date().toISOString(),
        total: totalPaid,
        count: purchasedItems.length,
        items: purchasedItems,
      });
      localStorage.setItem("cestou_history", JSON.stringify(hist.slice(0, 30)));
    } catch {}

    const purchasedIds = new Set(purchasedItems.map((i) => i.id));
    setItems((prev) => prev.filter((i) => !purchasedIds.has(i.id)));

    showToast(`Compra finalizada! ${purchasedItems.length} item(ns) guardado(s) na Despensa.`);
    setActiveTab("despensa");
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const renderMainView = () => {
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

    if (activeTab === "amigos") {
      return (
        <AmigosScreen
          user={user}
          currentUsername={profile.username}
          onStartSharedWithFriend={(friend, mode) => {
            setSharedIntent({ friend, mode });
            setActiveTab("compras");
          }}
          onBackHome={() => setActiveTab("home")}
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
          despensaCount={pantryItems.length}
          unreadNotificationsCount={unreadCount}
          onOpenNotifications={() => {
            setShowNotifDrawer(true);
            markAllNotificationsRead();
          }}
        />
      );
    }

    if (activeTab === "despensa") {
      return (
        <DespensaScreen
          pantryItems={pantryItems}
          onChangePantry={setPantryItems}
          onSendToShoppingList={(prodName, prodCategory) => {
            setItems((prev) => [
              {
                id: Date.now().toString(),
                name: prodName,
                qty: 1,
                price: 0,
                checked: false,
                category: prodCategory || detectCategoryByName(prodName),
              },
              ...prev,
            ]);
          }}
          onBackHome={() => setActiveTab("home")}
        />
      );
    }

    if (activeTab === "compras") {
      return (
        <ComprasScreen
          user={user}
          currentUsername={profile.username}
          budget={budget}
          onChangeBudget={setBudget}
          items={items}
          onChangeItems={setItems}
          onFinishPurchase={handleFinishPurchase}
          initialSharedIntent={sharedIntent}
          onClearSharedIntent={() => setSharedIntent(null)}
          onOpenAmigos={() => setActiveTab("amigos")}
          onBackHome={() => setActiveTab("home")}
        />
      );
    }

    if (activeTab === "custo-kg") {
      return (
        <CustoKgScreen
          onAddProductToList={(prodName, prodPrice) => {
            setItems((prev) => [
              {
                id: Date.now().toString(),
                name: prodName,
                qty: 1,
                price: prodPrice,
                checked: false,
                category: detectCategoryByName(prodName),
              },
              ...prev,
            ]);
          }}
          onBackHome={() => setActiveTab("home")}
        />
      );
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-20">
        <header className="bg-white px-5 py-4 shadow-sm border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={38} />
            <h1 className="text-lg font-bold text-[#4169E1]">Cardápio</h1>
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
          <CardapioScreen
            onBackHome={() => setActiveTab("home")}
            onAddIngredientsToList={(entries) => {
              setItems((prev) => [
                ...entries.map((entry, idx) => ({
                  id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                  name: entry.name,
                  qty: entry.qty,
                  unit: entry.unit,
                  price: 0,
                  checked: false,
                  category: entry.category,
                })),
                ...prev,
              ]);
            }}
          />
        </main>
      </div>
    );
  };

  return (
    <>
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg max-w-xs text-center">
          {toastMessage}
        </div>
      )}

      {/* Gaveta de Notificações */}
      {showNotifDrawer && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-40">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3 shadow-xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#4169E1]">Notificações</h2>
              <button
                type="button"
                onClick={() => setShowNotifDrawer(false)}
                className="text-xs font-bold text-slate-400 px-2 py-1"
              >
                ✕
              </button>
            </div>

            {notifications.length === 0 ? (
              <p className="text-xs text-[#64748B] text-center py-6">
                Nenhuma notificação por enquanto.
              </p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => {
                      setShowNotifDrawer(false);
                      if (n.type === "friend_request" || n.type === "friend_accepted") {
                        setActiveTab("amigos");
                      } else if (n.type === "session_invite") {
                        setActiveTab("compras");
                      }
                    }}
                    className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200 cursor-pointer hover:border-[#4169E1]"
                  >
                    <p className="text-xs font-extrabold text-[#1E293B]">{n.title}</p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {renderMainView()}
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

