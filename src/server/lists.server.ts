import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Coloca o usuário (já autenticado) na lista do código de convite. */
export async function joinListWithCode(
  userId: string,
  code: string,
): Promise<{ listId: string; title: string } | { listId: null }> {
  const { data: list, error } = await supabaseAdmin
    .from("shopping_lists")
    .select("id, title, owner_id, is_active")
    .eq("share_code", code.toLowerCase())
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar o código.");
  if (!list || list.is_active === false) return { listId: null };
  if (list.owner_id !== userId) {
    const { error: joinError } = await supabaseAdmin
      .from("list_members")
      .upsert(
        { list_id: list.id, user_id: userId },
        { onConflict: "list_id,user_id", ignoreDuplicates: true },
      );
    if (joinError) throw new Error("Não foi possível entrar na lista.");
  }
  return { listId: list.id, title: list.title };
}
