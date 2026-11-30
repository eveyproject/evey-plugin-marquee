// Application layer: orchestrates ports around the domain.
//   init -> plan the wall for this surface -> load the caller's library ->
//   pick a seeded sample of posters -> build the wall -> stream the poster
//   images in, a few at a time.
// The wall shows up at once with coloured placeholders; posters fade in as
// they arrive. All timers and listeners are owned here and released in
// dispose().

import type { HostBridge, HostInit } from "../domain/ports/HostBridge";
import type { SceneRenderer } from "../domain/ports/SceneRenderer";
import type { MediaSummary } from "../domain/model/media";
import { selectWallPosters } from "../domain/services/posterSelection";
import { effectiveDpr, planWall, type WallPlan } from "../domain/services/wallPlan";
import { runPool } from "../domain/services/pool";
import { translate } from "../i18n/labels";
import { createOverlay, type OverlayHandle } from "../ui/overlay";

// Long-open dashboard tabs still occasionally pick up newly added titles.
const LIBRARY_REFRESH_MS = 30 * 60 * 1000;

// How long the elected winner is held before its page opens by itself: long
// enough to decide "watch it, or spin again".
const WINNER_HOLD_MS = 8000;

// CSS width of the pick card's poster at most (see overlay .mq-pick-poster).
const PICK_POSTER_CSS_WIDTH = 200;

export interface Deps {
  renderer: SceneRenderer;
  bridge: HostBridge;
  // Turns the relayed poster into the small image the card draws.
  shrink?: (url: string, width: number) => Promise<string>;
}

export class MarqueeApp {
  private overlay: OverlayHandle | null = null;
  private init: HostInit | null = null;
  private plan: WallPlan | null = null;
  private library: MediaSummary[] = [];
  private posters: MediaSummary[] = [];
  private posterCache = new Map<string, string>();
  private seed = 0;
  private generation = 0;

  private spinning = false;
  private picking = false;
  private pickedId = "";
  private countdownTimer = 0;
  private landDeadline = 0;

  private refreshTimer = 0;
  private resizeTimer = 0;
  private observer: IntersectionObserver | null = null;
  private offscreen = false;
  private disposed = false;
  private booted = false;

