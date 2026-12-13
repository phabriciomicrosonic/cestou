import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CestouLogo, IconHome } from "./CestouIcons";
import { detectCategoryByName } from "@/lib/categories";
import type { PantryItem } from "./DespensaScreen";

export interface RecipeIngredient {
  name: string;
  qty?: number;
  unit?: string;
  category?: string;
}

export interface RecipeRecord {
  id: string;
  user_id?: string | null;
  title: string;
  meal_type?: string | null;
  prep_time_minutes?: number | null;
  servings?: number | null;
  ingredients?: RecipeIngredient[] | string | null;
  instructions?: string | null;
  source_book?: string | null;
  author_name?: string | null;
  is_public?: boolean;
  image_url?: string | null;
  is_special_occasion?: boolean;
  occasion_label?: string | null;
}

interface MealPlanRow {
  id: string;
  user_id: string;
  week_start: string;
  day_of_week: number;
  meal_slot: "cafe" | "almoco" | "lanche" | "jantar";
  recipe_id: string | null;
  custom_title: string | null;
  completed: boolean;
}

interface CardapioScreenProps {
  pantryItems?: PantryItem[];
  onBackHome: () => void;
  onAddIngredientsToList: (
    entries: Array<{ name: string; qty: number; unit: string; category: string }>
  ) => void;
}

const DAYS_OF_WEEK = [
  { idx: 1, short: "Seg", label: "Segunda" },
  { idx: 2, short: "Ter", label: "Terça" },
  { idx: 3, short: "Qua", label: "Quarta" },
  { idx: 4, short: "Qui", label: "Quinta" },
  { idx: 5, short: "Sex", label: "Sexta" },
  { idx: 6, short: "Sáb", label: "Sábado" },
  { idx: 0, short: "Dom", label: "Domingo" },
];

const MEAL_SLOTS: Array<{ id: MealPlanRow["meal_slot"]; label: string }> = [
  { id: "cafe", label: "Café da Manhã" },
  { id: "almoco", label: "Almoço" },
  { id: "lanche", label: "Lanche" },
  { id: "jantar", label: "Jantar" },
];

function getWeekStartIso(offsetWeeks = 0): string {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday + offsetWeeks * 7);
  return monday.toISOString().slice(0, 10);
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function normalizeIngredients(raw: RecipeRecord["ingredients"]): RecipeIngredient[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => ({
        name: String(item?.name ?? "").trim(),
        qty: typeof item?.qty === "number" && !Number.isNaN(item.qty) ? item.qty : 1,
        unit: String(item?.unit ?? "un").trim() || "un",
        category:
          String(item?.category ?? "").trim() ||
          detectCategoryByName(String(item?.name ?? "")),
      }))
      .filter((i) => i.name.length > 0);
  }
  if (typeof raw === "string") {
    return raw
      .split(/\n|,|;/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((name) => ({
        name,
        qty: 1,
        unit: "un",
        category: detectCategoryByName(name),
      }));
  }
  return [];
}

