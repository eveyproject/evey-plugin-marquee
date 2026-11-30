// The widget shell around the wall: the "Tonight, what are we watching?"
// button, the empty-library message, and the pick card the roulette opens
// on its winner (poster, title, live countdown, "watch now").

import type { Surface } from "../domain/services/wallPlan";

export interface PickCard {
  posterUrl: string;
  title: string;
  year?: number;
  holdMs: number;
}

export interface OverlayHandle {
  sceneHost: HTMLElement;
  setCtaLabel(text: string): void;
  setCtaBusy(busy: boolean): void;
  onCtaClick(cb: () => void): void;
  setEmptyMessage(text: string | null): void;
  showPick(pick: PickCard): void;
  setCountdown(text: string): void;
  setWatchLabel(text: string): void;
  setKicker(text: string): void;
  onWatch(cb: () => void): void;
  // Swaps in a sharper poster for the pick card once it arrives.
  setPickPoster(url: string): void;
  hidePick(): void;
  // "Cancel" next to the main button while the wheel spins or a pick waits.
  setCancel(label: string | null): void;
  onCancel(cb: () => void): void;
  dispose(): void;
}

const FONT = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

const CSS = `
.mq-root {
  position: relative;
  width: 100%;
  height: 100vh;
  border-radius: 16px;
  overflow: hidden;
  background: #070709;
  font-family: ${FONT};
  color: #f5efe0;
}
.mq-scene { position: absolute; inset: 0; }
.mq-cta-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 5;
  display: flex;
  justify-content: center;
  padding: 26px 16px 12px;
  background: linear-gradient(180deg, rgba(7,7,9,0) 0%, rgba(7,7,9,0.82) 55%, #070709 100%);
  pointer-events: none;
}
.mq-cta {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 18px 9px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255,214,140,0.45);
  background: linear-gradient(180deg, rgba(40,30,18,0.92), rgba(20,15,10,0.92));
  color: #ffe6b0;
  font: 600 14px/1 ${FONT};
  letter-spacing: 0.02em;
  cursor: pointer;
  outline: none;
  box-shadow: 0 6px 20px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08);
  transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease, opacity 160ms ease;
  -webkit-tap-highlight-color: transparent;
}
.mq-cta svg { width: 16px; height: 16px; flex: 0 0 auto; }
.mq-cta:hover, .mq-cta:focus-visible {
  transform: translateY(-1px);
  border-color: rgba(255,214,140,0.9);
  box-shadow: 0 10px 26px rgba(0,0,0,0.55), 0 0 0 3px rgba(255,210,122,0.25), 0 0 24px rgba(255,190,90,0.25);
}
.mq-tv .mq-cta:focus { border-color: #f3d58a; box-shadow: 0 0 0 4px #f3d58a, 0 0 26px rgba(243,213,138,0.5); }
.mq-cta[data-busy="true"] { opacity: 0.7; }
.mq-cta-bar { gap: 10px; }
.mq-cancel {
  pointer-events: auto;
  display: none;
  align-items: center;
  gap: 6px;
  padding: 9px 16px 9px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.22);
  background: rgba(20,20,24,0.88);
  color: rgba(245,239,224,0.9);
  font: 600 14px/1 ${FONT};
  cursor: pointer;
  outline: none;
  transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
  -webkit-tap-highlight-color: transparent;
}
.mq-cancel svg { width: 14px; height: 14px; }
.mq-cancel.visible { display: inline-flex; }
.mq-cancel:hover, .mq-cancel:focus-visible { transform: translateY(-1px); border-color: rgba(255,255,255,0.6); box-shadow: 0 0 0 3px rgba(255,255,255,0.15); }
.mq-tv .mq-cancel:focus { border-color: #fff; box-shadow: 0 0 0 4px #fff; }
.mq-cta[data-busy="true"] svg { animation: mq-spin 0.9s linear infinite; }
@keyframes mq-spin { to { transform: rotate(360deg); } }

.mq-empty {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 12%;
  text-align: center;
  color: rgba(245,239,224,0.75);
  font: 500 14px/1.4 ${FONT};
}

.mq-pick {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px 20px 70px;
  opacity: 0;
  visibility: hidden;
  transition: opacity 260ms ease, visibility 0s linear 260ms;
}
.mq-pick.visible { opacity: 1; visibility: visible; transition: opacity 260ms ease; }
.mq-pick-bg {
  position: absolute;
  inset: -40px;
  width: calc(100% + 80px);
  height: calc(100% + 80px);
  object-fit: cover;
  filter: blur(28px) brightness(0.38) saturate(1.3);
  transform: scale(1.1);
}
.mq-tv .mq-pick-bg, .mq-mobile .mq-pick-bg { display: none; }
.mq-pick-veil { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(7,7,9,0.55), rgba(7,7,9,0.94)); }
.mq-pick-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: clamp(14px, 4vw, 34px);
  max-width: 720px;
  width: 100%;
  transform: translateY(10px) scale(0.96);
  transition: transform 340ms cubic-bezier(0.2, 0.9, 0.25, 1.1);
}
.mq-pick.visible .mq-pick-card { transform: none; }
.mq-pick-poster {
  flex: 0 0 auto;
  height: min(70vh, 300px);
  aspect-ratio: 2 / 3;
  width: calc(min(70vh, 300px) * 2 / 3);
  object-fit: cover;
  border-radius: 12px;
  background: #15120f;
  box-shadow: 0 20px 50px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.1), 0 0 60px rgba(255,190,90,0.18);
}
.mq-pick-info { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; min-width: 0; }
.mq-pick-kicker { color: #f3c96f; font: 700 11px/1 ${FONT}; letter-spacing: 0.16em; text-transform: uppercase; }
.mq-pick-title {
  color: #fff;
  font: 800 clamp(20px, 3.6vw, 32px)/1.1 ${FONT};
  text-shadow: 0 2px 12px rgba(0,0,0,0.7);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.mq-pick-year { color: rgba(255,255,255,0.62); font: 500 14px/1 ${FONT}; font-variant-numeric: tabular-nums; }
.mq-pick-watch {
  margin-top: 4px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 11px 22px 11px 18px;
  border-radius: 999px;
  border: 0;
  background: linear-gradient(180deg, #ffe3a3, #f0bf5c);
  color: #1b1408;
  font: 800 15px/1 ${FONT};
  white-space: nowrap;
  cursor: pointer;
  outline: none;
  box-shadow: 0 8px 24px rgba(240,191,92,0.3);
  transition: transform 140ms ease, box-shadow 140ms ease;
}
.mq-pick-watch svg { width: 14px; height: 14px; }
.mq-pick-watch:hover, .mq-pick-watch:focus-visible { transform: translateY(-1px) scale(1.03); box-shadow: 0 10px 28px rgba(240,191,92,0.45), 0 0 0 3px rgba(255,227,163,0.35); }
.mq-tv .mq-pick-watch:focus { box-shadow: 0 0 0 4px #fff, 0 0 26px rgba(255,227,163,0.6); }
.mq-pick-count { display: flex; flex-direction: column; gap: 6px; width: min(240px, 100%); }
.mq-pick-count-text { color: rgba(245,239,224,0.72); font: 500 12px/1 ${FONT}; font-variant-numeric: tabular-nums; }
.mq-pick-bar { height: 3px; border-radius: 3px; background: rgba(255,255,255,0.12); overflow: hidden; }
.mq-pick-bar > i { display: block; height: 100%; background: #f3c96f; transform-origin: 0 50%; }
@media (max-width: 520px) {
  .mq-pick { padding: 14px 16px 64px; }
  .mq-pick-card { gap: 14px; }
  .mq-pick-poster { height: min(56vh, 170px); width: calc(min(56vh, 170px) * 2 / 3); }
  .mq-pick-title { font-size: 19px; }
  .mq-pick-info { gap: 7px; }
  .mq-pick-kicker { font-size: 10px; }
  .mq-pick-year { font-size: 12px; }
  .mq-pick-watch { padding: 9px 14px 9px 12px; font-size: 13px; }
}
@media (prefers-reduced-motion: reduce) {
  .mq-pick-card { transition: none; }
}
`;

