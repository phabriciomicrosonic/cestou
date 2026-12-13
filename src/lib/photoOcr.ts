import Tesseract from "tesseract.js";

export interface ExtractedProductInfo {
  name: string;
  price: string;
  previewUrl: string;
}

function resizeImageForOcr(file: File, maxSide = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > height && width > maxSide) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else if (height >= width && height > maxSide) {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function extractProductFromPhoto(file: File): Promise<ExtractedProductInfo> {
  const previewUrl = await resizeImageForOcr(file, 900);

  const result = await Tesseract.recognize(previewUrl, "por");
  const rawText = result.data.text || "";

  // Procura padrões de preço como R$ 12,99 ou 12,99 ou 12.99
  const priceMatches = rawText.match(/(?:R\$\s*)?(\d{1,4}[,.]\d{2})/gi) || [];
  let bestPrice = "";
  if (priceMatches.length > 0) {
    const cleanedNumbers = priceMatches
      .map((m) => parseFloat(m.replace(/[^\d,.]/g, "").replace(",", ".")))
      .filter((n) => !isNaN(n) && n > 0 && n < 5000);

    if (cleanedNumbers.length > 0) {
      bestPrice = cleanedNumbers[0].toFixed(2);
    }
  }

  // Pega a linha mais significativa de texto (sem ser apenas números ou símbolos) para o nome
  const lines = rawText
    .split("\n")
    .map((l) => l.replace(/[^a-zA-ZÀ-ÿ0-9\s%./-]/g, "").trim())
    .filter((l) => l.length >= 3 && !/^\d+[,.]?\d*$/.test(l));

  const bestName = lines[0] ? lines[0].slice(0, 45) : "";

  return {
    name: bestName,
    price: bestPrice,
    previewUrl,
  };
}
