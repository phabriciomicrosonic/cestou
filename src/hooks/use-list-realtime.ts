import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

/**
 * Mantém a lista sincronizada entre participantes: mudanças em itens e na lista chegam
 * pelo banco; remoções são avisadas por um sinal entre os aparelhos (o banco não filtra
 * eventos de exclusão por lista).
 */
export function useListRealtime(listId: string | null) {
  const queryClient = useQueryClient();
  const [live, setLive] = useState(false);
  const signalRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    if (!listId) return;
    const refreshItems = () => {
      void queryClient.invalidateQueries({ queryKey: ["items", listId] });
    };
    const refreshAll = () => {
      refreshItems();
      void queryClient.invalidateQueries({ queryKey: ["lists"] });
      void queryClient.invalidateQueries({ queryKey: ["members", listId] });
    };

    const changes = supabase
      .channel(`itens-${listId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "list_items", filter: `list_id=eq.${listId}` },
        refreshItems,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "list_items", filter: `list_id=eq.${listId}` },
        refreshItems,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "shopping_lists", filter: `id=eq.${listId}` },
        refreshAll,
      )
      .subscribe((status) => setLive(status === "SUBSCRIBED"));

    const signal = supabase
      .channel(`lista:${listId}`)
      .on("broadcast", { event: "mudou" }, refreshAll)
      .subscribe();
    signalRef.current = signal;

    return () => {
      signalRef.current = null;
      setLive(false);
      void supabase.removeChannel(changes);
      void supabase.removeChannel(signal);
    };
  }, [listId, queryClient]);

  /** Avisa os outros participantes para recarregar (usado após remoções). */
  const notify = useCallback(() => {
    void signalRef.current?.send({ type: "broadcast", event: "mudou", payload: {} });
  }, []);

  return { live, notify };
}
