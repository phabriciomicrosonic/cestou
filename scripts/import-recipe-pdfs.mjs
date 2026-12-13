import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { PDFParse } = require("pdf-parse");

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const TARGET_USER_ID = process.env.IMPORT_USER_ID || null; // null = receita publica (user_id IS NULL)
const BOOKS_DIR = path.resolve(process.cwd(), "livros-receitas");

const VALID_CATEGORIES = new Set([
  "hortifruti",
  "acougue",
  "laticinios",
  "padaria",
  "mercearia",
  "bebidas",
  "limpeza",
  "higiene",
  "congelados",
  "outros",
]);

const VALID_MEAL_TYPES = new Set([
  "cafe",
  "almoco",
  "lanche",
  "jantar",
  "sobremesa",
]);

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !OPENAI_API_KEY) {
  console.error(
    "Faltam variaveis no ambiente (.env): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e OPENAI_API_KEY."
  );
  process.exit(1);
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

function splitTextIntoChunks(text, maxChars = 7500) {
  const clean = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];

  const paragraphs = clean.split(/\n\s*\n/);
  const chunks = [];
  let current = "";

  for (const para of paragraphs) {
    if ((current + "\n\n" + para).length > maxChars && current.length > 0) {
      chunks.push(current.trim());
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function normalizeIngredient(raw) {
  const name = String(raw?.name || "").trim();
  if (!name) return null;

  const parsedQty = Number(String(raw?.qty ?? 1).replace(",", "."));
  const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
  const unit = String(raw?.unit || "un").trim() || "un";
  const catCandidate = String(raw?.category || "mercearia").toLowerCase().trim();
  const category = VALID_CATEGORIES.has(catCandidate) ? catCandidate : "mercearia";

  return { name, qty, unit, category };
}

async function extractRecipesFromChunk(chunkText, bookTitle) {
  const prompt = `Extraia todas as receitas culinarias completas presentes no trecho abaixo do livro "${bookTitle}".
Ignore indices, propagandas, introduções sem receita ou textos incompletos.
Retorne APENAS um JSON valido no formato:
{
  "recipes": [
    {
      "title": "Nome da receita",
      "meal_type": "almoco",
      "prep_time_minutes": 30,
      "servings": 4,
      "ingredients": [
        { "name": "Ingrediente", "qty": 2, "unit": "xíc", "category": "mercearia" }
      ],
      "instructions": "Modo de preparo claro e direto."
    }
  ]
}
Regras:
- meal_type deve ser um de: cafe, almoco, lanche, jantar, sobremesa.
- category em cada ingrediente deve ser um de: hortifruti, acougue, laticinios, padaria, mercearia, bebidas, limpeza, higiene, congelados, outros.
- qty deve ser numerico (ex: 1, 0.5, 200).

Trecho:
${chunkText}`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI HTTP ${res.status}: ${errText}`);
  }

  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content || "{}";
  const parsed = JSON.parse(content);
  const list = Array.isArray(parsed?.recipes) ? parsed.recipes : [];

  return list
    .map((r) => {
      const title = String(r?.title || "").trim();
      if (!title) return null;

      const mealRaw = String(r?.meal_type || "almoco").toLowerCase().trim();
      const meal_type = VALID_MEAL_TYPES.has(mealRaw) ? mealRaw : "almoco";

      const prepNum = Number(r?.prep_time_minutes);
      const prep_time_minutes =
        Number.isFinite(prepNum) && prepNum > 0 ? Math.round(prepNum) : 30;

      const servNum = Number(r?.servings);
      const servings = Number.isFinite(servNum) && servNum > 0 ? Math.round(servNum) : 2;

      const ingredients = Array.isArray(r?.ingredients)
        ? r.ingredients.map(normalizeIngredient).filter(Boolean)
        : [];

      const instructions = String(r?.instructions || "").trim();

      return {
        user_id: TARGET_USER_ID,
        title,
        meal_type,
        prep_time_minutes,
        servings,
        ingredients,
        instructions,
        source_book: bookTitle,
      };
    })
    .filter(Boolean);
}

async function insertRecipesToSupabase(rows) {
  if (rows.length === 0) return;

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
  if (!fs.existsSync(BOOKS_DIR)) {
    console.error(`Pasta nao encontrada: ${BOOKS_DIR}`);
    process.exit(1);
  }

  const pdfFiles = fs
    .readdirSync(BOOKS_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"));

  if (pdfFiles.length === 0) {
    console.log(`Nenhum arquivo .pdf encontrado em: ${BOOKS_DIR}`);
    return;
  }

  let totalInserted = 0;

  for (const fileName of pdfFiles) {
    const fullPath = path.join(BOOKS_DIR, fileName);
    const bookTitle = path.basename(fileName, path.extname(fileName));
    console.log(`\nLendo PDF: ${fileName}...`);

    const buffer = fs.readFileSync(fullPath);
    const extractedText = await extractTextFromPdfBuffer(buffer);
    const chunks = splitTextIntoChunks(extractedText);
    console.log(`  -> ${chunks.length} bloco(s) de texto extraido(s).`);

    for (let i = 0; i < chunks.length; i++) {
      console.log(`  -> Processando bloco ${i + 1}/${chunks.length} com IA...`);
      try {
        const extracted = await extractRecipesFromChunk(chunks[i], bookTitle);
        if (extracted.length > 0) {
          await insertRecipesToSupabase(extracted);
          totalInserted += extracted.length;
          console.log(`     +${extracted.length} receita(s) salva(s) no Supabase.`);
        } else {
          console.log("     Nenhuma receita completa identificada neste bloco.");
        }
      } catch (err) {
        console.error(`     Erro no bloco ${i + 1}:`, err instanceof Error ? err.message : err);
      }
    }
  }

  console.log(`\nConcluido! Total de receitas inseridas: ${totalInserted}`);
}

run();
