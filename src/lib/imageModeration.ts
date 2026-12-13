const BLOCKED_KEYWORDS = [
  "nsfw",
  "porn",
  "xxx",
  "nude",
  "naked",
  "erotic",
  "sex",
  "hentai",
  "gore",
];

export function hasBlockedUrlOrName(value: string): boolean {
  const lower = (value || "").toLowerCase();
  return BLOCKED_KEYWORDS.some((word) => lower.includes(word));
}

export function detectSkinToneRatio(img: HTMLImageElement): number {
  try {
    const sampleSize = 64;
    const canvas = document.createElement("canvas");
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return 0;
    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

    let skinPixels = 0;
    let totalPixels = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const a = data[i + 3] ?? 0;
      if (a < 30) continue;
      totalPixels++;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const isSkin =
        r > 95 &&
        g > 40 &&
        b > 20 &&
        max - min > 15 &&
        Math.abs(r - g) > 15 &&
        r > g &&
        r > b;

      if (isSkin) skinPixels++;
    }

    if (totalPixels === 0) return 0;
    return skinPixels / totalPixels;
  } catch {
    return 0;
  }
}

export function isImageImproper(img: HTMLImageElement, src = ""): boolean {
  if (hasBlockedUrlOrName(src)) return true;
  const ratio = detectSkinToneRatio(img);
  return ratio > 0.42;
}
