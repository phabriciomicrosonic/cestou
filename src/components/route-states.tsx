import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

export function PagePending() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-primary" role="status">
      <Loader2 className="size-7 animate-spin" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

export function PageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="surface-card mt-6 p-6 text-center">
      <h1 className="text-lg font-bold">Não foi possível carregar</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Verifique sua conexão e tente novamente.
      </p>
      <Button
        className="mt-4 h-11 rounded-xl"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Tentar de novo
      </Button>
    </div>
  );
}

export function PageNotFound() {
  return (
    <div className="surface-card mt-6 p-6 text-center">
      <h1 className="text-lg font-bold">Página não encontrada</h1>
      <Button asChild className="mt-4 h-11 rounded-xl">
        <Link to="/lista">Voltar para a lista</Link>
      </Button>
    </div>
  );
}