export const CardapioScreen: React.FC<CardapioScreenProps> = ({
  pantryItems = [],
  onBackHome,
  onAddIngredientsToList,
}) => {
  const [subTab, setSubTab] = useState<"rotina" | "especial" | "acervo">("rotina");
  const [routineScope, setRoutineScope] = useState<"semanal" | "mensal">("semanal");
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number>(() => new Date().getDay());

  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [mealPlans, setMealPlans] = useState<MealPlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Receita aberta sob clique (modal/gaveta de detalhe + cruzamento despensa)
  const [openedRecipe, setOpenedRecipe] = useState<RecipeRecord | null>(null);
  const [portionMultiplier, setPortionMultiplier] = useState<number>(1);
  const [checkedMissing, setCheckedMissing] = useState<Record<number, boolean>>({});

  // Filtro da aba Acervo
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Modal de adicionar refeição à rotina
  const [addingSlot, setAddingSlot] = useState<{
    day: number;
    slot: MealPlanRow["meal_slot"];
  } | null>(null);
  const [planRecipeId, setPlanRecipeId] = useState("");
  const [planCustomTitle, setPlanCustomTitle] = useState("");

  // Cadastro rápido de Cardápio Especial (Ocasiões)
  const [showSpecialForm, setShowSpecialForm] = useState(false);
  const [specialTitle, setSpecialTitle] = useState("");
  const [specialOccasion, setSpecialOccasion] = useState("Almoço de Domingo");
  const [specialServings, setSpecialServings] = useState(4);
  const [specialIngredientsText, setSpecialIngredientsText] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [savingSpecial, setSavingSpecial] = useState(false);

  const currentWeekStart = useMemo(() => getWeekStartIso(weekOffset), [weekOffset]);

  const loadAll = async () => {
    setLoading(true);
    if (!supabase) {
      setLoading(false);
      return;
    }

    const { data: userData } = await supabase.auth.getUser();
    const uid = userData?.user?.id;

    const { data: recData } = await supabase
      .from("recipes" as any)
      .select("*")
      .order("created_at", { ascending: false });

    setRecipes((recData as unknown as RecipeRecord[]) || []);

    if (uid) {
      const [{ data: favData }, { data: planData }] = await Promise.all([
        supabase
          .from("recipe_favorites" as any)
          .select("recipe_id")
          .eq("user_id", uid),
        supabase
          .from("meal_plans" as any)
          .select("*")
          .eq("user_id", uid)
          .eq("week_start", currentWeekStart),
      ]);

      setFavoriteIds(
        new Set(((favData as unknown as Array<{ recipe_id: string }>) || []).map((f) => f.recipe_id))
      );
      setMealPlans((planData as unknown as MealPlanRow[]) || []);
    }

    setLoading(false);
  };

  useEffect(() => {
    void loadAll();
  }, [currentWeekStart]);

  const checkInPantry = (ingredientName: string): PantryItem | undefined => {
    const normIng = normalizeText(ingredientName);
    if (!normIng) return undefined;
    return pantryItems.find((p) => {
      if (p.qty <= 0) return false;
      const normPantry = normalizeText(p.name);
      return (
        normPantry === normIng ||
        normPantry.includes(normIng) ||
        normIng.includes(normPantry)
      );
    });
  };

  const openRecipeDetails = (recipe: RecipeRecord, mult = 1) => {
    setOpenedRecipe(recipe);
    setPortionMultiplier(mult);
    const ings = normalizeIngredients(recipe.ingredients);
    const initialChecks: Record<number, boolean> = {};
    ings.forEach((ing, idx) => {
      const inStock = Boolean(checkInPantry(ing.name));
      // Marca automaticamente apenas o que NÃO está na despensa
      initialChecks[idx] = !inStock;
    });
    setCheckedMissing(initialChecks);
  };

  const toggleFavorite = async (recipeId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!supabase) return;
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (!uid) return;

    const already = favoriteIds.has(recipeId);
    const next = new Set(favoriteIds);
    if (already) {
      next.delete(recipeId);
      setFavoriteIds(next);
      await supabase
        .from("recipe_favorites" as any)
        .delete()
        .eq("user_id", uid)
        .eq("recipe_id", recipeId);
    } else {
      next.add(recipeId);
      setFavoriteIds(next);
      await supabase
        .from("recipe_favorites" as any)
        .insert({ user_id: uid, recipe_id: recipeId });
    }
  };

  const handleSaveMealPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingSlot || !supabase) return;
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (!uid) return;

    const selectedRec = recipes.find((r) => r.id === planRecipeId);
    const finalTitle = planCustomTitle.trim() || selectedRec?.title || "";
    if (!finalTitle) return;

    const { data, error } = await supabase
      .from("meal_plans" as any)
      .insert({
        user_id: uid,
        week_start: currentWeekStart,
        day_of_week: addingSlot.day,
        meal_slot: addingSlot.slot,
        recipe_id: selectedRec ? selectedRec.id : null,
        custom_title: finalTitle,
        completed: false,
      })
      .select("*")
      .single();

    if (!error && data) {
      setMealPlans((prev) => [...prev, data as unknown as MealPlanRow]);
      setAddingSlot(null);
      setPlanRecipeId("");
      setPlanCustomTitle("");
      setFeedbackMsg("Refeição adicionada ao cardápio!");
    }
  };

  const handleRemoveMealPlan = async (id: string) => {
    if (!supabase) return;
    setMealPlans((prev) => prev.filter((m) => m.id !== id));
    await supabase.from("meal_plans" as any).delete().eq("id", id);
  };

  const handleAddMissingFromWeekToBasket = () => {
    const missingMap = new Map<
      string,
      { name: string; qty: number; unit: string; category: string }
    >();

    for (const plan of mealPlans) {
      if (!plan.recipe_id) continue;
      const rec = recipes.find((r) => r.id === plan.recipe_id);
      if (!rec) continue;
      for (const ing of normalizeIngredients(rec.ingredients)) {
        if (checkInPantry(ing.name)) continue;
        const key = normalizeText(ing.name);
        const existing = missingMap.get(key);
        if (existing) {
          existing.qty = Number((existing.qty + (ing.qty || 1)).toFixed(2));
        } else {
          missingMap.set(key, {
            name: ing.name,
            qty: ing.qty || 1,
            unit: ing.unit || "un",
            category: ing.category || detectCategoryByName(ing.name),
          });
        }
      }
    }

    const entries = Array.from(missingMap.values());
    if (entries.length === 0) {
      setFeedbackMsg("Tudo pronto! Você já tem todos os ingredientes da semana na Despensa.");
      return;
    }

    onAddIngredientsToList(entries);
    setFeedbackMsg(
      `${entries.length} ingrediente(s) faltante(s) da rotina enviados para Ir às Compras!`
    );
  };

  const handleCreateSpecialRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!specialTitle.trim() || !supabase) return;
    setSavingSpecial(true);

    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;

    const parsedIngredients: RecipeIngredient[] = specialIngredientsText
      .split(/\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Zçãõáéíóú]+)?\s+(?:de\s+)?(.+)$/i);
        if (match) {
          const qty = parseFloat((match[1] || "1").replace(",", "."));
          const unit = match[2] || "un";
          const name = (match[3] || line).trim();
          return { name, qty, unit, category: detectCategoryByName(name) };
        }
        return { name: line, qty: 1, unit: "un", category: detectCategoryByName(line) };
      });

    const { data, error } = await supabase
      .from("recipes" as any)
      .insert({
        user_id: user?.id ?? null,
        title: specialTitle.trim(),
        meal_type: "almoco",
        servings: specialServings,
        ingredients: parsedIngredients,
        instructions: specialInstructions.trim(),
        author_name: user?.email?.split("@")[0] || "Você",
        is_public: false,
        is_special_occasion: true,
        occasion_label: specialOccasion.trim() || "Ocasião Especial",
      })
      .select("*")
      .single();

    setSavingSpecial(false);
    if (!error && data) {
      setRecipes((prev) => [data as unknown as RecipeRecord, ...prev]);
      setSpecialTitle("");
      setSpecialIngredientsText("");
      setSpecialInstructions("");
      setShowSpecialForm(false);
      setFeedbackMsg("Receita especial cadastrada!");
    }
  };

  const specialRecipes = useMemo(
    () => recipes.filter((r) => r.is_special_occasion),
    [recipes]
  );

  const filteredAcervo = useMemo(() => {
    const q = normalizeText(searchQuery);
    return recipes.filter((r) => {
      if (onlyFavorites && !favoriteIds.has(r.id)) return false;
      if (!q) return true;
      return (
        normalizeText(r.title).includes(q) ||
        normalizeText(r.occasion_label || "").includes(q) ||
        normalizeText(r.source_book || "").includes(q)
      );
    });
  }, [recipes, searchQuery, onlyFavorites, favoriteIds]);

  const openedIngredients = useMemo(
    () => normalizeIngredients(openedRecipe?.ingredients),
    [openedRecipe]
  );

  const handleSendOpenedRecipeToBasket = () => {
    if (!openedRecipe) return;
    const toSend = openedIngredients
      .filter((_, idx) => Boolean(checkedMissing[idx]))
      .map((ing) => ({
        name: ing.name,
        qty: Number(((ing.qty || 1) * portionMultiplier).toFixed(2)),
        unit: ing.unit || "un",
        category: ing.category || detectCategoryByName(ing.name),
      }));

    if (toSend.length === 0) {
      setFeedbackMsg("Nenhum ingrediente faltante selecionado para enviar à cesta.");
      return;
    }

    onAddIngredientsToList(toSend);
    setFeedbackMsg(
      `${toSend.length} ingrediente(s) de "${openedRecipe.title}" adicionados à cesta!`
    );
    setOpenedRecipe(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] pb-24">
      <header className="bg-white border-b border-slate-100 shadow-2xs sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CestouLogo size={36} />
            <div className="min-w-0">
              <h1 className="text-base font-extrabold text-[#4169E1] truncate">
                Cardápio & Planejamento
              </h1>
              <p className="text-[11px] text-[#64748B] truncate">
                Rotina, ocasiões especiais e cruzamento automático com a Despensa
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#4169E1] font-bold text-xs transition shrink-0"
          >
            <IconHome size={15} />
            Início
          </button>
        </div>

        {/* Sub-abas limpas */}
        <div className="max-w-3xl mx-auto px-4 pb-3 flex gap-2">
          {[
            { id: "rotina" as const, label: "Rotina" },
            { id: "especial" as const, label: "Cardápio Especial" },
            { id: "acervo" as const, label: `Receitas (${recipes.length})` },
          ].map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition ${
                  active
                    ? "bg-[#4169E1] text-white shadow-2xs"
                    : "bg-slate-100 text-[#64748B] hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        {feedbackMsg && (
          <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 text-xs font-semibold text-[#1E293B] flex items-center justify-between gap-2">
            <span>{feedbackMsg}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="text-[#4169E1] font-bold"
            >
              OK
            </button>
          </div>
        )}

        {/* ==================== ABA 1: ROTINA SEMANAL / MENSAL ==================== */}
        {subTab === "rotina" && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setRoutineScope("semanal")}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      routineScope === "semanal"
                        ? "bg-white text-[#4169E1] shadow-2xs"
                        : "text-[#64748B]"
                    }`}
                  >
                    Semanal
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoutineScope("mensal")}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      routineScope === "mensal"
                        ? "bg-white text-[#4169E1] shadow-2xs"
                        : "text-[#64748B]"
                    }`}
                  >
                    Mensal
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setWeekOffset((w) => w - 1)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 font-bold"
                  >
                    ←
                  </button>
                  <span className="px-2 font-bold text-[#1E293B]">
                    {routineScope === "semanal"
                      ? `Semana de ${currentWeekStart.split("-").reverse().slice(0, 2).join("/")}`
                      : `Ciclo ${weekOffset === 0 ? "Atual" : weekOffset > 0 ? `+${weekOffset}` : weekOffset}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setWeekOffset((w) => w + 1)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 font-bold"
                  >
                    →
                  </button>
                </div>
              </div>

              {/* Seletor de dias da semana */}
              <div className="grid grid-cols-7 gap-1.5">
                {DAYS_OF_WEEK.map((d) => {
                  const active = selectedDay === d.idx;
                  const countForDay = mealPlans.filter((m) => m.day_of_week === d.idx).length;
                  return (
                    <button
                      key={d.idx}
                      type="button"
                      onClick={() => setSelectedDay(d.idx)}
                      className={`py-2 rounded-xl border text-center transition ${
                        active
                          ? "bg-[#4169E1] border-[#4169E1] text-white"
                          : "bg-slate-50 border-slate-100 text-[#1E293B] hover:border-slate-300"
                      }`}
                    >
                      <div className="text-[11px] font-extrabold">{d.short}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? "text-blue-100" : "text-[#64748B]"
                        }`}
                      >
                        {countForDay > 0 ? `${countForDay} ref.` : "•"}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAddMissingFromWeekToBasket}
                className="w-full py-2.5 rounded-xl bg-[#4169E1] hover:bg-blue-700 text-white text-xs font-bold transition shadow-2xs"
              >
                Adicionar à cesta (apenas o que falta da semana)
              </button>
            </div>

            {/* Refeições do dia selecionado */}
            <div className="space-y-2.5">
              {MEAL_SLOTS.map((slot) => {
                const itemsInSlot = mealPlans.filter(
                  (m) => m.day_of_week === selectedDay && m.meal_slot === slot.id
                );
                return (
                  <div
                    key={slot.id}
                    className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4169E1]">
                        {slot.label}
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setAddingSlot({ day: selectedDay, slot: slot.id })
                        }
                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#4169E1] text-[11px] font-bold transition"
                      >
                        + Planejar
                      </button>
                    </div>

                    {itemsInSlot.length === 0 ? (
                      <p className="text-xs text-[#64748B]">Nenhuma refeição definida.</p>
                    ) : (
                      <div className="space-y-2">
                        {itemsInSlot.map((plan) => {
                          const linkedRecipe = recipes.find((r) => r.id === plan.recipe_id);
                          return (
                            <div
                              key={plan.id}
                              onClick={() => linkedRecipe && openRecipeDetails(linkedRecipe)}
                              className={`p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 ${
                                linkedRecipe ? "cursor-pointer hover:border-[#4169E1]/50" : ""
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#1E293B] truncate">
                                  {plan.custom_title || linkedRecipe?.title}
                                </p>
                                {linkedRecipe && (
                                  <p className="text-[10px] text-[#4169E1] font-semibold mt-0.5">
                                    Toque para ver ingredientes e fazer agora
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleRemoveMealPlan(plan.id);
                                }}
                                className="text-[11px] text-red-500 hover:underline font-semibold shrink-0"
                              >
                                Remover
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== ABA 2: CARDÁPIO ESPECIAL (OCASIÕES) ==================== */}
        {subTab === "especial" && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#1E293B]">
                  Receitas & Ocasiões Especiais
                </h2>
                <p className="text-xs text-[#64748B]">
                  Almoço de domingo, aniversário ou eventos com porções ajustáveis
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSpecialForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-[#4169E1] text-white text-xs font-bold shrink-0"
              >
                {showSpecialForm ? "Fechar" : "+ Nova Ocasião"}
              </button>
            </div>

            {showSpecialForm && (
              <form
                onSubmit={handleCreateSpecialRecipe}
                className="bg-white p-4 rounded-2xl border border-blue-200 shadow-2xs space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={specialTitle}
                    onChange={(e) => setSpecialTitle(e.target.value)}
                    placeholder="Nome do prato (ex.: Lasagna de Domingo)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <input
                    type="text"
                    value={specialOccasion}
                    onChange={(e) => setSpecialOccasion(e.target.value)}
                    placeholder="Ocasião (ex.: Aniversário, Domingo)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <label className="font-bold text-[#64748B]">Porções:</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={specialServings}
                    onChange={(e) => setSpecialServings(Number(e.target.value) || 2)}
                    className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  value={specialIngredientsText}
                  onChange={(e) => setSpecialIngredientsText(e.target.value)}
                  placeholder={"Ingredientes (1 por linha):\n500 g carne moída\n2 un molho de tomate\n300 g queijo mussarela"}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <textarea
                  rows={2}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Modo de preparo..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  disabled={savingSpecial}
                  className="w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-xs font-bold"
                >
                  {savingSpecial ? "Salvando..." : "Salvar no Cardápio Especial"}
                </button>
              </form>
            )}

            {specialRecipes.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-200 text-center space-y-1.5">
                <p className="text-sm font-bold text-[#1E293B]">
                  Nenhuma receita especial cadastrada ainda
                </p>
                <p className="text-xs text-[#64748B]">
                  Clique em "+ Nova Ocasião" para montar um cardápio comemorativo.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {specialRecipes.map((rec) => (
                  <div
                    key={rec.id}
                    onClick={() => openRecipeDetails(rec)}
                    className="bg-white p-4 rounded-2xl border border-slate-100 hover:border-[#4169E1] shadow-2xs cursor-pointer transition flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#4169E1] mb-1">
                        {rec.occasion_label || "Especial"} • {rec.servings || 2} porções
                      </span>
                      <h3 className="text-sm font-extrabold text-[#1E293B] truncate">
                        {rec.title}
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Toque para conferir ingredientes na despensa e adicionar à cesta
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openRecipeDetails(rec);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 text-[#4169E1] text-xs font-bold shrink-0"
                    >
                      Fazer agora
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== ABA 3: ACERVO COMPACTO & FAVORITAS ==================== */}
        {subTab === "acervo" && (
          <div className="space-y-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-2xs flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar receita..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#4169E1]/30"
              />
              <button
                type="button"
                onClick={() => setOnlyFavorites((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  onlyFavorites
                    ? "bg-[#4169E1] text-white"
                    : "bg-slate-100 text-[#64748B] hover:bg-slate-200"
                }`}
              >
                ★ Favoritas ({favoriteIds.size})
              </button>
            </div>

            {loading ? (
              <div className="bg-white p-6 rounded-2xl text-center text-xs text-[#64748B]">
                Carregando receitas...
              </div>
            ) : filteredAcervo.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl text-center text-xs text-[#64748B]">
                Nenhuma receita encontrada para este filtro.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredAcervo.map((rec) => {
                  const isFav = favoriteIds.has(rec.id);
                  const ingCount = normalizeIngredients(rec.ingredients).length;
                  return (
                    <div
                      key={rec.id}
                      onClick={() => openRecipeDetails(rec)}
                      className="bg-white p-3.5 rounded-2xl border border-slate-100 hover:border-[#4169E1]/60 shadow-2xs cursor-pointer transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-[#1E293B] truncate">
                            {rec.title}
                          </h3>
                          {rec.meal_type && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-[#64748B] shrink-0">
                              {rec.meal_type}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          {ingCount} ingrediente(s) • Clique para abrir preparo
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => void toggleFavorite(rec.id, e)}
                          title={isFav ? "Remover dos favoritos" : "Favoritar receita"}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                            isFav
                              ? "bg-amber-50 border-amber-200 text-amber-600"
                              : "bg-white border-slate-200 text-[#64748B] hover:bg-slate-50"
                          }`}
                        >
                          {isFav ? "★" : "☆"}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openRecipeDetails(rec);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#4169E1] text-xs font-bold transition"
                        >
                          Fazer agora
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ==================== MODAL: PLANEJAR REFEIÇÃO NA ROTINA ==================== */}
      {addingSlot && (
        <div className="fixed inset-0 z-40 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMealPlan}
            className="bg-white w-full max-w-md rounded-3xl p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#1E293B]">
                Planejar Refeição
              </h3>
              <button
                type="button"
                onClick={() => setAddingSlot(null)}
                className="text-xs font-bold text-[#64748B]"
              >
                Fechar
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#64748B]">
                Escolher uma receita salva:
              </label>
              <select
                value={planRecipeId}
                onChange={(e) => setPlanRecipeId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">-- Selecione ou digite abaixo --</option>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#64748B]">
                Ou nome personalizado:
              </label>
              <input
                type="text"
                value={planCustomTitle}
                onChange={(e) => setPlanCustomTitle(e.target.value)}
                placeholder="Ex.: Omelete com café"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-xs font-bold"
            >
              Salvar no Cardápio
            </button>
          </form>
        </div>
      )}

      {/* ==================== MODAL SOB CLIQUE: DETALHES DA RECEITA + DESPENSA ==================== */}
      {openedRecipe && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setOpenedRecipe(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {openedRecipe.meal_type && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-[#4169E1]">
                      {openedRecipe.meal_type}
                    </span>
                  )}
                  {openedRecipe.occasion_label && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700">
                      {openedRecipe.occasion_label}
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-extrabold text-[#1E293B] mt-1">
                  {openedRecipe.title}
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void toggleFavorite(openedRecipe.id)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-amber-600"
                >
                  {favoriteIds.has(openedRecipe.id) ? "★ Favorita" : "☆ Favoritar"}
                </button>
                <button
                  type="button"
                  onClick={() => setOpenedRecipe(null)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-[#64748B]"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Ajuste rápido de porções */}
            <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5 rounded-2xl text-xs">
              <span className="font-bold text-[#1E293B]">Multiplicar receita:</span>
              <div className="flex gap-1.5">
                {[1, 2, 3].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPortionMultiplier(m)}
                    className={`px-2.5 py-1 rounded-lg font-bold ${
                      portionMultiplier === m
                        ? "bg-[#4169E1] text-white"
                        : "bg-white border border-slate-200 text-[#64748B]"
                    }`}
                  >
                    {m}x
                  </button>
                ))}
              </div>
            </div>

            {/* Cruzamento automático com a Despensa */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4169E1]">
                  Ingredientes vs. Despensa
                </h3>
                <span className="text-[11px] text-[#64748B]">
                  Marcados = faltam comprar
                </span>
              </div>

              {openedIngredients.length === 0 ? (
                <p className="text-xs text-[#64748B]">Sem ingredientes listados.</p>
              ) : (
                <ul className="space-y-1.5">
                  {openedIngredients.map((ing, idx) => {
                    const pantryMatch = checkInPantry(ing.name);
                    const scaledQty = Number(((ing.qty || 1) * portionMultiplier).toFixed(2));
                    return (
                      <li key={idx}>
                        <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer text-xs">
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={Boolean(checkedMissing[idx])}
                              onChange={() =>
                                setCheckedMissing((prev) => ({
                                  ...prev,
                                  [idx]: !prev[idx],
                                }))
                              }
                              className="rounded border-slate-300 text-[#4169E1]"
                            />
                            <span className="font-semibold text-[#1E293B] truncate">
                              {ing.name}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            {pantryMatch ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                                Na despensa
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700">
                                Falta
                              </span>
                            )}
                            <span className="text-[#64748B]">
                              {scaledQty} {ing.unit}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}

              {openedIngredients.length > 0 && (
                <button
                  type="button"
                  onClick={handleSendOpenedRecipeToBasket}
                  className="w-full py-2.5 rounded-xl bg-[#4169E1] hover:bg-blue-700 text-white text-xs font-bold transition shadow-2xs"
                >
                  Adicionar à cesta (itens marcados)
                </button>
              )}
            </div>

            {/* Modo de preparo */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4169E1]">
                Modo de Preparo
              </h3>
              <p className="text-xs text-[#1E293B] whitespace-pre-line leading-relaxed">
                {openedRecipe.instructions || "Modo de preparo não informado."}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};



