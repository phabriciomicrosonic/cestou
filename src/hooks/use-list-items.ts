import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import type { ListItem } from "@/lib/queries";

export interface NewItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
}

/** Ações sobre os itens de uma lista, com resposta imediata na tela. */
export function useItemMutations(listId: string, userId: string, notify: () => void) {
  const queryClient = useQueryClient();
  const key = ["items", listId];
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const setLocal = (updater: (items: ListItem[]) => ListItem[]) =>
    queryClient.setQueryData<ListItem[]>(key, (old) => (old ? updater(old) : old));
  const failed = () => {
    toast.error("Não foi possível salvar. Tente novamente.");
  };

  const add = useMutation({
    mutationFn: async (item: NewItem) => {
      const { error } = await supabase
        .from("list_items")
        .insert({ ...item, list_id: listId, added_by: userId });
      if (error) throw error;
    },
    onError: failed,
    onSettled: refresh,
  });

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TablesUpdate<"list_items"> }) => {
      const { error } = await supabase.from("list_items").update(patch).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: key });
      setLocal((items) => items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    },
    onError: failed,
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("list_items").delete().eq("id", id);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      setLocal((items) => items.filter((i) => i.id !== id));
    },
    onError: failed,
    onSettled: () => {
      notify();
      return refresh();
    },
  });

  return { add, update, remove };
}
