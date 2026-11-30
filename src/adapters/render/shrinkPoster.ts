// Shrinks a poster data URL to the width the wall really draws it at.
//
// A native host may relay the full-size artwork (often 2000x3000, about 24 MB
// once decoded). Kept as is on every card, a wall of them is hundreds of MB
// of decoded images on a 2 GB TV box. Drawn once into a small 2D canvas, the
// big image and its string can be released right away; only the small JPEG
// stays. Any failure along the way keeps the original: a big poster beats a
// missing one.

export async function shrinkPoster(url: string, targetWidth: number): Promise<string> {
  if (!url || typeof document === "undefined" || typeof Image === "undefined") return url;
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  try {
    if (typeof img.decode === "function") await img.decode();
    else await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("load")); });
  } catch {
    return url;
  }
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  // Already small (the web host shrinks to 320 px): nothing to gain.
  if (!w || !h || w <= targetWidth * 1.25) return url;
  const cw = Math.max(1, Math.round(targetWidth));
  const ch = Math.max(1, Math.round((h * cw) / w));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return url;
  ctx.drawImage(img, 0, 0, cw, ch);
  img.src = "";
  try {
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return url;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
