import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { PDFParse } = require("pdf-parse");

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TARGET_USER_ID = process.env.IMPORT_USER_ID || null;
const BOOKS_DIR = path.resolve(process.cwd(), "livros-receitas");

const CATEGORY_RULES = [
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

function detectCategory(text) {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  for (const rule of CATEGORY_RULES) {
    if (rule.words.some((w) => clean.includes(w))) return rule.id;
  }
  return "mercearia";
}

function detectMealType(title, bookTitle) {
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

function parseIngredientLine(line) {
  const cleaned = line.replace(/^[-•*▪◦\d.)]+\s*/, "").trim();
  if (cleaned.length < 2) return null;

  const qtyMatch = cleaned.match(/^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*(kg|g|gr|ml|l|lt|xíc(?:ara)?s?|col(?:her)?(?: de (?:sopa|cha|chá))?s?|un(?:idade)?s?|fatia(?:s)?|dente(?:s)?|ramo(?:s)?|pitada)?\s*(?:de\s+)?(.+)$/i);

  let qty = 1;
  let unit = "un";
  let name = cleaned;

  if (qtyMatch) {
    const rawQty = qtyMatch[1].replace(/\s+/g, "").replace(",", ".");
    if (rawQty.includes("/")) {
      const [num, den] = rawQty.split("/").map(Number);
      if (den) qty = Number((num / den).toFixed(2));
    } else {
      const n = Number(rawQty);
      if (Number.isFinite(n) && n > 0) qty = n;
    }
    if (qtyMatch[2]) {
      const u = qtyMatch[2].toLowerCase();
      if (u.startsWith("col")) unit = "col";
      else if (u.startsWith("xic") || u.startsWith("xíc")) unit = "xíc";
      else if (u === "gr") unit = "g";
      else if (u === "lt") unit = "L";
      else unit = u;
    }
    name = qtyMatch[3].trim();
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

function extractRecipesHeuristic(text, bookTitle) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const recipes = [];
  let current = null;
  let section = "none"; // ingredients | instructions

  const flush = () => {
    if (!current) return;
    const hasContent = current.ingredients.length > 0 || current.instructions.trim().length > 10;
    if (current.title && hasContent) {
      recipes.push({
        user_id: TARGET_USER_ID,
        title: current.title,
        meal_type: detectMealType(current.title, bookTitle),
        prep_time_minutes: 25,
        servings: 2,
        ingredients: current.ingredients,
        instructions: current.instructions.trim(),
        source_book: bookTitle,
      });
    }
    current = null;
    section = "none";
  };

  for (const line of lines) {
    if (/^ingredientes?\s*:?$/i.test(line)) {
      section = "ingredients";
      continue;
    }
    if (/^(modo de preparo|preparo|como fazer|instrucoes|instruções)\s*:?$/i.test(line)) {
      section = "instructions";
      continue;
    }

    const looksLikeTitle =
      line.length >= 4 &&
      line.length <= 75 &&
      !/[.!?;]$/.test(line) &&
      !/^\d+\s*(g|kg|ml|l|xíc|col|un)/i.test(line) &&
      !/^(sumario|sumário|indice|índice|introducao|introdução|capitulo|capítulo|pagina|página)/i.test(line) &&
      (line === line.toUpperCase() || /^[A-ZÀ-Ú][a-zà-ú0-9]+(?:\s+[A-Za-zÀ-ÿ0-9]+){1,6}$/.test(line));

    if (looksLikeTitle && (!current || (current.ingredients.length >= 2 && current.instructions.length >= 20))) {
      flush();
      current = {
        title: line.replace(/\s+/g, " ").trim(),
        ingredients: [],
        instructions: "",
      };
      section = "ingredients";
      continue;
    }

    if (!current) continue;

    if (section === "ingredients") {
      if (line.length <= 120 && !/[.!?]$/.test(line)) {
        const ing = parseIngredientLine(line);
        if (ing) {
          current.ingredients.push(ing);
          continue;
        }
      }
      section = "instructions";
    }

    if (section === "instructions") {
      current.instructions += (current.instructions ? " " : "") + line;
    }
  }

  flush();
  return recipes;
}

async function extractTextFromPdfBuffer(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return String(result?.text || "");
  } finally {
    await parser.destroy();
  }
}

async function insertRecipesToSupabase(rows) {
  if (!rows.length) return;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/recipes`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase REST HTTP ${res.status}: ${errText}`);
  }
}

async function run() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente.");
    process.exit(1);
  }
  if (!fs.existsSync(BOOKS_DIR)) {
    console.error(`Pasta nao encontrada: ${BOOKS_DIR}`);
    process.exit(1);
  }

  const pdfFiles = fs.readdirSync(BOOKS_DIR).filter((f) => f.toLowerCase().endsWith(".pdf"));
  if (!pdfFiles.length) {
    console.log("Nenhum PDF encontrado em livros-receitas.");
    return;
  }

  let total = 0;
  for (const fileName of pdfFiles) {
    const fullPath = path.join(BOOKS_DIR, fileName);
    const bookTitle = path.basename(fileName, path.extname(fileName));
    const buffer = fs.readFileSync(fullPath);
    const text = await extractTextFromPdfBuffer(buffer);
    const recipes = extractRecipesHeuristic(text, bookTitle);
    console.log(`${fileName}: ${recipes.length} receita(s) identificada(s) localmente.`);
    if (recipes.length > 0) {
      await insertRecipesToSupabase(recipes);
      total += recipes.length;
    }
  }

  console.log(`\nTotal inserido no Supabase sem API externa: ${total}`);
}

run();
