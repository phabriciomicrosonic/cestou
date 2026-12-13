import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { detectCategoryByName } from "@/lib/categories";
import { isImageImproper } from "@/lib/imageModeration";
import type { PantryItem } from "./DespensaScreen";
import type { RecipeIngredient, RecipeRecord } from "./CardapioScreen";

interface RecipeCommentRow {
  id: string;
  recipe_id: string;
  user_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

interface FeedAndCreateScreenProps {
  userId?: string | null;
  userName?: string;
  pantryItems?: PantryItem[];
  onAddIngredientsToList: (
    entries: Array<{ name: string; qty: number; unit: string; category: string }>
  ) => void;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function measureToMl(qty: number, unit: string): number | null {
  const u = normalizeText(unit);
  if (u === "ml") return qty;
  if (u === "l" || u === "lt" || u === "litro" || u === "litros") return qty * 1000;
  if (u.includes("colher") && u.includes("cha")) return qty * 5;
  if (u.includes("colher") && u.includes("sobremesa")) return qty * 10;
  if (u.includes("colher") && (u.includes("sopa") || u === "cs" || u === "colher")) return qty * 15;
  if (u.includes("xicara") || u === "x") return qty * 240;
  return null;
}

function estimateGramsFromMl(ml: number, ingredientName: string): number {
  const n = normalizeText(ingredientName);
  let density = 1.0;
  if (n.includes("farinha")) density = 0.55;
  else if (n.includes("acucar") || n.includes("açucar")) density = 0.85;
  else if (n.includes("oleo") || n.includes("óleo") || n.includes("azeite")) density = 0.92;
  else if (n.includes("leite condensado")) density = 1.25;
  else if (n.includes("mel")) density = 1.4;
  else if (n.includes("sal")) density = 1.2;
  return Number((ml * density).toFixed(1));
}

function formatConvertedHint(qty: number, unit: string, ingredientName: string): string | null {
  const ml = measureToMl(qty, unit);
  if (ml === null) return null;
  const liters = Number((ml / 1000).toFixed(3));
  const grams = estimateGramsFromMl(ml, ingredientName);
  return `${ml} ml (${liters} L / ~${grams} g)`;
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

function parseIngredientsFromText(text: string): RecipeIngredient[] {
  return text
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(
        /^(\d+(?:[.,]\d+)?)\s*(colher(?:es)?\s+de\s+(?:cha|chá|sobremesa|sopa)|x[ií]cara(?:s)?(?:\s+de\s+ch[aá])?|[a-zA-Zçãõáéíóú]+)?\s+(?:de\s+)?(.+)$/i
      );
      if (match) {
        const qty = parseFloat((match[1] || "1").replace(",", "."));
        const unit = (match[2] || "un").trim();
        const name = (match[3] || line).trim();
        return { name, qty, unit, category: detectCategoryByName(name) };
      }
      return { name: line, qty: 1, unit: "un", category: detectCategoryByName(line) };
    });
}

function ingredientsToText(raw: RecipeRecord["ingredients"]): string {
  return normalizeIngredients(raw)
    .map((i) => `${i.qty} ${i.unit} ${i.name}`)
    .join("\n");
}

export const FeedAndCreateScreen: React.FC<FeedAndCreateScreenProps> = ({
  userId,
  userName = "Usuário Cestou",
  pantryItems = [],
  onAddIngredientsToList,
}) => {
  const [effectiveUserId, setEffectiveUserId] = useState<string | null>(userId ?? null);
  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [likesByRecipe, setLikesByRecipe] = useState<Record<string, string[]>>({});
  const [commentsByRecipe, setCommentsByRecipe] = useState<Record<string, RecipeCommentRow[]>>({});
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [feedFilter, setFeedFilter] = useState<"feed" | "minhas">("feed");

  // Modal criar/editar receita
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<RecipeRecord | null>(null);
  const [title, setTitle] = useState("");
  const [mealType, setMealType] = useState("almoco");
  const [servings, setServings] = useState(2);
  const [imageUrl, setImageUrl] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [ingredientsText, setIngredientsText] = useState("");
  const [instructions, setInstructions] = useState("");
  const [savingRecipe, setSavingRecipe] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Menu de três pontinhos por receita
  const [openMenuRecipeId, setOpenMenuRecipeId] = useState<string | null>(null);
  const [censoredMap, setCensoredMap] = useState<Record<string, boolean>>({});
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});

  // Comentários inline
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});

  // Detalhe da receita aberto ao clicar
  const [openedRecipe, setOpenedRecipe] = useState<RecipeRecord | null>(null);
  const [checkedMissing, setCheckedMissing] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (userId) {
      setEffectiveUserId(userId);
      return;
    }
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => {
      if (data?.user?.id) {
        setEffectiveUserId(data.user.id);
      }
    });
  }, [userId]);

  const loadFeedData = async () => {
    setLoading(true);
    if (!supabase) {
      setFeedbackMsg("Cliente Supabase não inicializado.");
      setLoading(false);
      return;
    }

    let uid = effectiveUserId;
    if (!uid) {
      const { data: authData } = await supabase.auth.getUser();
      uid = authData?.user?.id ?? null;
      if (uid) setEffectiveUserId(uid);
    }

    const [{ data: recData, error: recErr }, { data: likesData }, { data: commentsData }] =
      await Promise.all([
        supabase.from("recipes" as any).select("*").order("created_at", { ascending: false }),
        supabase.from("recipe_likes" as any).select("recipe_id, user_id"),
        supabase
          .from("recipe_comments" as any)
          .select("*")
          .order("created_at", { ascending: true }),
      ]);

    if (recErr) {
      setFeedbackMsg(`Erro ao carregar receitas: ${recErr.message}`);
    }

    setRecipes((recData as unknown as RecipeRecord[]) || []);

    const likeMap: Record<string, string[]> = {};
    for (const row of (likesData as unknown as Array<{ recipe_id: string; user_id: string }>) || []) {
      if (!likeMap[row.recipe_id]) likeMap[row.recipe_id] = [];
      likeMap[row.recipe_id]!.push(row.user_id);
    }
    setLikesByRecipe(likeMap);

    const commentMap: Record<string, RecipeCommentRow[]> = {};
    for (const c of (commentsData as unknown as RecipeCommentRow[]) || []) {
      if (!commentMap[c.recipe_id]) commentMap[c.recipe_id] = [];
      commentMap[c.recipe_id]!.push(c);
    }
    setCommentsByRecipe(commentMap);

    if (uid) {
      const { data: favData } = await supabase
        .from("recipe_favorites" as any)
        .select("recipe_id")
        .eq("user_id", uid);
      setFavoriteIds(
        new Set(((favData as unknown as Array<{ recipe_id: string }>) || []).map((f) => f.recipe_id))
      );
    }

    setLoading(false);
  };

  useEffect(() => {
    void loadFeedData();
  }, [effectiveUserId]);

  const checkInPantry = (ingredientName: string): boolean => {
    const normIng = normalizeText(ingredientName);
    if (!normIng) return false;
    return pantryItems.some((p) => {
      if (p.qty <= 0) return false;
      const normPantry = normalizeText(p.name);
      return normPantry === normIng || normPantry.includes(normIng) || normIng.includes(normPantry);
    });
  };

  const openRecipeModal = (recipe: RecipeRecord) => {
    setOpenedRecipe(recipe);
    const ings = normalizeIngredients(recipe.ingredients);
    const checks: Record<number, boolean> = {};
    ings.forEach((ing, idx) => {
      checks[idx] = !checkInPantry(ing.name);
    });
    setCheckedMissing(checks);
  };

  const resetForm = () => {
    setEditingRecipe(null);
    setTitle("");
    setMealType("almoco");
    setServings(2);
    setImageUrl("");
    setIsPublic(true);
    setIngredientsText("");
    setInstructions("");
  };

  const openCreateModal = () => {
    resetForm();
    setShowCreateModal(true);
  };

  const openEditModal = (recipe: RecipeRecord) => {
    setOpenMenuRecipeId(null);
    setEditingRecipe(recipe);
    setTitle(recipe.title || "");
    setMealType(recipe.meal_type || "almoco");
    setServings(recipe.servings || 2);
    setImageUrl(recipe.image_url || "");
    setIsPublic(recipe.is_public !== false);
    setIngredientsText(ingredientsToText(recipe.ingredients));
    setInstructions(recipe.instructions || "");
    setShowCreateModal(true);
  };

  const handleDeleteRecipe = async (recipe: RecipeRecord) => {
    setOpenMenuRecipeId(null);
    if (!supabase) return;
    const { error } = await supabase.from("recipes" as any).delete().eq("id", recipe.id);
    if (error) {
      setFeedbackMsg(`Não foi possível excluir a receita: ${error.message}`);
      return;
    }
    setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    setFeedbackMsg("Receita excluída.");
  };

  const handleToggleLike = async (recipeId: string) => {
    if (!supabase) return;
    if (!effectiveUserId) {
      setFeedbackMsg("Faça login para curtir receitas.");
      return;
    }
    const currentLikes = likesByRecipe[recipeId] || [];
    const liked = currentLikes.includes(effectiveUserId);

    if (liked) {
      const { error } = await supabase
        .from("recipe_likes" as any)
        .delete()
        .eq("recipe_id", recipeId)
        .eq("user_id", effectiveUserId);
      if (error) {
        setFeedbackMsg(`Erro ao remover curtida: ${error.message}`);
        return;
      }
      setLikesByRecipe((prev) => ({
        ...prev,
        [recipeId]: (prev[recipeId] || []).filter((id) => id !== effectiveUserId),
      }));
    } else {
      const { error } = await supabase
        .from("recipe_likes" as any)
        .insert({ recipe_id: recipeId, user_id: effectiveUserId });
      if (error) {
        setFeedbackMsg(`Erro ao curtir receita (verifique permissão RLS em recipe_likes): ${error.message}`);
        return;
      }
      setLikesByRecipe((prev) => ({
        ...prev,
        [recipeId]: [...(prev[recipeId] || []), effectiveUserId],
      }));
    }
  };

  const handleToggleFavorite = async (recipeId: string) => {
    if (!supabase) return;
    if (!effectiveUserId) {
      setFeedbackMsg("Faça login para favoritar receitas.");
      return;
    }
    const isFav = favoriteIds.has(recipeId);
    const next = new Set(favoriteIds);
    if (isFav) {
      const { error } = await supabase
        .from("recipe_favorites" as any)
        .delete()
        .eq("recipe_id", recipeId)
        .eq("user_id", effectiveUserId);
      if (error) {
        setFeedbackMsg(`Erro ao remover dos favoritos: ${error.message}`);
        return;
      }
      next.delete(recipeId);
      setFavoriteIds(next);
    } else {
      const { error } = await supabase
        .from("recipe_favorites" as any)
        .insert({ recipe_id: recipeId, user_id: effectiveUserId });
      if (error) {
        setFeedbackMsg(`Erro ao favoritar (verifique permissão RLS em recipe_favorites): ${error.message}`);
        return;
      }
      next.add(recipeId);
      setFavoriteIds(next);
    }
  };

  const handleAddComment = async (recipeId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (commentDraft[recipeId] || "").trim();
    if (!text || !supabase) return;
    if (!effectiveUserId) {
      setFeedbackMsg("Faça login para enviar comentários.");
      return;
    }

    const { data, error } = await supabase
      .from("recipe_comments" as any)
      .insert({
        recipe_id: recipeId,
        user_id: effectiveUserId,
        author_name: userName,
        content: text,
      })
      .select("*")
      .single();

    if (error) {
      setFeedbackMsg(`Erro ao enviar comentário (verifique permissão RLS em recipe_comments): ${error.message}`);
      return;
    }

    if (data) {
      const created = data as unknown as RecipeCommentRow;
      setCommentsByRecipe((prev) => ({
        ...prev,
        [recipeId]: [...(prev[recipeId] || []), created],
      }));
      setCommentDraft((prev) => ({ ...prev, [recipeId]: "" }));
    }
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !supabase) return;
    setSavingRecipe(true);

    const parsedIngredients = parseIngredientsFromText(ingredientsText);

    if (editingRecipe) {
      const { data, error } = await supabase
        .from("recipes" as any)
        .update({
          title: title.trim(),
          meal_type: mealType,
          servings,
          ingredients: parsedIngredients,
          instructions: instructions.trim(),
          is_public: isPublic,
          image_url: imageUrl.trim() || null,
        })
        .eq("id", editingRecipe.id)
        .select("*")
        .single();

      setSavingRecipe(false);
      if (error) {
        setFeedbackMsg(`Erro ao atualizar receita: ${error.message}`);
        return;
      }
      if (data) {
        const updated = data as unknown as RecipeRecord;
        setRecipes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        setShowCreateModal(false);
        resetForm();
        setFeedbackMsg("Receita atualizada.");
      }
      return;
    }

    const { data, error } = await supabase
      .from("recipes" as any)
      .insert({
        user_id: effectiveUserId ?? null,
        title: title.trim(),
        meal_type: mealType,
        servings,
        ingredients: parsedIngredients,
        instructions: instructions.trim(),
        author_name: userName,
        is_public: isPublic,
        image_url: imageUrl.trim() || null,
      })
      .select("*")
      .single();

    setSavingRecipe(false);
    if (error) {
      setFeedbackMsg(`Erro ao salvar receita: ${error.message}`);
      return;
    }
    if (data) {
      const created = data as unknown as RecipeRecord;
      setRecipes((prev) => [created, ...prev]);
      setShowCreateModal(false);
      resetForm();
      setFeedbackMsg(
        isPublic
          ? "Receita publicada no Feed e disponível em Minhas Receitas!"
          : "Receita privada salva em Minhas Receitas."
      );
    }
  };

  const isOwnRecipe = (rec: RecipeRecord): boolean => {
    if (effectiveUserId && rec.user_id && rec.user_id === effectiveUserId) return true;
    if (rec.author_name && normalizeText(rec.author_name) === normalizeText(userName)) return true;
    return false;
  };

  const visibleRecipes = useMemo(() => {
    if (feedFilter === "minhas") {
      return recipes.filter((r) => isOwnRecipe(r));
    }
    return recipes.filter((r) => r.is_public !== false);
  }, [recipes, feedFilter, effectiveUserId, userName]);

  const openedIngredients = useMemo(
    () => normalizeIngredients(openedRecipe?.ingredients),
    [openedRecipe]
  );

  const handleAddMissingToBasket = () => {
    if (!openedRecipe) return;
    const toSend = openedIngredients
      .filter((_, idx) => Boolean(checkedMissing[idx]))
      .map((ing) => ({
        name: ing.name,
        qty: ing.qty || 1,
        unit: ing.unit || "un",
        category: ing.category || detectCategoryByName(ing.name),
      }));

    if (toSend.length === 0) {
      setFeedbackMsg("Nenhum ingrediente faltante selecionado.");
      return;
    }

    onAddIngredientsToList(toSend);
    setFeedbackMsg(`${toSend.length} ingrediente(s) enviados para Ir às Compras!`);
    setOpenedRecipe(null);
  };

  return (
    <div className="space-y-4">
      {/* Barra superior do Feed */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFeedFilter("feed")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              feedFilter === "feed"
                ? "bg-[#4169E1] text-white"
                : "bg-slate-100 text-[#64748B] hover:bg-slate-200"
            }`}
          >
            Feed de Receitas
          </button>
          <button
            type="button"
            onClick={() => setFeedFilter("minhas")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              feedFilter === "minhas"
                ? "bg-[#4169E1] text-white"
                : "bg-slate-100 text-[#64748B] hover:bg-slate-200"
            }`}
          >
            Minhas Receitas
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-xl bg-[#4169E1] hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition"
        >
          + Nova Receita
        </button>
      </div>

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

      {/* Timeline estilo Instagram */}
      {loading ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-100 text-center text-xs text-[#64748B]">
          Carregando feed de receitas...
        </div>
      ) : visibleRecipes.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-200 text-center space-y-2">
          <p className="text-sm font-bold text-[#1E293B]">
            {feedFilter === "minhas"
              ? "Você ainda não cadastrou receitas"
              : "Nenhuma receita pública no feed ainda"}
          </p>
          <p className="text-xs text-[#64748B]">
            Clique em "+ Nova Receita" para publicar uma receita ou salvar uma privada.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleRecipes.map((rec) => {
            const likes = likesByRecipe[rec.id] || [];
            const isLiked = Boolean(effectiveUserId && likes.includes(effectiveUserId));
            const isFav = favoriteIds.has(rec.id);
            const comments = commentsByRecipe[rec.id] || [];
            const commentsOpen = openCommentsId === rec.id;
            const authorLabel = rec.author_name || "Cestou Oficial";
            const authorInitial = authorLabel.charAt(0).toUpperCase();
            const mine = isOwnRecipe(rec);
            const isCensored = Boolean(censoredMap[rec.id]) && !revealedMap[rec.id];

            return (
              {feedFilter === "minhas" ? (
                <article
                  key={rec.id}
                  className="bg-white rounded-3xl border border-slate-100 shadow-2xs p-3.5 flex items-center gap-3.5"
                >
                  {rec.image_url ? (
                    <img
                      src={rec.image_url}
                      alt={rec.title}
                      onClick={() => openRecipeModal(rec)}
                      className={`w-20 h-20 rounded-2xl object-cover shrink-0 cursor-pointer border border-slate-100 transition ${
                        isCensored ? "blur-xl" : ""
                      }`}
                    />
                  ) : (
                    <div
                      onClick={() => openRecipeModal(rec)}
                      className="w-20 h-20 rounded-2xl bg-[#EEF3FF] text-[#4169E1] font-extrabold text-lg flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {authorInitial}
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div onClick={() => openRecipeModal(rec)} className="min-w-0 cursor-pointer">
                        <p className="text-[10px] text-[#64748B] uppercase font-bold truncate">
                          {rec.meal_type || "receita"}
                          {rec.is_public === false ? " • Privada" : " • Pública"}
                        </p>
                        <h2 className="text-sm font-extrabold text-[#1E293B] truncate hover:text-[#4169E1] transition">
                          {rec.title}
                        </h2>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 relative">
                        <button
                          type="button"
                          onClick={() => void handleToggleFavorite(rec.id)}
                          className={`px-2 py-1 rounded-xl text-xs font-bold border transition ${
                            isFav
                              ? "bg-amber-50 border-amber-200 text-amber-600"
                              : "bg-white border-slate-200 text-[#64748B]"
                          }`}
                        >
                          {isFav ? "★" : "☆"}
                        </button>

                        {mine && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuRecipeId((prev) => (prev === rec.id ? null : rec.id))
                              }
                              title="Opções da receita"
                              className="px-2 py-1 rounded-xl border border-slate-200 text-xs font-extrabold text-[#1E293B] hover:bg-slate-50"
                            >
                              ⋮
                            </button>

                            {openMenuRecipeId === rec.id && (
                              <div className="absolute right-0 mt-1 w-32 bg-white rounded-2xl border border-slate-200 shadow-lg py-1 z-20">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(rec)}
                                  className="w-full text-left px-3 py-2 text-xs font-bold text-[#1E293B] hover:bg-slate-50"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteRecipe(rec)}
                                  className="w-full text-left px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                                >
                                  Excluir
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#64748B] truncate">
                        Toque para abrir ingredientes e preparo
                      </span>
                      <button
                        type="button"
                        onClick={() => openRecipeModal(rec)}
                        className="px-3 py-1 rounded-xl bg-[#4169E1] hover:bg-blue-700 text-white text-xs font-bold shrink-0 transition"
                      >
                        Fazer agora
                      </button>
                    </div>
                  </div>
                </article>
              ) : (
                <article
                key={rec.id}
                className="bg-white rounded-3xl border border-slate-100 shadow-2xs overflow-hidden"
              >
                {/* Cabeçalho do post */}
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#EEF3FF] text-[#4169E1] font-extrabold text-xs flex items-center justify-center shrink-0">
                      {authorInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#1E293B] truncate">
                        {authorLabel}
                      </p>
                      <p className="text-[10px] text-[#64748B] uppercase font-bold">
                        {rec.meal_type || "receita"}
                        {rec.is_public === false ? " • Privada" : " • Pública"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 relative">
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(rec.id)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition ${
                        isFav
                          ? "bg-amber-50 border-amber-200 text-amber-600"
                          : "bg-white border-slate-200 text-[#64748B]"
                      }`}
                    >
                      {isFav ? "★ Favorita" : "☆ Salvar"}
                    </button>

                    {mine && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuRecipeId((prev) => (prev === rec.id ? null : rec.id))
                          }
                          title="Opções da receita"
                          className="px-2 py-1 rounded-xl border border-slate-200 text-xs font-extrabold text-[#1E293B] hover:bg-slate-50"
                        >
                          ⋮
                        </button>

                        {openMenuRecipeId === rec.id && (
                          <div className="absolute right-0 mt-1 w-32 bg-white rounded-2xl border border-slate-200 shadow-lg py-1 z-20">
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="w-full text-left px-3 py-2 text-xs font-bold text-[#1E293B] hover:bg-slate-50"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRecipe(rec)}
                              className="w-full text-left px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                            >
                              Excluir
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Foto opcional da receita */}
                {rec.image_url && (
                  <div
                    onClick={() => openRecipeModal(rec)}
                    className="w-full bg-slate-100 cursor-pointer overflow-hidden"
                  >
                    <img
                      src={rec.image_url}
                      alt={rec.title}
                      className="w-full max-h-96 object-cover"
                    />
                  </div>
                )}

                {/* Ações + título compacto */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleLike(rec.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                          isLiked
                            ? "bg-blue-50 border-[#4169E1] text-[#4169E1]"
                            : "bg-slate-50 border-slate-200 text-[#1E293B]"
                        }`}
                      >
                        {isLiked ? "♥" : "♡"} {likes.length}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsId((prev) => (prev === rec.id ? null : rec.id))
                        }
                        className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-[#1E293B] transition"
                      >
                        Comentários ({comments.length})
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => openRecipeModal(rec)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#4169E1] hover:bg-blue-700 text-white text-xs font-bold transition"
                    >
                      Fazer agora
                    </button>
                  </div>

                  <div onClick={() => openRecipeModal(rec)} className="cursor-pointer group">
                    <h2 className="text-sm font-extrabold text-[#1E293B] group-hover:text-[#4169E1] transition">
                      {rec.title}
                    </h2>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Toque para ver ingredientes, despensa e modo de preparo
                    </p>
                  </div>

                  {commentsOpen && (
                    <div className="pt-2.5 border-t border-slate-100 space-y-2">
                      {comments.map((c) => (
                        <div key={c.id} className="text-xs bg-slate-50 px-3 py-2 rounded-xl">
                          <span className="font-bold text-[#1E293B]">{c.author_name}: </span>
                          <span className="text-[#64748B]">{c.content}</span>
                        </div>
                      ))}

                      <form
                        onSubmit={(e) => void handleAddComment(rec.id, e)}
                        className="flex gap-2 pt-1"
                      >
                        <input
                          type="text"
                          value={commentDraft[rec.id] || ""}
                          onChange={(e) =>
                            setCommentDraft((prev) => ({
                              ...prev,
                              [rec.id]: e.target.value,
                            }))
                          }
                          placeholder="Escreva um comentário..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-xl bg-[#4169E1] text-white text-xs font-bold"
                        >
                          Enviar
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </article>
              )}
            );
          })}
        </div>
      )}

      {/* Modal de criar / editar receita */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => {
            setShowCreateModal(false);
            resetForm();
          }}
        >
          <form
            onSubmit={handleSaveRecipe}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-extrabold text-[#1E293B]">
                {editingRecipe ? "Editar Receita" : "Nova Receita"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                className="text-xs font-bold text-[#64748B]"
              >
                Fechar
              </button>
            </div>

            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nome da receita"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={mealType}
                onChange={(e) => setMealType(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="cafe">Café da Manhã</option>
                <option value="almoco">Almoço</option>
                <option value="lanche">Lanche</option>
                <option value="jantar">Jantar</option>
                <option value="sobremesa">Sobremesa</option>
              </select>

              <input
                type="number"
                min={1}
                max={30}
                value={servings}
                onChange={(e) => setServings(Number(e.target.value) || 2)}
                placeholder="Porções"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            {/* Foto opcional: Tirar foto ou Enviar arquivo + URL */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#64748B]">Foto opcional:</label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-[#EEF3FF] text-[#4169E1] text-xs font-bold hover:bg-blue-100 transition"
                >
                  Tirar foto
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 text-[#1E293B] text-xs font-bold hover:bg-slate-200 transition"
                >
                  Enviar arquivo
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl("")}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50"
                  >
                    Remover foto
                  </button>
                )}
              </div>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoFileChange}
                className="hidden"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileChange}
                className="hidden"
              />

              <input
                type="text"
                value={imageUrl.startsWith("data:") ? "" : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Ou cole a URL de uma imagem (opcional)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <textarea
              rows={3}
              required
              value={ingredientsText}
              onChange={(e) => setIngredientsText(e.target.value)}
              placeholder={"Ingredientes (1 por linha):\n2 xicaras farinha de trigo\n1 colher de sopa oleo"}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />

            <textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Modo de preparo..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />

            <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-[#1E293B]">
                  {isPublic ? "Publicar no Feed do Cestou" : "Manter Privada"}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {isPublic
                    ? "Aparece no Feed público e em Minhas Receitas"
                    : "Visível apenas para você em Minhas Receitas"}
                </p>
              </div>
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="rounded border-slate-300 text-[#4169E1]"
              />
            </label>

            <button
              type="submit"
              disabled={savingRecipe}
              className="w-full py-2.5 rounded-xl bg-[#4169E1] text-white text-xs font-bold"
            >
              {savingRecipe
                ? "Salvando..."
                : editingRecipe
                ? "Salvar alterações"
                : isPublic
                ? "Publicar Receita"
                : "Salvar Privada"}
            </button>
          </form>
        </div>
      )}

      {/* Modal sob clique: ingredientes vs despensa + conversão de medidas + modo de preparo */}
      {openedRecipe && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setOpenedRecipe(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-[#4169E1]">
                  {openedRecipe.meal_type || "receita"}
                </span>
                <h2 className="text-lg font-extrabold text-[#1E293B] mt-1">
                  {openedRecipe.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenedRecipe(null)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-[#64748B]"
              >
                ✕
              </button>
            </div>

            {openedRecipe.image_url && (
              <div className="w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-100">
                <img
                  src={openedRecipe.image_url}
                  alt={openedRecipe.title}
                  className="w-full max-h-72 object-cover"
                />
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4169E1]">
                  Ingredientes vs. Despensa
                </h3>
                <span className="text-[11px] text-[#64748B]">Marcados = faltam</span>
              </div>

              <ul className="space-y-1.5">
                {openedIngredients.map((ing, idx) => {
                  const inStock = checkInPantry(ing.name);
                  const convertedHint = formatConvertedHint(ing.qty || 1, ing.unit || "un", ing.name);
                  return (
                    <li key={idx}>
                      <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100 text-xs cursor-pointer">
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={Boolean(checkedMissing[idx])}
                            onChange={() =>
                              setCheckedMissing((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            className="rounded border-slate-300 text-[#4169E1]"
                          />
                          <span className="min-w-0">
                            <span className="font-semibold text-[#1E293B] block truncate">
                              {ing.name}
                            </span>
                            {convertedHint && (
                              <span className="text-[10px] text-[#64748B] block">
                                Equivale a ~{convertedHint}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              inStock
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {inStock ? "Na despensa" : "Falta"}
                          </span>
                          <span className="text-[#64748B]">
                            {ing.qty} {ing.unit}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>

              {openedIngredients.length > 0 && (
                <button
                  type="button"
                  onClick={handleAddMissingToBasket}
                  className="w-full py-2.5 rounded-xl bg-[#4169E1] hover:bg-blue-700 text-white text-xs font-bold transition"
                >
                  Adicionar à cesta (itens marcados)
                </button>
              )}
            </div>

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




