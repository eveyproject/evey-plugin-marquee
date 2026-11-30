// The poster wall in plain DOM: two rows of poster cards drifting in opposite
// directions, moved by one CSS animation per row (a compositor transform, no
// script per frame). The roulette walks a precomputed schedule with
// requestAnimationFrame and only toggles classes.
//
// Each row holds its card sequence twice and slides by exactly one sequence,
// so the loop is seamless. A poster index can therefore appear on several
// cards: every lookup goes through `cardsByIndex`.

import type { RenderPoster, SceneRenderer } from "../../domain/ports/SceneRenderer";
import type { Surface, WallPlan } from "../../domain/services/wallPlan";
import { rowSequence } from "../../domain/services/wallPlan";
import { planRouletteSpin } from "../../domain/services/roulette";
import { placeholderColorForId } from "../../domain/services/placeholderPalette";
import { WALL_CSS } from "./wallStyles";

// Seconds one card takes to drift by its own width: calm on the web, calmer
// on a TV where the wall is watched from a couch.
const SECONDS_PER_CARD: Record<Surface, number> = { web: 4.5, mobile: 4, tv: 6 };

function cssColor(id: string, shade: number): string {
  const [r, g, b] = placeholderColorForId(id);
  const f = (c: number) => Math.round(Math.min(1, c * shade) * 255);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

export class DomRenderer implements SceneRenderer {
  private root: HTMLElement | null = null;
  private wall: HTMLElement | null = null;
  private style: HTMLStyleElement | null = null;
  private surface: Surface = "web";
  private rows: HTMLElement[] = [];
  private cardsByIndex = new Map<number, HTMLElement[]>();
  private images = new Map<number, string>();
  private activateCb: ((index: number) => void) | null = null;
  private rafId = 0;
  private spinning = false;

  private onClick = (e: Event) => {
    const card = (e.target as HTMLElement | null)?.closest?.(".mq-card") as HTMLElement | null;
    if (!card || this.spinning) return;
    const index = Number(card.dataset.i);
    if (Number.isFinite(index)) this.activateCb?.(index);
  };

  private onKey = (e: KeyboardEvent) => this.moveFocus(e);

  mount(host: HTMLElement, surface: Surface): void {
    this.surface = surface;
    const style = document.createElement("style");
    style.textContent = WALL_CSS;
    document.head.appendChild(style);
    this.style = style;

    const root = document.createElement("div");
    root.className = `mq-wall-root mq-${surface}`;
    const wall = document.createElement("div");
    wall.className = "mq-wall";
    root.appendChild(wall);
    const bulbs = document.createElement("div");
    bulbs.className = "mq-bulbs";
    root.appendChild(bulbs);
    host.appendChild(root);
    this.root = root;
    this.wall = wall;

    root.addEventListener("click", this.onClick);
    document.addEventListener("keydown", this.onKey);
  }

  setWall(plan: WallPlan, posters: RenderPoster[]): void {
    const wall = this.wall;
    const root = this.root;
    if (!wall || !root) return;
    this.cancelSpin();
    wall.textContent = "";
    this.rows = [];
    this.cardsByIndex.clear();
    this.images.clear();
    root.style.setProperty("--mq-row-h", `${plan.rowHeight}px`);
    if (posters.length === 0) return;

    const secondsPerCard = SECONDS_PER_CARD[this.surface];
    for (let r = 0; r < plan.rows; r++) {
      const row = document.createElement("div");
      row.className = "mq-row";
      row.dataset.row = String(r);
      const track = document.createElement("div");
      track.className = "mq-track";
      track.style.animationDuration = `${Math.round(plan.perRow * secondsPerCard)}s`;
      if (r % 2 === 1) track.style.animationDirection = "reverse";
      // A different phase per row, so the two rows never move in lockstep.
      track.style.animationDelay = `${-Math.round(plan.perRow * secondsPerCard * (r * 0.37))}s`;
      const seq = rowSequence(r, plan.perRow, posters.length);
      for (let copy = 0; copy < 2; copy++) {
        for (const index of seq) {
          track.appendChild(this.makeCard(index, posters[index], copy === 1));
        }
      }
      row.appendChild(track);
      wall.appendChild(row);
      this.rows.push(row);
    }
  }

  setPosterImage(index: number, url: string): void {
    if (!url) return;
    this.images.set(index, url);
    for (const card of this.cardsByIndex.get(index) ?? []) {
      const img = card.querySelector("img");
      if (!img) continue;
      img.onload = () => card.classList.add("mq-loaded");
      img.src = url;
    }
  }

  imageFor(index: number): string {
    return this.images.get(index) ?? "";
  }

  runRoulette(seed: number, onLanded: (index: number) => void): boolean {
    if (this.spinning || !this.root) return false;
    const candidates = this.visibleCards();
    if (candidates.length === 0) return false;
    const plan = planRouletteSpin(candidates.length, seed);
    if (plan.winnerIndex < 0) return false;

    this.spinning = true;
    this.root.classList.add("mq-spinning");
    let lit: HTMLElement | null = null;
    let step = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      while (step < plan.steps.length - 1 && plan.steps[step + 1].atMs <= elapsed) step++;
      const card = candidates[plan.steps[step].index];
      if (card !== lit) {
        lit?.classList.remove("mq-lit");
        card.classList.add("mq-lit");
        lit = card;
      }
      if (elapsed >= plan.totalDurationMs) {
        this.rafId = 0;
        card.classList.add("mq-won");
        this.spinning = false;
        onLanded(Number(card.dataset.i));
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    return true;
  }

  resetRoulette(): void {
    this.cancelSpin();
  }

  setPaused(paused: boolean): void {
    this.root?.classList.toggle("mq-paused", paused);
  }

  onActivate(cb: (index: number) => void): void {
    this.activateCb = cb;
  }

  dispose(): void {
    this.cancelSpin();
    this.root?.removeEventListener("click", this.onClick);
    document.removeEventListener("keydown", this.onKey);
    this.root?.remove();
    this.style?.remove();
    this.root = null;
    this.wall = null;
    this.rows = [];
    this.cardsByIndex.clear();
    this.images.clear();
  }

  // ---- internals ----------------------------------------------------------

  private makeCard(index: number, poster: RenderPoster, isCopy: boolean): HTMLElement {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "mq-card";
    card.dataset.i = String(index);
    // The second copy of a row is only there for the loop: a screen reader
    // or the Tab key would otherwise meet every poster twice.
    if (isCopy) {
      card.setAttribute("aria-hidden", "true");
      card.tabIndex = -1;
    }
    card.setAttribute("aria-label", poster.year ? `${poster.title} (${poster.year})` : poster.title);
    card.style.background = `linear-gradient(160deg, ${cssColor(poster.id, 1.25)}, ${cssColor(poster.id, 0.45)})`;

    const ph = document.createElement("span");
    ph.className = "mq-ph";
    ph.textContent = poster.title;
    card.appendChild(ph);

    const img = document.createElement("img");
    img.alt = "";
    img.decoding = "async";
    img.draggable = false;
    card.appendChild(img);

    const cap = document.createElement("span");
    cap.className = "mq-cap";
    const t = document.createElement("span");
    t.className = "mq-cap-title";
    t.textContent = poster.title;
    cap.appendChild(t);
    if (poster.year) {
      const y = document.createElement("span");
      y.className = "mq-cap-year";
      y.textContent = String(poster.year);
      cap.appendChild(y);
    }
    card.appendChild(cap);

    const list = this.cardsByIndex.get(index);
    if (list) list.push(card);
    else this.cardsByIndex.set(index, [card]);
    return card;
  }

  private cancelSpin(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.spinning = false;
    this.root?.classList.remove("mq-spinning");
    this.root?.querySelectorAll(".mq-lit, .mq-won").forEach((el) => el.classList.remove("mq-lit", "mq-won"));
  }

  // Cards fully inside the wall right now, in reading order. The roulette
  // freezes the rows (CSS) so this snapshot stays true while it spins.
  private visibleCards(): HTMLElement[] {
    const root = this.root;
    if (!root) return [];
    const box = root.getBoundingClientRect();
    const out: HTMLElement[] = [];
    for (const row of this.rows) {
      row.querySelectorAll<HTMLElement>(".mq-card").forEach((card) => {
        const r = card.getBoundingClientRect();
        if (r.width > 0 && r.left >= box.left && r.right <= box.right) out.push(card);
      });
    }
    return out;
  }

  // Remote and keyboard: the arrows walk the cards on screen (spatially, the
  // rows keep drifting), Enter is the button's own click.
  private moveFocus(e: KeyboardEvent): void {
    const key = e.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown") return;
    const root = this.root;
    if (!root || this.spinning) return;
    const active = document.activeElement as HTMLElement | null;
    const visible = this.visibleCards();
    if (visible.length === 0) return;
    const current = active && active.classList?.contains("mq-card") ? active : null;

    if (!current) {
      // Nothing focused on the wall yet: Down from the top enters it, an arrow
      // from the CTA climbs back into the bottom row.
      const fromCta = !!active?.closest?.(".mq-cta-bar");
      if (fromCta && key !== "ArrowUp") return;
      const lastRow = String(this.rows.length - 1);
      const pool = fromCta ? visible.filter((c) => c.closest<HTMLElement>(".mq-row")?.dataset.row === lastRow) : visible;
      this.focusCard(this.nearestTo(pool, box(root).left + box(root).width / 2), e);
      return;
    }

    const rowOf = (c: HTMLElement) => Number(c.closest<HTMLElement>(".mq-row")?.dataset.row ?? 0);
    const cur = current.getBoundingClientRect();
    const cx = cur.left + cur.width / 2;
    const row = rowOf(current);
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const sameRow = visible.filter((c) => rowOf(c) === row && c !== current);
      const dir = key === "ArrowRight" ? 1 : -1;
      const ahead = sameRow.filter((c) => {
        const r = c.getBoundingClientRect();
        return (r.left + r.width / 2 - cx) * dir > 0;
      });
      if (ahead.length) this.focusCard(this.nearestTo(ahead, cx), e);
      else e.preventDefault();
      return;
    }
    const target = row + (key === "ArrowDown" ? 1 : -1);
    if (target >= this.rows.length) {
      const cta = root.ownerDocument.querySelector<HTMLElement>(".mq-cta");
      if (cta) {
        e.preventDefault();
        cta.focus();
      }
      return;
    }
    if (target < 0) return;
    const pool = visible.filter((c) => rowOf(c) === target);
    if (pool.length) this.focusCard(this.nearestTo(pool, cx), e);
  }

  private nearestTo(cards: HTMLElement[], x: number): HTMLElement | null {
    let best: HTMLElement | null = null;
    let bestD = Infinity;
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - x);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private focusCard(card: HTMLElement | null, e: KeyboardEvent): void {
    if (!card) return;
    e.preventDefault();
    card.focus({ preventScroll: true });
  }
}

function box(el: HTMLElement): DOMRect {
  return el.getBoundingClientRect();
}
