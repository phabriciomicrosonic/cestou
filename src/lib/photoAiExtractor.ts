import { supabase } from "@/integrations/supabase/client";
import { extractProductFromPhoto } from "./photoOcr";
import { detectCategoryByName, SUPERMARKET_CATEGORIES } from "./categories";

export interface ExtractedProductData {
  name: string;
  brand?: string;
  packageSize?: string;
  price: string;
  category: string;
  previewUrl: string;
  source: "ai" | "ocr-fallback";
}

async function fileToBase64(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const VALID_CATEGORIES = new Set(SUPERMARKET_CATEGORIES.map((c) => c.id));

export async function extractSmartProductData(file: File): Promise<ExtractedProductData> {
  const ocrResult = await extractProductFromPhoto(file);
  const fallbackCategory = detectCategoryByName(ocrResult.name || "");

  if (supabase && typeof navigator !== "undefined" && navigator.onLine) {
    try {
      const imageBase64 = await fileToBase64(file);
      const { data, error } = await supabase.functions.invoke("extract-product-info", {
        body: {
          imageBase64,
          mimeType: file.type || "image/jpeg",
          rawText: ocrResult.rawText || "",
        },
      });

      if (!error && data && typeof data === "object") {
        const brandPart = data.brand ? String(data.brand).trim() : "";
        const namePart = data.name ? String(data.name).trim() : ocrResult.name || "";
        const sizePart = data.packageSize ? String(data.packageSize).trim() : "";

        const composedName = [
          brandPart && !namePart.toLowerCase().includes(brandPart.toLowerCase())
            ? `${namePart} ${brandPart}`
            : namePart,
          sizePart && !namePart.toLowerCase().includes(sizePart.toLowerCase())
            ? `(${sizePart})`
            : "",
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        const cleanPrice = data.price
          ? String(data.price).replace(/[^\d.,]/g, "").replace(",", ".")
          : ocrResult.price || "";

        const aiCategory =
          data.category && VALID_CATEGORIES.has(String(data.category))
            ? String(data.category)
            : detectCategoryByName(composedName || namePart);

        if (composedName || cleanPrice) {
          return {
            name: composedName || namePart,
            brand: brandPart || undefined,
            packageSize: sizePart || undefined,
            price: cleanPrice,
            category: aiCategory,
            previewUrl: ocrResult.previewUrl,
            source: "ai",
          };
        }
      }
    } catch {
      // Fallback para OCR local sem interromper o fluxo
    }
  }

  return {
    name: ocrResult.name || "",
    price: ocrResult.price || "",
    category: fallbackCategory,
    previewUrl: ocrResult.previewUrl,
    source: "ocr-fallback",
  };
}
