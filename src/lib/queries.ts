import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type ShoppingList = Tables<"shopping_lists">;
export type ListItem = Tables<"list_items">;
export type PantryItem = Tables<"pantry_items">;
export type PriceRecord = Pick<
  Tables<"price_history">,
  "normalized_name" | "price" | "recorded_at" | "store_name"
>;

export const listsQuery = queryOptions({
  queryKey: ["lists"],
  queryFn: async (): Promise<ShoppingList[]> => {
    const { data, error } = await supabase
      .from("shopping_lists")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data;
  },
});

export const itemsQuery = (listId: string) =>
  queryOptions({
    queryKey: ["items", listId],
    queryFn: async (): Promise<ListItem[]> => {
      const { data, error } = await supabase
        .from("list_items")
        .select("*")
        .eq("list_id", listId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

export const membersQuery = (listId: string) =>
  queryOptions({
    queryKey: ["members", listId],
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from("list_members")
        .select("id", { count: "exact", head: true })
        .eq("list_id", listId);
      if (error) throw error;
      return count ?? 0;
    },
  });

export const pantryQuery = queryOptions({
  queryKey: ["pantry"],
  queryFn: async (): Promise<PantryItem[]> => {
    const { data, error } = await supabase
      .from("pantry_items")
      .select("*")
      .order("name", { ascending: true });
    if (error) throw error;
    return data;
  },
});

/** Histórico de preços do usuário, mais recente primeiro, agrupado por nome normalizado. */
export const priceHistoryQuery = queryOptions({
  queryKey: ["price-history"],
  queryFn: async (): Promise<Record<string, number[]>> => {
    const { data, error } = await supabase
      .from("price_history")
      .select("normalized_name, price, recorded_at")
      .order("recorded_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    const grouped: Record<string, number[]> = {};
    for (const row of data) {
      (grouped[row.normalized_name] ??= []).push(Number(row.price));
    }
    return grouped;
  },
});
