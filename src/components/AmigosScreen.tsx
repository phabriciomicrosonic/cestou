import React, { useEffect, useState } from "react";
import { CestouLogo, IconHome } from "./CestouIcons";
import {
  type FriendProfile,
  type FriendshipRecord,
  type RelationType,
  listFriendships,
  removeFriendship,
  requestBrowserPushPermission,
  respondFriendRequest,
  searchUserByUsername,
  sendFriendRequest,
  updateFriendshipSettings,
} from "@/lib/sharedPurchaseService";
import type { User } from "@supabase/supabase-js";

interface AmigosScreenProps {
  user: User | null;
  currentUsername: string;
  onStartSharedWithFriend: (friend: FriendProfile, mode: "combined" | "helper") => void;
  onBackHome: () => void;
}

export const AmigosScreen: React.FC<AmigosScreenProps> = ({
  user,
  currentUsername,
  onStartSharedWithFriend,
  onBackHome,
}) => {
  const [searchInput, setSearchInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [foundUser, setFoundUser] = useState<FriendProfile | null>(null);
  const [selectedRelation, setSelectedRelation] = useState<RelationType>("household");
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<string>(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });

  const showMsg = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const refreshFriendships = async () => {
    if (!user) return;
    setLoadingList(true);
    const list = await listFriendships(user.id);
    setFriendships(list);
    setLoadingList(false);
  };

  useEffect(() => {
    refreshFriendships();
  }, [user?.id]);

  const handleEnablePush = async () => {
    const res = await requestBrowserPushPermission();
    setPushStatus(res);
    if (res === "granted") {
      showMsg("Notificações push ativadas! Você será avisado sobre convites e compras.");
    } else if (res === "denied") {
      showMsg("Notificações bloqueadas no navegador. Libere nas configurações do site.");
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    setSearching(true);
    setFoundUser(null);
    const result = await searchUserByUsername(searchInput);
    setSearching(false);
    if (!result) {
      showMsg("Nenhum usuário encontrado com esse @username.");
      return;
    }
    setFoundUser(result);
  };

  const handleSendInvite = async () => {
    if (!user || !foundUser) return;
    const res = await sendFriendRequest({
      requesterId: user.id,
      requesterUsername: currentUsername,
      targetUser: foundUser,
      relationType: selectedRelation,
    });
    showMsg(res.message);
    if (res.ok) {
      setFoundUser(null);
      setSearchInput("");
      refreshFriendships();
    }
  };

  const incomingPending = friendships.filter((f) => f.status === "pending" && f.isIncoming);
  const outgoingPending = friendships.filter((f) => f.status === "pending" && !f.isIncoming);
  const acceptedFriends = friendships.filter((f) => f.status === "accepted");

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-24">
      <header className="bg-white px-5 pt-5 pb-4 rounded-b-3xl shadow-sm border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CestouLogo size={38} />
            <div>
              <h1 className="text-lg font-extrabold text-[#4169E1]">Amigos</h1>
              <p className="text-[11px] text-[#64748B]">Casa compartilhada & parceiros de compra</p>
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

        {/* Banner de ativação de Notificações Push */}
        {pushStatus !== "granted" && pushStatus !== "unsupported" && (
          <div className="mt-4 p-3 rounded-2xl bg-[#EEF3FF] border border-[#4169E1]/20 flex items-center justify-between gap-2">
            <p className="text-[11px] text-[#1E293B] leading-snug">
              Ative as <strong>notificações push</strong> para receber solicitações e convites de
              compra na hora.
            </p>
            <button
              type="button"
              onClick={handleEnablePush}
              className="shrink-0 px-3 py-1.5 rounded-xl bg-[#4169E1] text-white text-[11px] font-bold"
            >
              Ativar Push
            </button>
          </div>
        )}
      </header>

      <main className="px-5 mt-5 space-y-5">
        {feedback && (
          <p className="text-xs font-bold text-[#4169E1] bg-[#EEF3FF] border border-[#4169E1]/20 px-4 py-2.5 rounded-2xl text-center">
            {feedback}
          </p>
        )}

        {!user ? (
          <div className="bg-white p-5 rounded-2xl border border-slate-100 text-center space-y-2">
            <p className="text-sm font-bold text-[#1E293B]">Modo Offline ativo</p>
            <p className="text-xs text-[#64748B]">
              Entre com sua conta Google ou e-mail no Perfil para adicionar amigos por @username e
              fazer compras em conjunto.
            </p>
          </div>
        ) : (
          <>
            {/* Buscar e adicionar amigo por @username */}
            <form
              onSubmit={handleSearch}
              className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-3"
            >
              <p className="text-xs font-bold text-[#1E293B]">Adicionar amigo por @username</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Ex: @levi ou @ricardo"
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="px-4 py-2 rounded-xl bg-[#4169E1] text-white text-xs font-bold disabled:opacity-60"
                >
                  {searching ? "..." : "Buscar"}
                </button>
              </div>

              {foundUser && (
                <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-full bg-[#4169E1] text-white font-extrabold text-sm flex items-center justify-center">
                      {(foundUser.full_name || foundUser.username).charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#1E293B]">{foundUser.full_name}</p>
                      <p className="text-xs text-[#4169E1] font-semibold">@{foundUser.username}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#64748B]">Tipo de vínculo:</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRelation("household")}
                        className={`p-2 rounded-xl border text-left transition ${
                          selectedRelation === "household"
                            ? "border-[#4169E1] bg-[#EEF3FF]"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <p className="text-[11px] font-extrabold text-[#4169E1]">🏠 Moram Juntos</p>
                        <p className="text-[10px] text-[#64748B] mt-0.5">
                          Combina listas e divide o total
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedRelation("helper")}
                        className={`p-2 rounded-xl border text-left transition ${
                          selectedRelation === "helper"
                            ? "border-[#4169E1] bg-[#EEF3FF]"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <p className="text-[11px] font-extrabold text-[#4169E1]">🤝 Ajudante</p>
                        <p className="text-[10px] text-[#64748B] mt-0.5">
                          Ajuda na compra sem misturar listas
                        </p>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSendInvite}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Enviar solicitação para @{foundUser.username}
                  </button>
                </div>
              )}
            </form>

            {/* Solicitações recebidas para aceitar */}
            {incomingPending.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-extrabold text-[#4169E1] px-1">
                  Solicitações recebidas ({incomingPending.length})
                </h2>
                {incomingPending.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white p-3.5 rounded-2xl border border-[#4169E1]/30 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-[#1E293B]">{req.friend.full_name}</p>
                        <p className="text-xs text-[#4169E1] font-semibold">
                          @{req.friend.username} •{" "}
                          {req.relation_type === "household"
                            ? "🏠 Moram Juntos"
                            : "🤝 Parceiro de Compras"}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await respondFriendRequest({
                            friendship: req,
                            currentUserId: user.id,
                            currentUsername,
                            accept: true,
                          });
                          showMsg(`Você e @${req.friend.username} agora são amigos!`);
                          refreshFriendships();
                        }}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                      >
                        Aceitar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await respondFriendRequest({
                            friendship: req,
                            currentUserId: user.id,
                            currentUsername,
                            accept: false,
                          });
                          refreshFriendships();
                        }}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#64748B]"
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Lista de Amigos Aceitos com Gestão Individual */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-extrabold text-[#1E293B] px-1">
                Meus Amigos ({acceptedFriends.length})
              </h2>

              {loadingList ? (
                <p className="text-xs text-[#64748B] px-1">Carregando amigos...</p>
              ) : acceptedFriends.length === 0 ? (
                <div className="bg-white p-5 rounded-2xl border border-slate-100 text-center text-xs text-[#64748B]">
                  Nenhum amigo adicionado ainda. Busque pelo @username acima para enviar uma
                  solicitação!
                </div>
              ) : (
                acceptedFriends.map((f) => {
                  const isHousehold = f.relation_type === "household";
                  return (
                    <div
                      key={f.id}
                      className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-full bg-[#EEF3FF] text-[#4169E1] font-extrabold text-sm flex items-center justify-center">
                            {(f.friend.full_name || f.friend.username).charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <p className="text-sm font-bold text-[#1E293B]">{f.friend.full_name}</p>
                            <p className="text-xs text-[#64748B]">@{f.friend.username}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            await removeFriendship(f.id);
                            refreshFriendships();
                          }}
                          className="text-xs text-slate-400 hover:text-red-500 px-1.5"
                          title="Remover amigo"
                        >
                          ✕
                        </button>
                      </div>

                      {/* Gestão individual do vínculo */}
                      <div className="grid grid-cols-2 gap-1.5 bg-[#F8FAFC] p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateFriendshipSettings(f.id, "household");
                            refreshFriendships();
                          }}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                            isHousehold ? "bg-[#4169E1] text-white" : "text-[#64748B]"
                          }`}
                        >
                          🏠 Moram Juntos
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await updateFriendshipSettings(f.id, "helper");
                            refreshFriendships();
                          }}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                            !isHousehold ? "bg-[#4169E1] text-white" : "text-[#64748B]"
                          }`}
                        >
                          🤝 Ajudante
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onStartSharedWithFriend(
                            f.friend,
                            isHousehold ? "combined" : "helper"
                          )
                        }
                        className="w-full py-2 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] text-xs font-extrabold transition"
                      >
                        {isHousehold
                          ? `Iniciar Compra Combinada com @${f.friend.username}`
                          : `Chamar @${f.friend.username} para ajudar nas compras`}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {outgoingPending.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[#64748B] px-1">
                  Aguardando aceitação ({outgoingPending.length}):
                </p>
                {outgoingPending.map((out) => (
                  <div
                    key={out.id}
                    className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-100 flex items-center justify-between text-xs"
                  >
                    <span>
                      <strong>@{out.friend.username}</strong> ({out.friend.full_name})
                    </span>
                    <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                      Pendente
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

