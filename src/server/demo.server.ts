import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizeName } from "./calc";

function randomToken(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** Cria uma conta de teste só para este visitante, já com uma lista, despensa e histórico de exemplo. */
export async function createDemoAccount(): Promise<
  { ok: true; email: string; password: string } | { ok: false; error: string }
> {
  const email = `demo-${randomToken(6)}@demo.cestou.app`;
  const password = randomToken(18);
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Visitante Demo", demo: true },
  });
  if (error || !data.user) {
    console.error("[demo] createUser", error);
    return { ok: false, error: "Não foi possível iniciar a demonstração agora." };
  }
  const userId = data.user.id;

  await supabaseAdmin
    .from("profiles")
    .upsert({ id: userId, email, full_name: "Visitante Demo" });

  const { data: list, error: listError } = await supabaseAdmin
    .from("shopping_lists")
    .insert({ owner_id: userId, title: "Compras da semana", budget_limit: 250 })
    .select("id")
    .single();
  if (listError || !list) {
    console.error("[demo] list", listError);
    return { ok: true, email, password };
  }

  const items: [string, string, number, string][] = [
    ["Arroz 5 kg", "Mercearia", 1, "un"],
    ["Feijão carioca 1 kg", "Mercearia", 2, "un"],
    ["Leite integral 1 L", "Laticínios", 6, "un"],
    ["Café 500 g", "Mercearia", 1, "un"],
    ["Banana prata", "Hortifruti", 1.5, "kg"],
    ["Tomate", "Hortifruti", 1, "kg"],
    ["Peito de frango", "Carnes", 1, "kg"],
    ["Pão de forma", "Padaria", 1, "un"],
    ["Detergente", "Limpeza", 2, "un"],
  ];
  const history: [string, number[]][] = [
    ["Arroz 5 kg", [27.9, 26.5, 28.9]],
    ["Feijão carioca 1 kg", [8.49, 7.99]],
    ["Leite integral 1 L", [5.29, 4.99, 5.49]],
    ["Café 500 g", [18.9, 17.5]],
    ["Banana prata", [6.99, 5.99]],
    ["Tomate", [8.99, 7.49]],
    ["Peito de frango", [19.9, 21.9]],
    ["Pão de forma", [8.9]],
    ["Detergente", [2.79, 2.49]],
  ];
  const pantry: [string, string, number, number, string][] = [
    ["Açúcar 1 kg", "Mercearia", 2, 1, "un"],
    ["Óleo de soja", "Mercearia", 1, 1, "un"],
    ["Macarrão espaguete", "Mercearia", 3, 2, "un"],
    ["Ovos", "Geral", 0.5, 1, "dz"],
    ["Papel higiênico", "Higiene", 2, 4, "un"],
    ["Sabão em pó", "Limpeza", 1, 1, "un"],
    ["Manteiga", "Laticínios", 2, 1, "un"],
  ];

  const results = await Promise.all([
    supabaseAdmin.from("list_items").insert(
      items.map(([name, category, quantity, unit]) => ({
        list_id: list.id,
        name,
        category,
        quantity,
        unit,
        added_by: userId,
      })),
    ),
    supabaseAdmin.from("price_history").insert(
      history.flatMap(([name, prices]) =>
        prices.map((price, i) => ({
          user_id: userId,
          product_name: name,
          normalized_name: normalizeName(name),
          price,
          store_name: "Mercado do Bairro",
          recorded_at: daysAgo(7 * (i + 1)),
        })),
      ),
    ),
    supabaseAdmin.from("pantry_items").insert(
      pantry.map(([name, category, current_quantity, min_quantity, unit]) => ({
        user_id: userId,
        name,
        category,
        current_quantity,
        min_quantity,
        unit,
      })),
    ),
  ]);
  for (const r of results) if (r.error) console.error("[demo] seed", r.error);

  return { ok: true, email, password };
}