  private onPageHide = () => this.dispose();
  private onResize = () => {
    clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => this.replan(), 200);
  };
  private onVisible = () => this.updatePaused();

  constructor(private deps: Deps) {}

  start(): void {
    this.deps.bridge.onReady((init) => void this.boot(init));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.generation++;
    clearInterval(this.refreshTimer);
    clearInterval(this.countdownTimer);
    clearTimeout(this.resizeTimer);
    this.observer?.disconnect();
    window.removeEventListener("pagehide", this.onPageHide);
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.deps.renderer.dispose();
    this.overlay?.dispose();
    this.overlay = null;
    this.posterCache.clear();
  }

  // ---- internals ----------------------------------------------------------

  private async boot(init: HostInit): Promise<void> {
    if (this.booted) return;
    this.booted = true;
    this.init = init;

    document.documentElement.style.background = "transparent";
    document.body.style.margin = "0";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    const overlay = createOverlay(document.body, init.surface);
    this.overlay = overlay;
    this.deps.renderer.mount(overlay.sceneHost, init.surface);
    overlay.setCtaLabel(translate("cta", init.locale));
    overlay.onCtaClick(() => this.spin());
    overlay.setWatchLabel(translate("watch_now", init.locale));
    overlay.setKicker(translate("tonight", init.locale));
    overlay.onWatch(() => this.watchPicked());
    overlay.onCancel(() => this.cancel());
    this.deps.renderer.onActivate((index) => this.activate(index));

    this.plan = this.computePlan();
    this.deps.bridge.resize(this.plan.height);

    window.addEventListener("resize", this.onResize);
    window.addEventListener("pagehide", this.onPageHide);
    document.addEventListener("visibilitychange", this.onVisible);
    if (typeof IntersectionObserver !== "undefined") {
      this.observer = new IntersectionObserver((entries) => {
        this.offscreen = entries.every((e) => !e.isIntersecting);
        this.updatePaused();
      });
      this.observer.observe(document.body);
    }

    await this.loadLibrary(true);
    if (this.disposed) return;
    this.refreshTimer = window.setInterval(() => {
      if (!this.spinning && !this.picking) void this.loadLibrary(true);
    }, LIBRARY_REFRESH_MS);
  }

  private computePlan(): WallPlan {
    const width = window.innerWidth || document.documentElement.clientWidth || 800;
    return planWall({
      surface: this.init?.surface ?? "web",
      width,
      suggestedHeight: this.init?.suggestedHeight,
      dpr: window.devicePixelRatio || 1,
    });
  }

  private updatePaused(): void {
    this.deps.renderer.setPaused(document.hidden || this.offscreen);
  }

  private replan(): void {
    if (this.disposed) return;
    const next = this.computePlan();
    const prev = this.plan;
    this.plan = next;
    if (prev && prev.height !== next.height) this.deps.bridge.resize(next.height);
    if (prev && prev.rows === next.rows && prev.perRow === next.perRow && prev.rowHeight === next.rowHeight) return;
    if (this.spinning || this.picking) return;
    this.buildWall();
  }

  private async loadLibrary(reseed: boolean): Promise<void> {
    if (this.disposed || !this.overlay) return;
    const items = await this.deps.bridge.listMedia();
    if (this.disposed) return;
    this.library = items;
    if (reseed) this.seed = (Date.now() ^ (items.length * 2654435761)) >>> 0;
    this.buildWall();
  }

  private buildWall(): void {
    const overlay = this.overlay;
    const plan = this.plan;
    if (!overlay || !plan) return;
    const gen = ++this.generation;

    this.posters = selectWallPosters(this.library, plan.posterCount, this.seed);
    if (this.posters.length === 0) {
      overlay.setEmptyMessage(translate("empty", this.init?.locale));
      this.deps.renderer.setWall(plan, []);
      return;
    }
    overlay.setEmptyMessage(null);
    this.deps.renderer.setWall(
      plan,
      this.posters.map((p) => ({ id: p.id, title: p.title, year: p.year })),
    );

    // Only the posters still on the wall stay cached.
    const keep = new Set(this.posters.map((p) => p.id));
    for (const id of Array.from(this.posterCache.keys())) if (!keep.has(id)) this.posterCache.delete(id);

    const shrink = this.deps.shrink;
    void runPool(
      this.posters,
      plan.loadConcurrency,
      async (poster, index) => {
        let url = this.posterCache.get(poster.id);
        if (url === undefined) {
          const raw = await this.deps.bridge.readPoster(poster.id);
          if (gen !== this.generation) return;
          url = raw && shrink ? (await shrink(raw, plan.posterWidth).catch(() => raw)) || raw : raw;
          if (gen !== this.generation) return;
          this.posterCache.set(poster.id, url);
        }
        this.deps.renderer.setPosterImage(index, url);
      },
      () => gen !== this.generation || this.disposed,
    );
  }

  // "Tonight, what are we watching?" - spins the spotlight across the cards
  // on screen, then holds the winner in the pick card.
  private spin(): void {
    if (this.spinning || this.posters.length === 0 || !this.overlay) return;
    this.stopCountdown();
    this.picking = false;
    this.overlay.hidePick();
    this.deps.renderer.resetRoulette();
    const started = this.deps.renderer.runRoulette(Date.now() >>> 0, (index) => this.landed(index));
    if (!started) return;
    this.spinning = true;
    this.overlay.setCtaBusy(true);
    this.overlay.setCtaLabel(translate("spinning", this.init?.locale));
    this.overlay.setCancel(translate("cancel", this.init?.locale));
  }

  // Changed our mind: stop the wheel or drop the pick, back to the wall.
  private cancel(): void {
    if (!this.spinning && !this.picking) return;
    this.stopCountdown();
    this.spinning = false;
    this.picking = false;
    this.pickedId = "";
    this.deps.renderer.resetRoulette();
    const overlay = this.overlay;
    if (!overlay) return;
    overlay.hidePick();
    overlay.setCtaBusy(false);
    overlay.setCtaLabel(translate("cta", this.init?.locale));
    overlay.setCancel(null);
  }

  private landed(index: number): void {
    this.spinning = false;
    const overlay = this.overlay;
    if (this.disposed || !overlay) return;
    overlay.setCtaBusy(false);
    overlay.setCtaLabel(translate("retry", this.init?.locale));
    const poster = this.posters[index];
    if (!poster) {
      overlay.setCtaLabel(translate("cta", this.init?.locale));
      this.deps.renderer.resetRoulette();
      return;
    }
    this.picking = true;
    this.pickedId = poster.id;
    // A short beat on the lit card before the pick card covers the wall.
    window.setTimeout(() => {
      if (this.disposed || !this.picking || this.pickedId !== poster.id) return;
      overlay.showPick({
        posterUrl: this.posterCache.get(poster.id) ?? "",
        title: poster.title,
        year: poster.year,
        holdMs: WINNER_HOLD_MS,
      });
      this.landDeadline = Date.now() + WINNER_HOLD_MS;
      this.tickCountdown(poster.id);
      this.stopCountdown();
      this.countdownTimer = window.setInterval(() => this.tickCountdown(poster.id), 250);
      void this.sharpenPick(poster.id);
    }, 650);
  }

  // The wall's copy is sized for a small card; the pick card shows the
  // poster about twice as big, so it asks for its own, sharper copy.
  private async sharpenPick(id: string): Promise<void> {
    const shrink = this.deps.shrink;
    const width = Math.round(PICK_POSTER_CSS_WIDTH * effectiveDpr(window.devicePixelRatio));
    const raw = await this.deps.bridge.readPoster(id);
    if (!raw || this.disposed || !this.picking || this.pickedId !== id) return;
    const url = shrink ? (await shrink(raw, width).catch(() => raw)) || raw : raw;
    if (url && this.picking && this.pickedId === id) this.overlay?.setPickPoster(url);
  }

  private tickCountdown(posterId: string): void {
    if (this.disposed || !this.overlay) return;
    const remainingMs = this.landDeadline - Date.now();
    if (remainingMs <= 0) {
      this.stopCountdown();
      this.goToMedia(posterId);
      return;
    }
    const secs = Math.ceil(remainingMs / 1000);
    this.overlay.setCountdown(translate("opening_in", this.init?.locale).replace("{s}", String(secs)));
  }

  private stopCountdown(): void {
    clearInterval(this.countdownTimer);
    this.countdownTimer = 0;
  }

  private watchPicked(): void {
    if (this.picking && this.pickedId) this.goToMedia(this.pickedId);
  }

  private activate(index: number): void {
    if (this.picking) return;
    const poster = this.posters[index];
    if (poster) this.goToMedia(poster.id);
  }

  private goToMedia(id: string): void {
    this.stopCountdown();
    this.picking = false;
    if (this.disposed) return;
    this.overlay?.setCancel(null);
    // Back to the moving wall behind the navigation, in case the host keeps
    // this frame alive (TV panels do).
    this.overlay?.hidePick();
    this.overlay?.setCtaLabel(translate("cta", this.init?.locale));
    this.deps.renderer.resetRoulette();
    this.deps.bridge.navigate(`/media/${id}`);
  }
}
