import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Loader2, Mail, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { startDemo } from "@/lib/demo.functions";
import { pageHead } from "@/lib/head";

const RETURN_KEY = "cestou:voltar";

function safePath(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : null;
}

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => {
    const r = safePath(s["redirect"]);
    return r ? { redirect: r } : {};
  },
  head: () =>
    pageHead(
      "Entrar — Cestou",
      "Entre no Cestou para organizar a despensa, comprar em conjunto e manter o orçamento no lugar.",
    ),
  component: AuthPage,
});

type Mode = "inicio" | "entrar" | "criar" | "esqueci";

function AuthPage() {
  const search = Route.useSearch();
  const router = useRouter();
  const demo = useServerFn(startDemo);
  const [mode, setMode] = useState<Mode>("inicio");
  const [busy, setBusy] = useState<"google" | "email" | "demo" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const enter = useCallback(() => {
    const target =
      search.redirect ?? safePath(window.sessionStorage.getItem(RETURN_KEY)) ?? "/lista";
    window.sessionStorage.removeItem(RETURN_KEY);
    router.history.replace(target);
  }, [router, search.redirect]);

  // Já conectado (inclusive ao voltar do Google): segue direto para o app.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) enter();
    });
  }, [enter]);

  async function google() {
    setBusy("google");
    if (search.redirect) window.sessionStorage.setItem(RETURN_KEY, search.redirect);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth` },
    });
    if (error) {
      setBusy(null);
      toast.error("Não foi possível entrar com o Google. Tente novamente.");
    }
  }

  async function tryDemo() {
    setBusy("demo");
    try {
      const account = await demo();
      if (!account.ok) throw new Error(account.error);
      const { error } = await supabase.auth.signInWithPassword({
        email: account.email,
        password: account.password,
      });
      if (error) throw error;
      enter();
    } catch (error) {
      console.error(error);
      toast.error("Não foi possível iniciar a demonstração agora.");
      setBusy(null);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy("email");
    setNotice(null);
    try {
      if (mode === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          toast.error(
            error.code === "email_not_confirmed"
              ? "Confirme seu e-mail antes de entrar (veja sua caixa de entrada)."
              : "E-mail ou senha incorretos.",
          );
          return;
        }
        enter();
      } else if (mode === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) {
          toast.error(
            error.code === "weak_password"
              ? "Escolha uma senha mais forte (mínimo de 6 caracteres)."
              : "Não foi possível criar a conta. Confira o e-mail e tente de novo.",
          );
          return;
        }
        if (data.session) enter();
        else setNotice("Enviamos um link de confirmação para o seu e-mail. Abra-o para entrar.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) {
          toast.error("Não foi possível enviar o e-mail agora. Tente novamente.");
          return;
        }
        setNotice("Se este e-mail tiver conta, você receberá um link para criar uma nova senha.");
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10 pt-16">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Logo priority className="size-28 rounded-[1.75rem] shadow-brand" />
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-primary">Cestou</h1>
        <p className="mt-3 max-w-xs text-balance text-base text-muted-foreground">
          Sua despensa organizada, compras em conjunto e orçamento no lugar.
        </p>
      </div>

      {mode === "inicio" ? (
        <div className="mt-10 space-y-3">
          <button
            type="button"
            onClick={google}
            disabled={busy !== null}
            className="flex h-12 w-full items-center justify-center rounded-xl border border-[#747775] bg-[#FFFFFF] pl-3 pr-3 text-sm font-medium text-[#1F1F1F] transition-opacity disabled:opacity-60"
          >
            {busy === "google" ? (
              <Loader2 className="mr-2.5 size-[18px] animate-spin" />
            ) : (
              <svg
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                className="mr-2.5 size-[18px]"
              >
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
            )}
            Entrar com Google
          </button>
          <Button
            variant="outline"
            className="h-12 w-full rounded-xl text-sm"
            disabled={busy !== null}
            onClick={() => setMode("entrar")}
          >
            <Mail /> Entrar com E-mail
          </Button>
          <Button
            variant="ghost"
            className="h-12 w-full rounded-xl text-sm text-primary"
            disabled={busy !== null}
            onClick={tryDemo}
          >
            {busy === "demo" ? <Loader2 className="animate-spin" /> : <Sparkles />}
            Testar modo demonstração
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="surface-card mt-10 space-y-4 p-5">
          <button
            type="button"
            onClick={() => {
              setMode("inicio");
              setNotice(null);
            }}
            className="flex items-center gap-1 text-sm font-semibold text-muted-foreground"
          >
            <ArrowLeft className="size-4" /> Voltar
          </button>
          <h2 className="text-lg font-bold">
            {mode === "entrar"
              ? "Entrar com e-mail"
              : mode === "criar"
                ? "Criar conta"
                : "Recuperar senha"}
          </h2>
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 rounded-xl"
            />
          </div>
          {mode !== "esqueci" && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "criar" ? "new-password" : "current-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 rounded-xl"
              />
            </div>
          )}
          {notice && (
            <p role="status" className="rounded-xl bg-accent p-3 text-sm text-accent-foreground">
              {notice}
            </p>
          )}
          <Button type="submit" className="h-12 w-full rounded-xl" disabled={busy !== null}>
            {busy === "email" && <Loader2 className="animate-spin" />}
            {mode === "entrar" ? "Entrar" : mode === "criar" ? "Criar conta" : "Enviar link"}
          </Button>
          <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-primary">
            {mode === "entrar" ? (
              <>
                <button type="button" onClick={() => setMode("criar")}>
                  Criar conta
                </button>
                <button type="button" onClick={() => setMode("esqueci")}>
                  Esqueci a senha
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setMode("entrar")}>
                Já tenho conta
              </button>
            )}
          </div>
        </form>
      )}
    </main>
  );
}
