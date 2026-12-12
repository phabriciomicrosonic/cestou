import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setActiveListId } from "@/hooks/use-active-list";
import { joinListByCode } from "@/lib/lists.functions";

export function JoinForm({ onJoined }: { onJoined?: () => void }) {
  const queryClient = useQueryClient();
  const join = useServerFn(joinListByCode);
  const [code, setCode] = useState("");
  const mutation = useMutation({
    mutationFn: (value: string) => join({ data: { code: value } }),
    onSuccess: async (result) => {
      if (!result.listId) {
        toast.error("Código não encontrado. Confira e tente de novo.");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      setActiveListId(result.listId);
      toast.success(`Você entrou em “${result.title}”.`);
      setCode("");
      onJoined?.();
    },
    onError: () => {
      toast.error("Não foi possível entrar na lista agora.");
    },
  });
  const clean = code.trim();

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (/^[a-zA-Z0-9]{4,12}$/.test(clean)) mutation.mutate(clean);
        else toast.error("O código tem letras e números, sem espaços.");
      }}
    >
      <Input
        aria-label="Código de convite"
        placeholder="Código de convite"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoCapitalize="characters"
        className="h-12 min-w-0 flex-1 rounded-xl uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
      />
      <Button
        type="submit"
        variant="secondary"
        className="h-12 rounded-xl px-5"
        disabled={!clean || mutation.isPending}
      >
        {mutation.isPending && <Loader2 className="animate-spin" />}
        Entrar
      </Button>
    </form>
  );
}
