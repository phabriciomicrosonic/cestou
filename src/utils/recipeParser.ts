export type MealType = "lanche" | "almoco" | "jantar" | "sobremesa";

export interface ParsedIngredient {
  name: string;
  qty: number;
  unit: string;
  category: string;
}

export interface ParsedRecipe {
  user_id: string | null;
  title: string;
  meal_type: MealType;
  prep_time_minutes: number;
  servings: number;
  ingredients: ParsedIngredient[];
  instructions: string;
  source_book: string;
}

const CATEGORY_RULES: Array<{ id: string; words: string[] }> = [
  { id: "acougue", words: ["frango", "carne", "boi", "bovina", "suina", "porco", "linguica", "bacon", "peixe", "atum", "salmao", "camarao", "ovo", "ovos"] },
  { id: "laticinios", words: ["leite", "queijo", "mussarela", "parmesao", "requeijao", "manteiga", "iogurte", "creme de leite", "leite condensado", "nata"] },
  { id: "hortifruti", words: ["banana", "maca", "laranja", "limao", "tomate", "cebola", "alho", "batata", "cenoura", "alface", "couve", "abacate", "morango", "cheiro verde", "coentro", "salsinha", "abobrinha", "berinjela"] },
  { id: "padaria", words: ["pao", "torrada", "bolo", "biscoito", "bolacha", "massa de pastel", "fermento"] },
  { id: "bebidas", words: ["cafe", "cha", "suco", "agua", "refrigerante", "vinho", "cerveja"] },
  { id: "congelados", words: ["congelado", "sorvete", "polpa", "nuggets", "lasanha congelada"] },
  { id: "limpeza", words: ["detergente", "sabao", "agua sanitaria", "desinfetante", "esponja"] },
  { id: "higiene", words: ["shampoo", "sabonete", "creme dental", "papel higienico"] },
  { id: "mercearia", words: ["arroz", "feijao", "acucar", "sal", "oleo", "azeite", "farinha", "aveia", "amendoim", "pasta de amendoim", "macarrao", "milho", "fuba", "polvilho", "chocolate", "cacau", "mel", "whey", "creatina"] },
];

export function detectCategory(text: string): string {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  for (const rule of CATEGORY_RULES) {
    if (rule.words.some((w) => clean.includes(w))) return rule.id;
  }
  return "mercearia";
}

export function detectMealType(title: string, bookTitle = ""): MealType {
  const combo = `${title} ${bookTitle}`.toLowerCase();
  if (/bolo|doce|brigadeiro|pudim|mousse|torta doce|sorvete|junina|cocada|pamonha/.test(combo)) {
    return /junina/.test(combo) ? "lanche" : "sobremesa";
  }
  if (/cafe|panqueca|mingau|vitamina|smoothie|pre-treino|pre treino|lanche|tapioca|crepioca/.test(combo)) {
    return "lanche";
  }
  if (/sopa|caldo|jantar/.test(combo)) return "jantar";
  return "almoco";
}

export function parseIngredientLine(line: string): ParsedIngredient | null {
  const cleaned = line.replace(/^[-•*▪◦\d.)]+\s*/, "").trim();
  if (cleaned.length < 2) return null;

  const qtyMatch = cleaned.match(
    /^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*(kg|g|gr|ml|l|lt|xíc(?:ara)?s?|col(?:her)?(?: de (?:sopa|cha|chá))?s?|un(?:idade)?s?|fatia(?:s)?|dente(?:s)?|ramo(?:s)?|pitada)?\s*(?:de\s+)?(.+)$/i
  );

  let qty = 1;
  let unit = "un";
  let name = cleaned;

  if (qtyMatch) {
    const rawQtyPart = qtyMatch[1];
    if (rawQtyPart) {
      const rawQty = rawQtyPart.replace(/\s+/g, "").replace(",", ".");
      if (rawQty.includes("/")) {
        const [numStr, denStr] = rawQty.split("/");
        const num = Number(numStr);
        const den = Number(denStr);
        if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
          qty = Number((num / den).toFixed(2));
        }
      } else {
        const n = Number(rawQty);
        if (Number.isFinite(n) && n > 0) qty = n;
      }
    }

    const rawUnitPart = qtyMatch[2];
    if (rawUnitPart) {
      const u = rawUnitPart.toLowerCase();
      if (u.startsWith("col")) unit = "col";
      else if (u.startsWith("xic") || u.startsWith("xíc")) unit = "xíc";
      else if (u === "gr") unit = "g";
      else if (u === "lt") unit = "L";
      else unit = u;
    }

    const rawNamePart = qtyMatch[3];
    if (rawNamePart) {
      name = rawNamePart.trim();
    }
  }

  name = name.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  if (!name) return null;

  return {
    name,
    qty,
    unit,
    category: detectCategory(name),
  };
}

export function parsePastedRecipe(
  rawText: string,
  defaultBook = "Colado Manualmente",
  userId: string | null = null
): ParsedRecipe | null {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l): l is string => l.length > 0);

  if (!lines.length) return null;

  let title = "Receita sem título";
  let startIdx = 0;

  const firstLine = lines[0] ?? "";
  if (!/^(ingredientes?|modo de preparo|preparo|como fazer|instru[cç][oõ]es)\s*:?$/i.test(firstLine)) {
    title = firstLine.replace(/^[-•*#\d.)]+\s*/, "").trim() || "Receita sem título";
    startIdx = 1;
  }

  const ingredients: ParsedIngredient[] = [];
  const instructionLines: string[] = [];
  let section: "auto" | "ingredients" | "instructions" = "auto";

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (!line) continue;

    if (/^ingredientes?\s*:?$/i.test(line)) {
      section = "ingredients";
      continue;
    }

    if (/^(modo de preparo|preparo|como fazer|instru[cç][oõ]es)\s*:?$/i.test(line)) {
      section = "instructions";
      continue;
    }

    if (section === "instructions") {
      instructionLines.push(line);
      continue;
    }

    const maybeIngredient = parseIngredientLine(line);
    const looksLikeInstructionSentence =
      line.length > 110 ||
      /^(misture|bata|leve|asse|cozinhe|sirva|em uma tigela|no liquidificador|adicione|coloque|aque[cç]a)\b/i.test(line);

    if (maybeIngredient && !looksLikeInstructionSentence && instructionLines.length === 0) {
      ingredients.push(maybeIngredient);
      section = "ingredients";
    } else {
      section = "instructions";
      instructionLines.push(line);
    }
  }

  return {
    user_id: userId,
    title,
    meal_type: detectMealType(title, defaultBook),
    prep_time_minutes: 25,
    servings: 2,
    ingredients,
    instructions: instructionLines.join(" ").trim(),
    source_book: defaultBook,
  };
}
