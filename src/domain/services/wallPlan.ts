// How big the wall is and how many posters it holds, from the surface the
// host runs us on and the room it gives. Pure, so every size decision is
// tested without a browser.
//
// The poster budget is the point: each poster is a decoded image held in
// memory for as long as the wall is on screen. A TV box or a phone gets a
// small, fixed number of them whatever the screen width, the desktop web
// a larger one.

export type Surface = "web" | "mobile" | "tv";

export interface WallPlanInput {
  surface: Surface;
  width: number;
  // The height the host suggests for the slot, when it gives one (TV).
  suggestedHeight?: number;
  // Device pixels per CSS pixel: a phone draws a 100 px card with 300 pixels.
  dpr?: number;
}

export interface WallPlan {
  height: number; // the slot height asked from the host
  rows: number;
  rowHeight: number; // poster height in px
  perRow: number; // distinct cards in one loop of a row
  posterCount: number; // distinct posters fetched for the whole wall
  posterWidth: number; // px width a poster image is shrunk to
  loadConcurrency: number; // posters fetched at the same time
}

const POSTER_ASPECT = 2 / 3;
const GAP = 12;
const PAD_Y = 14;
const CTA_ROOM = 52;

const BUDGET: Record<Surface, { posters: number; concurrency: number; maxImageWidth: number }> = {
  web: { posters: 60, concurrency: 6, maxImageWidth: 342 },
  mobile: { posters: 16, concurrency: 3, maxImageWidth: 342 },
  tv: { posters: 14, concurrency: 2, maxImageWidth: 400 },
};

export function normalizeSurface(raw: unknown): Surface {
  return raw === "tv" || raw === "mobile" ? raw : "web";
}

function slotHeight(surface: Surface, width: number, suggested?: number): number {
  if (surface === "tv") {
    const h = typeof suggested === "number" && suggested > 0 ? suggested : 320;
    return Math.round(Math.min(420, Math.max(260, h)));
  }
  if (width < 520) return 300;
  if (width < 900) return 340;
  if (width < 1500) return 400;
  return 440;
}

// A sandboxed frame may report a device pixel ratio of 1 on a dense screen,
// which would paint 70 px images on 210 device pixels: never plan below 2.
export function effectiveDpr(raw?: number): number {
  return Math.min(3, Math.max(2, raw || 1));
}

function rowGeometry(width: number, height: number, rows: number) {
  const rowHeight = Math.floor((height - 2 * PAD_Y - CTA_ROOM - GAP * (rows - 1)) / rows);
  const cardWidth = rowHeight * POSTER_ASPECT;
  // One loop of a row must be wider than the slot, or the same poster shows
  // twice on screen at once: two cards of margin push the copy off-screen.
  const perRow = Math.ceil(width / (cardWidth + GAP)) + 2;
  return { rowHeight, cardWidth, perRow };
}

export function planWall(input: WallPlanInput): WallPlan {
  const surface = input.surface;
  const width = Math.max(240, Math.floor(input.width || 800));
  const height = slotHeight(surface, width, input.suggestedHeight);
  const budget = BUDGET[surface];
  // Two rows when the budget fills both without repeating a poster on
  // screen, otherwise one row of bigger posters (a TV across the room).
  let rows = 2;
  let geo = rowGeometry(width, height, rows);
  if (rows * geo.perRow > budget.posters) {
    rows = 1;
    geo = rowGeometry(width, height, rows);
  }
  const { rowHeight, perRow, cardWidth } = geo;
  const posterCount = Math.min(rows * perRow, budget.posters);
  const dpr = effectiveDpr(input.dpr);
  const posterWidth = Math.min(budget.maxImageWidth, Math.round(cardWidth * dpr));
  return { height, rows, rowHeight, perRow, posterCount, posterWidth, loadConcurrency: budget.concurrency };
}

// Which poster each card of a row shows: rows read the selection one after
// the other and wrap around, so a small library still fills the wall and two
// neighbouring rows never start on the same poster.
export function rowSequence(row: number, perRow: number, posterCount: number): number[] {
  if (posterCount <= 0 || perRow <= 0) return [];
  const out: number[] = [];
  const start = (row * perRow) % posterCount;
  for (let k = 0; k < perRow; k++) out.push((start + k) % posterCount);
  return out;
}
