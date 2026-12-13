export interface ProductCategory {
  id: string;
  label: string;
  emoji: string;
  storageHint: string;
  keywords: string[];
}

export const SUPERMARKET_CATEGORIES: ProductCategory[] = [
  {
    id: "hortifruti",
    label: "Hortifruti",
    emoji: "🥬",
    storageHint: "Fruteira / Gaveta da geladeira",
    keywords: [
      "banana", "maca", "maçã", "laranja", "limao", "limão", "tomate", "cebola",
      "alho", "batata", "cenoura", "alface", "couve", "cheiro verde", "coentro",
      "mamao", "mamão", "melancia", "uva", "abacaxi", "ovo", "ovos", "verdura", "legume", "fruta"
    ],
  },
  {
    id: "padaria",
    label: "Padaria & Matinais",
    emoji: "🥖",
    storageHint: "Armário / Porta-pães",
    keywords: [
      "pao", "pão", "bolo", "torrada", "biscoito", "bolacha", "cafe", "café",
      "cereal", "aveia", "granola", "achocolatado", "geleia", "geléia", "mel", "tapioca", "cuscuz"
    ],
  },
  {
    id: "mercearia",
    label: "Mercearia",
    emoji: "🛒",
    storageHint: "Armário seco / Despensa",
    keywords: [
      "arroz", "feijao", "feijão", "macarrao", "macarrão", "oleo", "óleo", "azeite",
      "acucar", "açúcar", "sal", "farinha", "trigo", "fuba", "fubá", "molho", "extrato",
      "milho", "ervilha", "atum", "sardinha", "tempero", "vinagre", "maionese", "ketchup"
    ],
  },
  {
    id: "acougue",
    label: "Açougue & Peixaria",
    emoji: "🥩",
    storageHint: "Geladeira (consumo rápido) / Freezer",
    keywords: [
      "carne", "frango", "peito", "coxa", "sobrecoxa", "bife", "alcatra", "patinho",
      "acem", "acém", "moida", "moída", "porco", "suina", "suína", "bisteca", "linguica",
      "linguiça", "calabresa", "bacon", "peixe", "tilapia", "tilápia", "salmao", "salmão", "camarao", "camarão"
    ],
  },
  {
    id: "frios",
    label: "Frios & Laticínios",
    emoji: "🧀",
    storageHint: "Geladeira",
    keywords: [
      "leite", "queijo", "mussarela", "mucarela", "prato", "presunto", "peito de peru",
      "iogurte", "manteiga", "margarina", "requeijao", "requeijão", "creme de leite",
      "leite condensado", "nata", "ricota", "cream cheese"
    ],
  },
  {
    id: "congelados",
    label: "Congelados",
    emoji: "🧊",
    storageHint: "Freezer / Congelador",
    keywords: [
      "congelado", "congelada", "sorvete", "polpa", "nuggets", "hamburguer", "hambúrguer",
      "lasanha", "pizza", "batata palito", "acai", "açaí", "pao de queijo", "pão de queijo"
    ],
  },
  {
    id: "bebidas",
    label: "Bebidas",
    emoji: "🥤",
    storageHint: "Armário / Geladeira",
    keywords: [
      "agua", "água", "suco", "refrigerante", "coca", "guarana", "guaraná", "cerveja",
      "vinho", "cha", "chá", "energetico", "energético", "isotonico", "isotônico", "agua de coco"
    ],
  },
  {
    id: "limpeza",
    label: "Limpeza",
    emoji: "🧹",
    storageHint: "Área de serviço / Lavanderia",
    keywords: [
      "sabao", "sabão", "detergente", "agua sanitaria", "água sanitária", "amaciante",
      "desinfetante", "esponja", "multiuso", "alcool", "álcool", "alvejante", "vassoura", "pano"
    ],
  },
  {
    id: "higiene",
    label: "Higiene & Perfumaria",
    emoji: "🧴",
    storageHint: "Banheiro / Armário de higiene",
    keywords: [
      "sabonete", "shampoo", "xampu", "condicionador", "creme dental", "pasta de dente",
      "escova", "papel higienico", "papel higiênico", "desodorante", "absorvente", "fralda",
      "cotonete", "algodao", "algodão", "hidratante", "barbear"
    ],
  },
  {
    id: "utilidades",
    label: "Utilidades & Pet",
    emoji: "📦",
    storageHint: "Armário geral / Área pet",
    keywords: [
      "saco de lixo", "papel toalha", "papel aluminio", "filme pvc", "guardanapo",
      "pilha", "lampada", "lâmpada", "racao", "ração", "petisco", "areia", "vela", "fosforo"
    ],
  },
];

export function detectCategoryByName(productName: string): string {
  const normalized = productName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (!normalized) return "mercearia";

  for (const cat of SUPERMARKET_CATEGORIES) {
    for (const kw of cat.keywords) {
      const cleanKw = kw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (normalized.includes(cleanKw)) {
        return cat.id;
      }
    }
  }
  return "mercearia";
}

export function getCategoryById(id?: string): ProductCategory {
  return (
    SUPERMARKET_CATEGORIES.find((c) => c.id === id) ||
    SUPERMARKET_CATEGORIES.find((c) => c.id === "mercearia")!
  );
}

export function getCategoryLabel(categoryId?: string): string {
  const found = SUPERMARKET_CATEGORIES.find((c) => c.id === categoryId);
  return found ? found.label : "Mercearia";
}
