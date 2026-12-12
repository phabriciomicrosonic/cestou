import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Nova senha — Cestou", "Crie uma nova senha para a sua conta do Cestou."),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // O link do e-mail abre esta página com uma sessão de recuperação.
  useEffect(() => {
    const fromLink =
      window.location.hash.includes("type=recovery") || window.location.search.includes("code=");
    void supabase.auth.getSession().then(({ data }) => setReady(Boolean(data.session) && fromLink));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("Não foi possível salvar a nova senha. Peça um novo link e tente de novo.");
      return;
    }
    toast.success("Senha atualizada!");
    void navigate({ to: "/lista", replace: true });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <Logo className="mx-auto size-16 rounded-2xl" />
      <h1 className="mt-5 text-center text-2xl font-extrabold">Criar nova senha</h1>
      {ready === false ? (
        <p className="surface-card mt-6 p-5 text-center text-sm text-muted-foreground">
          Este link expirou ou já foi usado. Volte à tela de entrada e peça um novo em “Esqueci a
          senha”.
        </p>
      ) : (
        <form onSubmit={submit} className="surface-card mt-6 space-y-4 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="new-password">Nova senha</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 rounded-xl"
            />
          </div>
          <Button type="submit" className="h-12 w-full rounded-xl" disabled={busy || !ready}>
            {busy && <Loader2 className="animate-spin" />}
            Salvar senha
          </Button>
        </form>
      )}
    </main>
  );
}