const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const DICE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>';
const PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createOverlay(parent: HTMLElement, surface: Surface): OverlayHandle {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = el("div", `mq-root mq-${surface}`);
  const scene = el("div", "mq-scene");
  root.appendChild(scene);

  const bar = el("div", "mq-cta-bar");
  const cta = el("button", "mq-cta");
  cta.type = "button";
  const ctaIcon = el("span", "mq-cta-icon");
  ctaIcon.innerHTML = DICE_ICON;
  const ctaText = el("span", "mq-cta-text");
  cta.appendChild(ctaIcon.firstChild as Node);
  cta.appendChild(ctaText);
  bar.appendChild(cta);
  const cancel = el("button", "mq-cancel");
  cancel.type = "button";
  const cancelIcon = el("span", "");
  cancelIcon.innerHTML = CLOSE_ICON;
  const cancelText = el("span", "");
  cancel.appendChild(cancelIcon.firstChild as Node);
  cancel.appendChild(cancelText);
  bar.appendChild(cancel);

  const empty = el("div", "mq-empty");
  empty.style.display = "none";

  const pick = el("div", "mq-pick");
  const pickBg = el("img", "mq-pick-bg");
  pickBg.alt = "";
  const veil = el("div", "mq-pick-veil");
  const card = el("div", "mq-pick-card");
  const poster = el("img", "mq-pick-poster");
  poster.alt = "";
  poster.decoding = "async";
  const info = el("div", "mq-pick-info");
  const kicker = el("div", "mq-pick-kicker");
  const title = el("div", "mq-pick-title");
  const year = el("div", "mq-pick-year");
  const watch = el("button", "mq-pick-watch");
  watch.type = "button";
  const watchIcon = el("span", "");
  watchIcon.innerHTML = PLAY_ICON;
  const watchText = el("span", "");
  watch.appendChild(watchIcon.firstChild as Node);
  watch.appendChild(watchText);
  const count = el("div", "mq-pick-count");
  const countText = el("div", "mq-pick-count-text");
  const countBar = el("div", "mq-pick-bar");
  const countFill = el("i", "");
  countBar.appendChild(countFill);
  count.appendChild(countText);
  count.appendChild(countBar);
  info.appendChild(kicker);
  info.appendChild(title);
  info.appendChild(year);
  info.appendChild(watch);
  info.appendChild(count);
  card.appendChild(poster);
  card.appendChild(info);
  pick.appendChild(pickBg);
  pick.appendChild(veil);
  pick.appendChild(card);

  root.appendChild(pick);
  root.appendChild(empty);
  root.appendChild(bar);
  parent.appendChild(root);

  let ctaCb: (() => void) | null = null;
  const onCta = () => ctaCb?.();
  cta.addEventListener("click", onCta);
  let watchCb: (() => void) | null = null;
  const onWatchClick = () => watchCb?.();
  watch.addEventListener("click", onWatchClick);
  let cancelCb: (() => void) | null = null;
  const onCancelClick = () => cancelCb?.();
  cancel.addEventListener("click", onCancelClick);

  // Remote and keyboard inside the shell: left/right between the bar's two
  // buttons, down from "watch now" to the bar, up back to it, Escape cancels.
  const onKey = (e: KeyboardEvent) => {
    const active = document.activeElement;
    const cancelOn = cancel.classList.contains("visible");
    if (e.key === "Escape" && cancelOn) {
      e.preventDefault();
      cancelCb?.();
      return;
    }
    if (active === cta && e.key === "ArrowRight" && cancelOn) { e.preventDefault(); cancel.focus(); return; }
    if (active === cancel && e.key === "ArrowLeft") { e.preventDefault(); cta.focus(); return; }
    const pickOn = pick.classList.contains("visible");
    if (pickOn && active === watch && e.key === "ArrowDown") { e.preventDefault(); (cancelOn ? cancel : cta).focus(); return; }
    if (pickOn && (active === cta || active === cancel) && e.key === "ArrowUp") { e.preventDefault(); watch.focus(); }
  };
  document.addEventListener("keydown", onKey);

  return {
    sceneHost: scene,
    setCtaLabel(text) {
      ctaText.textContent = text;
    },
    setCtaBusy(busy) {
      cta.dataset.busy = busy ? "true" : "false";
    },
    onCtaClick(cb) {
      ctaCb = cb;
    },
    setEmptyMessage(text) {
      empty.textContent = text ?? "";
      empty.style.display = text ? "flex" : "none";
      bar.style.display = text ? "none" : "flex";
    },
    showPick(p) {
      poster.removeAttribute("src");
      title.textContent = p.title;
      year.textContent = p.year ? String(p.year) : "";
      year.style.display = p.year ? "block" : "none";
      poster.style.visibility = p.posterUrl ? "visible" : "hidden";
      if (p.posterUrl) {
        poster.src = p.posterUrl;
        if (surface === "web") pickBg.src = p.posterUrl;
      }
      // The bar empties over the whole hold in one CSS transition.
      countFill.style.transition = "none";
      countFill.style.transform = "scaleX(1)";
      void countFill.offsetWidth;
      countFill.style.transition = `transform ${p.holdMs}ms linear`;
      countFill.style.transform = "scaleX(0)";
      pick.classList.add("visible");
      // The remote lands on "watch now", the obvious next press.
      watch.focus({ preventScroll: true });
    },
    setCountdown(text) {
      countText.textContent = text;
    },
    setWatchLabel(text) {
      watchText.textContent = text;
    },
    setKicker(text) {
      kicker.textContent = text;
    },
    onWatch(cb) {
      watchCb = cb;
    },
    setPickPoster(url) {
      if (!url || !pick.classList.contains("visible")) return;
      poster.src = url;
      poster.style.visibility = "visible";
      if (surface === "web") pickBg.src = url;
    },
    setCancel(label) {
      if (label) cancelText.textContent = label;
      const wasFocused = document.activeElement === cancel;
      cancel.classList.toggle("visible", !!label);
      if (!label && wasFocused) cta.focus({ preventScroll: true });
    },
    onCancel(cb) {
      cancelCb = cb;
    },
    hidePick() {
      const hadFocus = pick.contains(document.activeElement);
      pick.classList.remove("visible");
      if (hadFocus) cta.focus({ preventScroll: true });
      countText.textContent = "";
      countFill.style.transition = "none";
      countFill.style.transform = "scaleX(1)";
    },
    dispose() {
      cta.removeEventListener("click", onCta);
      watch.removeEventListener("click", onWatchClick);
      cancel.removeEventListener("click", onCancelClick);
      document.removeEventListener("keydown", onKey);
      root.remove();
      style.remove();
    },
  };
}
