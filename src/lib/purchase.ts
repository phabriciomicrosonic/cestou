import { supabase } from "@/integrations/supabase/client";
import { normalizeName, weightInGrams } from "./calc";

export interface StockLine {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

/** Registra os preços no histórico e dá entrada das quantidades na despensa do usuário. */
export async function stockIn(userId: string, lines: readonly StockLine[], storeName: string) {
  const valid = lines.filter((l) => l.name.trim() && l.quantity > 0);
  if (valid.length === 0) return;

  const priced = valid.filter((l) => l.unit_price > 0);
  if (priced.length > 0) {
    const { error } = await supabase.from("price_history").insert(
      priced.map((l) => ({
        user_id: userId,
        product_name: l.name.trim(),
        normalized_name: normalizeName(l.name),
        price: l.unit_price,
        weight_grams: weightInGrams(l.quantity, l.unit),
        price_per_kg: l.unit === "kg" ? l.unit_price : null,
        store_name: storeName.trim() || null,
      })),
    );
    if (error) throw error;
  }

  const { data: pantry, error: pantryError } = await supabase
    .from("pantry_items")
    .select("id, name, current_quantity");
  if (pantryError) throw pantryError;
  const existing = new Map(pantry.map((p) => [normalizeName(p.name), p]));

  const totals = new Map<string, StockLine>();
  for (const line of valid) {
    const key = normalizeName(line.name);
    const previous = totals.get(key);
    totals.set(key, previous ? { ...previous, quantity: previous.quantity + line.quantity } : line);
  }

  const now = new Date().toISOString();
  const inserts: StockLine[] = [];
  const updates: PromiseLike<{ error: { message: string } | null }>[] = [];
  for (const [key, line] of totals) {
    const found = existing.get(key);
    if (found) {
      updates.push(
        supabase
          .from("pantry_items")
          .update({
            current_quantity: Number(found.current_quantity ?? 0) + line.quantity,
            updated_at: now,
          })
          .eq("id", found.id),
      );
    } else {
      inserts.push(line);
    }
  }
  if (inserts.length > 0) {
    updates.push(
      supabase.from("pantry_items").insert(
        inserts.map((l) => ({
          user_id: userId,
          name: l.name.trim(),
          category: l.category,
          current_quantity: l.quantity,
          unit: l.unit,
        })),
      ),
    );
  }
  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
}

/** Finaliza a compra: histórico + despensa, e então tira os itens comprados da lista. */
export async function finalizePurchase(
  userId: string,
  bought: readonly (StockLine & { id: string })[],
  storeName: string,
) {
  await stockIn(userId, bought, storeName);
  const { error } = await supabase
    .from("list_items")
    .delete()
    .in(
      "id",
      bought.map((b) => b.id),
    );
  if (error) throw error;
}
