import React, { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured, supabase } from "../integrations/supabase/client";
import {
  MealType,
  ParsedIngredient,
  parsePastedRecipe,
} from "../utils/recipeParser";

const ADMIN_EMAIL = "fabricioheplnow@gmail.com";

interface RecipeRow {
  id: string | number;
  user_id?: string | null;
  title: string;
  meal_type?: MealType | string | null;
  prep_time_minutes?: number | null;
  servings?: number | null;
  ingredients?: ParsedIngredient[] | null;
  instructions?: string | null;
  source_book?: string | null;
  created_at?: string | null;
}

export const AdminReceitasScreen: React.FC = () => {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<"review" | "paste">("review");

  // Estado da aba Avaliar e Excluir
  const [recipes, setRecipes] = useState<RecipeRow[]>([]);
  const [loadingRecipes, setLoadingRecipes] = useState(false);
  const [bookFilter, setBookFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado da aba Copiar e Colar
  const [rawText, setRawText] = useState<string>("");
  const [defaultBook, setDefaultBook] = useState<string>("Colado Manualmente");
  const [title, setTitle] = useState<string>("");
  const [mealType, setMealType] = useState<MealType>("almoco");
  const [prepTime, setPrepTime] = useState<number>(25);
  const [servings, setServings] = useState<number>(2);
  const [sourceBook, setSourceBook] = useState<string>("Colado Manualmente");
  const [instructions, setInstructions] = useState<string>("");
  const [ingredients, setIngredients] = useState<ParsedIngredient[]>([]);
  const [savingRecipe, setSavingRecipe] = useState<boolean>(false);

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    const client = supabase;
    let mounted = true;

    async function loadSession() {
      const { data } = await client.auth.getUser();
      if (!mounted) return;
      const email = data.user?.email?.toLowerCase() ?? null;
      setUserEmail(email);
      setUserId(data.user?.id ?? null);
      setAuthLoading(false);
    }
    loadSession();

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const email = session?.user?.email?.toLowerCase() ?? null;
      setUserEmail(email);
      setUserId(session?.user?.id ?? null);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const isAdmin = userEmail === ADMIN_EMAIL.toLowerCase();

  async function fetchRecipes() {
    if (!supabase) {
      setErrorMsg("Cliente Supabase não configurado.");
      return;
    }
    setLoadingRecipes(true);
    setErrorMsg(null);

    const { data, error } = await (supabase as any)
      .from("recipes")
      .select("id, user_id, title, meal_type, prep_time_minutes, servings, ingredients, instructions, source_book, created_at")
      .order("id", { ascending: false });

    if (error) {
      setErrorMsg(`Erro ao carregar receitas: ${error.message}`);
    } else {
      setRecipes(Array.isArray(data) ? data : []);
    }
    setLoadingRecipes(false);
  }

  useEffect(() => {
    if (isAdmin) {
      fetchRecipes();
    }
  }, [isAdmin]);

  const bookOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of recipes) {
      if (r.source_book) set.add(r.source_book);
    }
    return ["ALL", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [recipes]);

  const filteredRecipes = useMemo(() => {
    return recipes.filter((r) => {
      const matchesBook = bookFilter === "ALL" || (r.source_book ?? "") === bookFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        (r.title ?? "").toLowerCase().includes(q) ||
        (r.source_book ?? "").toLowerCase().includes(q);
      return matchesBook && matchesQuery;
    });
  }, [recipes, bookFilter, searchQuery]);

  async function handleDeleteRecipe(recipe: RecipeRow) {
    if (!supabase) return;
    setFeedbackMsg(null);
    setErrorMsg(null);

    const confirmed = window.confirm(
      `Excluir a receita "${recipe.title}" (${recipe.source_book || "sem origem"})? Essa ação não pode ser desfeita.`
    );
    if (!confirmed) return;

    setDeletingId(recipe.id);
    const { error } = await (supabase as any).from("recipes").delete().eq("id", recipe.id);
    setDeletingId(null);

    if (error) {
      setErrorMsg(`Falha ao excluir "${recipe.title}": ${error.message}`);
      return;
    }

    setRecipes((prev) => prev.filter((item) => item.id !== recipe.id));
    setFeedbackMsg(`Receita "${recipe.title}" excluída com sucesso.`);
  }

  function handleIdentifyPaste() {
    setFeedbackMsg(null);
    setErrorMsg(null);
    const parsed = parsePastedRecipe(rawText, defaultBook, userId);
    if (!parsed) {
      setErrorMsg("Cole o texto de uma receita antes de clicar em Identificar.");
      return;
    }
    setTitle(parsed.title);
    setMealType(parsed.meal_type);
    setPrepTime(parsed.prep_time_minutes);
    setServings(parsed.servings);
    setSourceBook(parsed.source_book);
    setIngredients(parsed.ingredients);
    setInstructions(parsed.instructions);
    setFeedbackMsg("Receita identificada! Revise os campos abaixo e clique em Salvar no Supabase.");
  }

  function handleUpdateIngredient(index: number, field: keyof ParsedIngredient, value: string | number) {
    setIngredients((prev) =>
      prev.map((ing, i) => {
        if (i !== index) return ing;
        if (field === "qty") {
          const num = Number(value);
          return { ...ing, qty: Number.isFinite(num) && num > 0 ? num : 1 };
        }
        return { ...ing, [field]: String(value) };
      })
    );
  }

  function handleRemoveIngredient(index: number) {
    setIngredients((prev) => prev.filter((_, i) => i !== index));
  }

  function handleAddIngredient() {
    setIngredients((prev) => [
      ...prev,
      { name: "", qty: 1, unit: "un", category: "mercearia" },
    ]);
  }

  async function handleSavePastedRecipe(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setErrorMsg("Cliente Supabase não configurado.");
      return;
    }
    setFeedbackMsg(null);
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("Informe um título para a receita.");
      return;
    }

    const cleanIngredients = ingredients.filter((ing) => ing.name.trim().length > 0);

    setSavingRecipe(true);
    const { error } = await (supabase as any).from("recipes").insert([
      {
        user_id: userId,
        title: title.trim(),
        meal_type: mealType,
        prep_time_minutes: Number(prepTime) || 25,
        servings: Number(servings) || 2,
        ingredients: cleanIngredients,
        instructions: instructions.trim(),
        source_book: sourceBook.trim() || "Colado Manualmente",
      },
    ]);
    setSavingRecipe(false);

    if (error) {
      setErrorMsg(`Erro ao salvar receita: ${error.message}`);
      return;
    }

    setFeedbackMsg(`Receita "${title.trim()}" salva com sucesso!`);
    setRawText("");
    setTitle("");
    setIngredients([]);
    setInstructions("");
    await fetchRecipes();
    setActiveTab("review");
  }

  if (!isSupabaseConfigured || !supabase) {
    return (
      <div className="max-w-xl mx-auto my-8 p-6 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-900">
        Supabase não configurado no ambiente (.env com VITE_SUPABASE_URL e chave pública).
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="p-6 text-sm text-gray-600">
        Verificando permissão de administrador...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-8 p-6 rounded-xl border border-gray-200 bg-white">
        <h2 className="text-lg font-semibold text-gray-900">Acesso restrito ao Admin</h2>
        <p className="mt-2 text-sm text-gray-600">
          Esta área é exclusiva para <strong>{ADMIN_EMAIL}</strong>.
          {userEmail ? ` Conta atual: ${userEmail}.` : " Nenhuma sessão ativa encontrada."}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Administração de Receitas</h1>
          <p className="text-xs text-gray-500">
            Logado como {userEmail} · {recipes.length} receita(s) na base
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("review")}
            className={`px-4 py-2 rounded-lg text-sm font-medium border ${
              activeTab === "review"
                ? "bg-blue-700 text-white border-blue-700"
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
            }`}
          >
            Avaliar e Excluir ({filteredRecipes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("paste")}
            className={`px-4 py-2 rounded-lg text-sm font-medium border ${
              activeTab === "paste"
                ? "bg-blue-700 text-white border-blue-700"
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
            }`}
          >
            Copiar e Colar
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
          {feedbackMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {activeTab === "review" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 items-center justify-between bg-gray-50 p-3 rounded-xl border border-gray-200">
            <div className="flex flex-wrap gap-3 items-center flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por título ou origem..."
                className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm min-w-[220px]"
              />

              <select
                value={bookFilter}
                onChange={(e) => setBookFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm"
              >
                {bookOptions.map((book) => (
                  <option key={book} value={book}>
                    {book === "ALL" ? "Todas as origens" : book}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={fetchRecipes}
              disabled={loadingRecipes}
              className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-100"
            >
              {loadingRecipes ? "Atualizando..." : "Atualizar lista"}
            </button>
          </div>

          {loadingRecipes ? (
            <p className="text-sm text-gray-500">Carregando receitas...</p>
          ) : filteredRecipes.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-dashed border-gray-300 text-sm text-gray-500">
              Nenhuma receita encontrada com os filtros atuais.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecipes.map((recipe) => {
                const ingList = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
                return (
                  <div
                    key={recipe.id}
                    className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-gray-900">{recipe.title}</h3>
                        {recipe.source_book && (
                          <span className="px-2 py-0.5 text-xs rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                            {recipe.source_book}
                          </span>
                        )}
                        {recipe.meal_type && (
                          <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-700">
                            {recipe.meal_type}
                          </span>
                        )}
                        <span className="text-xs text-gray-500">
                          {ingList.length} ingrediente(s)
                        </span>
                      </div>

                      {ingList.length > 0 && (
                        <p className="text-xs text-gray-600">
                          <strong>Ingredientes:</strong>{" "}
                          {ingList
                            .slice(0, 6)
                            .map((i) => `${i.qty} ${i.unit} ${i.name}`)
                            .join(", ")}
                          {ingList.length > 6 ? "..." : ""}
                        </p>
                      )}

                      {recipe.instructions && (
                        <p className="text-xs text-gray-500 line-clamp-2">
                          <strong>Preparo:</strong> {recipe.instructions}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteRecipe(recipe)}
                      disabled={deletingId === recipe.id}
                      className="px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100 shrink-0 disabled:opacity-50"
                    >
                      {deletingId === recipe.id ? "Excluindo..." : "Excluir"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSavePastedRecipe} className="space-y-5">
          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-semibold text-gray-800">
                1. Cole o texto da receita aqui
              </label>
              <input
                type="text"
                value={defaultBook}
                onChange={(e) => setDefaultBook(e.target.value)}
                placeholder="Origem padrão (ex.: Colado Manualmente)"
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs"
              />
            </div>

            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={"Ex.:\nMingau de Aveia Proteico\nIngredientes:\n4 colheres de sopa de aveia\n200 ml de leite\nModo de preparo:\nLeve ao fogo baixo mexendo até engrossar."}
              className="w-full p-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRawText("")}
                className="px-3 py-2 rounded-lg border border-gray-300 text-xs text-gray-700 hover:bg-gray-50"
              >
                Limpar texto
              </button>
              <button
                type="button"
                onClick={handleIdentifyPaste}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800"
              >
                Identificar receita
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-4">
            <h2 className="text-sm font-semibold text-gray-800">
              2. Conferir e ajustar antes de salvar
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Título</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Refeição</label>
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as MealType)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                >
                  <option value="lanche">lanche</option>
                  <option value="almoco">almoco</option>
                  <option value="jantar">jantar</option>
                  <option value="sobremesa">sobremesa</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Origem</label>
                <input
                  type="text"
                  value={sourceBook}
                  onChange={(e) => setSourceBook(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Tempo (min)</label>
                <input
                  type="number"
                  min={1}
                  value={prepTime}
                  onChange={(e) => setPrepTime(Number(e.target.value) || 25)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Porções</label>
                <input
                  type="number"
                  min={1}
                  value={servings}
                  onChange={(e) => setServings(Number(e.target.value) || 2)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-gray-600">
                  Ingredientes ({ingredients.length})
                </label>
                <button
                  type="button"
                  onClick={handleAddIngredient}
                  className="text-xs text-blue-700 font-medium hover:underline"
                >
                  + Adicionar ingrediente
                </button>
              </div>

              {ingredients.map((ing, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="number"
                    step="0.01"
                    value={ing.qty}
                    onChange={(e) => handleUpdateIngredient(idx, "qty", e.target.value)}
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-gray-300 text-xs"
                  />
                  <input
                    type="text"
                    value={ing.unit}
                    onChange={(e) => handleUpdateIngredient(idx, "unit", e.target.value)}
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-gray-300 text-xs"
                  />
                  <input
                    type="text"
                    value={ing.name}
                    onChange={(e) => handleUpdateIngredient(idx, "name", e.target.value)}
                    placeholder="Nome do ingrediente"
                    className="col-span-5 px-2 py-1.5 rounded-lg border border-gray-300 text-xs"
                  />
                  <input
                    type="text"
                    value={ing.category}
                    onChange={(e) => handleUpdateIngredient(idx, "category", e.target.value)}
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-gray-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveIngredient(idx)}
                    className="col-span-1 text-xs text-red-600 hover:underline text-center"
                  >
                    X
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Modo de preparo
              </label>
              <textarea
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full p-3 rounded-lg border border-gray-300 text-sm"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingRecipe}
                className="px-5 py-2.5 rounded-lg bg-green-700 text-white text-sm font-semibold hover:bg-green-800 disabled:opacity-50"
              >
                {savingRecipe ? "Salvando..." : "Salvar receita no Supabase"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
