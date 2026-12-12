import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { setActiveListId } from "@/hooks/use-active-list";
import { pageHead } from "@/lib/head";
import { joinListByCode } from "@/lib/lists.functions";

export const Route = createFileRoute("/convite/$code")({
  head: () => pageHead("Convite — Cestou", "Entre em uma lista de compras compartilhada no Cestou."),
  component: InvitePage,
});

function InvitePage() {
  const { code } = Route.useParams();
  const join = useServerFn(joinListByCode);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!/^[a-zA-Z0-9]{4,12}$/.test(code)) {
      setFailed(true);
      return;
    }
    join({ data: { code } })
      .then(async (result) => {
        if (!result.listId) {
          setFailed(true);
          return;
        }
        await queryClient.invalidateQueries({ queryKey: ["lists"] });
        setActiveListId(result.listId);
        toast.success(`Você entrou em “${result.title}”.`);
        void navigate({ to: "/lista", replace: true });
      })
      .catch(() => setFailed(true));
  }, [code, join, navigate, queryClient]);

  return (
    <div className="surface-card mt-6 p-6 text-center">
      {failed ? (
        <>
          <h1 className="text-lg font-bold">Convite inválido</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Este código não existe ou a lista foi encerrada. Peça um novo convite.
          </p>
          <Button asChild className="mt-4 h-11 rounded-xl">
            <Link to="/lista">Ir para minhas listas</Link>
          </Button>
        </>
      ) : (
        <div role="status" className="flex flex-col items-center gap-3 py-4 text-primary">
          <Loader2 className="size-7 animate-spin" />
          <p className="text-sm font-semibold">Entrando na lista…</p>
        </div>
      )}
    </div>
  );
}
