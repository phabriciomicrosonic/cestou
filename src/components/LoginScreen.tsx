import React, { useState } from "react";
import { CestouLogo } from "./CestouIcons";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";

interface LoginScreenProps {
  onContinueOffline: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onContinueOffline }) => {
  const [loading, setLoading] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    if (!supabase || !isSupabaseConfigured) {
      setErrorMsg("Configuração do Supabase não encontrada neste build.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !isSupabaseConfigured) {
      setErrorMsg("Configuração do Supabase não encontrada neste build.");
      return;
    }
    if (!email.trim() || password.length < 6) {
      setErrorMsg("Informe um e-mail válido e uma senha com pelo menos 6 caracteres.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    if (isSignUp) {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setInfoMsg("Conta criada! Verifique seu e-mail se a confirmação estiver ativa ou faça login.");
        setIsSignUp(false);
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg("E-mail ou senha inválidos.");
      }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col justify-center px-6 max-w-md mx-auto py-8">
      <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 text-center">
        <div className="flex justify-center mb-4">
          <CestouLogo size={72} />
        </div>

        <h1 className="text-2xl font-extrabold text-[#4169E1]">Cestou</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Sua lista de compras, despensa e orçamento inteligente
        </p>

        <div className="mt-7 space-y-3">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-[#4169E1] hover:bg-[#3155C7] text-white font-bold text-sm flex items-center justify-center gap-3 shadow-xs transition disabled:opacity-60"
          >
            <svg className="w-5 h-5 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {loading ? "Conectando..." : "Entrar com Google"}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEmailForm(!showEmailForm);
              setErrorMsg(null);
            }}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:border-[#4169E1]/50 text-[#1E293B] font-semibold text-xs transition"
          >
            {showEmailForm ? "Ocultar login com e-mail" : "Entrar ou criar conta com E-mail"}
          </button>

          {showEmailForm && (
            <form onSubmit={handleEmailAuth} className="pt-2 space-y-2.5 text-left">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Seu e-mail"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha (mín. 6 caracteres)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#4169E1]"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#4169E1] text-white font-bold text-xs"
              >
                {isSignUp ? "Criar conta com E-mail" : "Entrar com E-mail"}
              </button>
              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="w-full text-center text-[11px] text-[#4169E1] font-semibold pt-1"
              >
                {isSignUp ? "Já tenho conta — fazer login" : "Não tem senha? Criar conta"}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onContinueOffline}
            className="w-full py-2.5 px-4 rounded-xl bg-[#EEF3FF] hover:bg-[#E0E9FF] text-[#4169E1] font-semibold text-xs transition"
          >
            Continuar sem conta (salvar neste aparelho)
          </button>
        </div>

        {infoMsg && (
          <p className="mt-4 text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
            {infoMsg}
          </p>
        )}

        {errorMsg && (
          <p className="mt-4 text-xs text-red-600 bg-red-50 p-2.5 rounded-lg">
            {errorMsg}
          </p>
        )}
      </div>
    </div>
  );
};
