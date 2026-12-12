import { useSuspenseQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { listsQuery } from "@/lib/queries";

// Qual lista está aberta é uma preferência deste aparelho; as listas em si ficam no banco.
const KEY = "cestou:lista-ativa";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => window.localStorage.getItem(KEY);

export function setActiveListId(id: string) {
  window.localStorage.setItem(KEY, id);
  listeners.forEach((l) => l());
}

export function useActiveList() {
  const { data: lists } = useSuspenseQuery(listsQuery);
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const active = lists.find((l) => l.id === stored) ?? lists[0] ?? null;
  return { lists, active };
}
