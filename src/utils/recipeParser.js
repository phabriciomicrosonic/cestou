export function parsePastedRecipe(rawText, defaultBook = "Colado Manualmente") {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (!lines.length) return null;

  let title = "Receita sem título";
  let startIdx = 0;

  // Se a primeira linha não for "Ingredientes" nem "Modo de preparo", assume como título
  if (!/^(ingredientes?|modo de preparo|preparo|como fazer|instru[cç][oõ]es)\s*:?$/i.test(lines[0])) {
    title = lines[0].replace(/^[-•*#\d.)]+\s*/, "").trim();
    startIdx = 1;
  }

  const ingredients = [];
  const instructionLines = [];
  let section = "auto"; // auto | ingredients | instructions

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];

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

    // Tenta interpretar linha de ingrediente enquanto não entrou claramente no preparo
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
    title,
    meal_type: detectMealType(title, defaultBook),
    prep_time_minutes: 25,
    servings: 2,
    ingredients,
    instructions: instructionLines.join(" ").trim(),
    source_book: defaultBook,
  };
}