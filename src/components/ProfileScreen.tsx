import React, { useRef, useState } from "react";
import { CestouLogo, IconHome } from "./CestouIcons";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { AdminReceitasScreen } from "./AdminReceitasScreen";
import { isAdminEmail } from "@/lib/admin";

export interface UserProfileData {
  username: string;
  fullName: string;
  avatarUrl: string;
}

interface ProfileScreenProps {
  user: User | null;
  profile: UserProfileData;
  onUpdateProfile: (updated: UserProfileData) => void;
  onBackHome: () => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
}

function resizeAvatarToDataUrl(file: File, maxSize = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  profile,
  onUpdateProfile,
  onBackHome,
  onLogout,
  onAccountDeleted,
}) => {
  const [username, setUsername] = useState(profile.username);
  const [fullName, setFullName] = useState(profile.fullName);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showAdminPanel, setShowAdminPanel] = useState(false);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeAvatarToDataUrl(file);
      setAvatarUrl(resized);
      setProfileFeedback(null);
    } catch {
      setProfileFeedback({ type: "err", text: "Não foi possível processar esta imagem." });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);

    const cleanedUsername = username.trim().replace(/^@+/, "");
    const updated: UserProfileData = {
      username: cleanedUsername || "usuario",
      fullName: fullName.trim() || "Usuário Cestou",
      avatarUrl,
    };

    try {
      if (user && supabase) {
        const { error } = await supabase.auth.updateUser({
          data: {
            username: updated.username,
            full_name: updated.fullName,
            avatar_url: updated.avatarUrl,
          },
        });
        if (error) throw error;
      }

      onUpdateProfile(updated);
      setProfileFeedback({ type: "ok", text: "Perfil atualizado com sucesso!" });
    } catch (err: any) {
      onUpdateProfile(updated);
      setProfileFeedback({
        type: "ok",
        text: "Salvo neste aparelho! (" + (err?.message || "Sincronização pendente") + ")",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!user || !supabase) {
      setPasswordFeedback({
        type: "err",
        text: "Entre com uma conta Google ou E-mail para gerenciar sua senha.",
      });
      return;
    }

    if (newPassword.length < 6) {
      setPasswordFeedback({
        type: "err",
        text: "A nova senha deve ter pelo menos 6 caracteres.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "err",
        text: "A confirmação da senha não confere.",
      });
      return;
    }

    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);

    if (error) {
      setPasswordFeedback({ type: "err", text: error.message });
    } else {
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({ type: "ok", text: "Senha atualizada com sucesso!" });
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== "DELETAR") return;
    setDeleting(true);

    try {
      if (user && supabase) {
        // Tenta chamar função RPC caso configurada no Supabase e encerra sessão
        await supabase.rpc("delete_user" as any).catch(() => null);
        await supabase.auth.signOut();
      }
    } finally {
      setDeleting(false);
      onAccountDeleted();
    }
  };

  const initials = (fullName || username || "C")
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  if (showAdminPanel && isAdminEmail(user?.email)) {
    return (
      <div className="min-h-screen bg-slate-50 pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setShowAdminPanel(false)}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-[#1E293B] transition"
          >
            Voltar ao Perfil
          </button>
        </div>
        <AdminReceitasScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] max-w-md mx-auto pb-24">
      <header className="bg-white px-5 py-4 shadow-sm border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CestouLogo size={38} />
          <h1 className="text-lg font-extrabold text-[#4169E1]">Meu Perfil</h1>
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

      <main className="px-5 mt-5 space-y-5">
        {/* Card de Foto e Dados Pessoais */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs space-y-4"
        >
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Foto de perfil"
                  className="w-24 h-24 rounded-full object-cover border-4 border-[#EEF3FF] shadow-xs"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-[#4169E1] text-white flex items-center justify-center text-2xl font-extrabold border-4 border-[#EEF3FF]">
                  {initials || "C"}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 px-2.5 py-1 rounded-full bg-[#4169E1] text-white text-[11px] font-bold shadow-sm hover:bg-[#3155C7]"
              >
                Alterar foto
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
            </div>

            <p className="text-xs text-[#64748B] mt-2">
              {user?.email ? user.email : "Modo local (sem conta vinculada)"}
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">
                Nome de usuário
              </label>
              <div className="flex items-center rounded-xl border border-slate-200 px-3 py-2 focus-within:border-[#4169E1]">
                <span className="text-sm text-[#64748B] mr-1">@</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="seu.usuario"
                  className="w-full text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">
                Nome completo
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full py-2.5 rounded-xl bg-[#4169E1] hover:bg-[#3155C7] text-white font-bold text-sm transition disabled:opacity-60"
          >
            {savingProfile ? "Salvando..." : "Salvar dados do perfil"}
          </button>

          {profileFeedback && (
            <p
              className={`text-xs p-2.5 rounded-xl text-center font-medium ${
                profileFeedback.type === "ok"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-600"
              }`}
            >
              {profileFeedback.text}
            </p>
          )}
        </form>

        {/* Card Alterar Senha */}
        <form
          onSubmit={handleChangePassword}
          className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs space-y-3"
        >
          <div>
            <h2 className="text-sm font-bold text-[#1E293B]">Alterar senha</h2>
            <p className="text-[11px] text-[#64748B]">
              Defina ou atualize uma senha de acesso para a sua conta
            </p>
          </div>

          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nova senha (mín. 6 caracteres)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirmar nova senha"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
          />

          <button
            type="submit"
            disabled={savingPassword}
            className="w-full py-2.5 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-bold text-xs transition disabled:opacity-60"
          >
            {savingPassword ? "Atualizando senha..." : "Atualizar senha"}
          </button>

          {passwordFeedback && (
            <p
              className={`text-xs p-2.5 rounded-xl text-center font-medium ${
                passwordFeedback.type === "ok"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-600"
              }`}
            >
              {passwordFeedback.text}
            </p>
          )}
        </form>

        {isAdminEmail(user?.email) && (
          <div className="bg-white p-5 rounded-3xl border border-blue-200 shadow-xs space-y-2">
            <p className="text-xs font-bold text-[#1E293B]">Área Administrativa</p>
            <p className="text-[11px] text-[#64748B]">
              Ferramentas internas para avaliar/excluir receitas e colar novas receitas.
            </p>
            <button
              type="button"
              onClick={() => setShowAdminPanel(true)}
              className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs transition"
            >
              Abrir Painel Admin de Receitas
            </button>
          </div>
        )}

        {/* Card Sair e Deletar Conta */}
        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs space-y-3">
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] font-bold text-xs transition"
          >
            {user ? "Sair da conta" : "Ir para tela de Login"}
          </button>

          {!showDeleteBox ? (
            <button
              type="button"
              onClick={() => setShowDeleteBox(true)}
              className="w-full py-2 text-center text-xs font-semibold text-red-600 hover:underline"
            >
              Deletar minha conta
            </button>
          ) : (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-2.5">
              <p className="text-xs font-bold text-red-700">
                Tem certeza que deseja deletar sua conta?
              </p>
              <p className="text-[11px] text-red-600">
                Isso apagará seus dados salvos neste aparelho e desconectará sua conta. Digite{" "}
                <strong>DELETAR</strong> para confirmar:
              </p>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Digite DELETAR"
                className="w-full rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteBox(false);
                    setDeleteConfirmText("");
                  }}
                  className="flex-1 py-2 rounded-xl bg-white text-slate-600 text-xs font-bold border border-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={deleting || deleteConfirmText.trim().toUpperCase() !== "DELETAR"}
                  className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-40"
                >
                  {deleting ? "Deletando..." : "Confirmar exclusão"}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};


