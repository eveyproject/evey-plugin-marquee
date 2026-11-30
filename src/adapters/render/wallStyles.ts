// Styles of the poster wall. Only transform and opacity move continuously
// (both stay on the compositor); filters and shadows change on a hover or a
// roulette step, never every frame.

export const WALL_CSS = `
.mq-wall-root {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background:
    radial-gradient(120% 85% at 50% -10%, rgba(255,170,80,0.16) 0%, rgba(255,170,80,0) 55%),
    linear-gradient(180deg, #0d0b0c 0%, #070709 100%);
}
/* Edge fades: the rows come out of and go back into the dark. */
.mq-wall-root::before,
.mq-wall-root::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  width: 8%;
  z-index: 2;
  pointer-events: none;
}
.mq-wall-root::before { left: 0; background: linear-gradient(90deg, #08080a, rgba(8,8,10,0)); }
.mq-wall-root::after { right: 0; background: linear-gradient(270deg, #08080a, rgba(8,8,10,0)); }

/* The marquee's light bulbs along the top edge, half of them twinkling. */
.mq-bulbs, .mq-bulbs::after {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 12px;
  background: radial-gradient(circle, #fff0c8 0 1.6px, rgba(255,196,110,0.55) 2.4px, rgba(255,196,110,0) 5px) 0 50% / 20px 12px repeat-x;
  pointer-events: none;
  z-index: 3;
}
.mq-bulbs::after {
  content: "";
  background-position: 10px 50%;
  animation: mq-twinkle 1.8s steps(2, jump-none) infinite alternate;
}
@keyframes mq-twinkle { from { opacity: 0.25; } to { opacity: 1; } }

.mq-wall {
  position: absolute;
  left: 0;
  right: 0;
  top: 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.mq-web .mq-wall {
  transform: perspective(1100px) rotateX(5deg);
  transform-origin: 50% 0;
}
.mq-row { height: var(--mq-row-h, 140px); }
.mq-track {
  display: flex;
  width: max-content;
  height: 100%;
  animation-name: mq-drift;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
}
@keyframes mq-drift {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(-50%, 0, 0); }
}
.mq-row:hover .mq-track,
.mq-row:focus-within .mq-track,
.mq-paused .mq-track,
.mq-spinning .mq-track { animation-play-state: paused; }

.mq-card {
  position: relative;
  flex: 0 0 auto;
  /* margin, not gap: the track slides by exactly half its width. */
  margin: 0 12px 0 0;
  padding: 0;
  border: 0;
  height: 100%;
  width: calc(var(--mq-row-h, 140px) * 2 / 3);
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
  outline: none;
  color: inherit;
  font: inherit;
  box-shadow: 0 8px 22px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(255,255,255,0.06);
  transition: transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 240ms ease, opacity 240ms ease, filter 240ms ease;
  -webkit-tap-highlight-color: transparent;
}
.mq-card img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 420ms ease;
}
.mq-card.mq-loaded img { opacity: 1; }
.mq-ph {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10%;
  text-align: center;
  color: rgba(255,255,255,0.72);
  font: 600 12px/1.25 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  letter-spacing: 0.02em;
}
.mq-card.mq-loaded .mq-ph { visibility: hidden; }
/* A soft light sweep across the glossy poster on hover. */
.mq-card::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 38%);
  opacity: 0;
  transition: opacity 240ms ease;
  pointer-events: none;
}
.mq-cap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 26px 9px 9px;
  background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.88));
  text-align: left;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 200ms ease, transform 200ms ease;
  pointer-events: none;
}
.mq-cap-title {
  color: #fff;
  font: 700 12px/1.2 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.mq-cap-year {
  color: rgba(255,255,255,0.6);
  font: 500 11px/1 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  font-variant-numeric: tabular-nums;
}
@media (hover: hover) {
  .mq-card:hover { transform: translateY(-4px) scale(1.06); z-index: 2; box-shadow: 0 16px 34px rgba(0,0,0,0.7), 0 0 0 2px rgba(243,213,138,0.9); }
  .mq-card:hover::after { opacity: 1; }
  .mq-card:hover .mq-cap { opacity: 1; transform: none; }
}
.mq-card:focus-visible { transform: translateY(-4px) scale(1.07); z-index: 2; box-shadow: 0 16px 34px rgba(0,0,0,0.7), 0 0 0 3px #f3d58a; }
.mq-card:focus-visible::after { opacity: 1; }
.mq-card:focus-visible .mq-cap { opacity: 1; transform: none; }
.mq-card:active { transform: scale(0.97); }

/* Roulette: the wall freezes and dims, the spotlight jumps card to card. */
.mq-spinning .mq-card { filter: brightness(0.42) saturate(0.6); }
.mq-spinning .mq-card.mq-lit {
  filter: none;
  transform: scale(1.08);
  z-index: 2;
  transition-duration: 70ms;
  box-shadow: 0 0 0 3px #ffd27a, 0 0 30px rgba(255,200,110,0.55);
}
.mq-card.mq-won { filter: none; z-index: 2; animation: mq-won 700ms ease-out; box-shadow: 0 0 0 3px #ffd27a, 0 0 40px rgba(255,200,110,0.7); }
@keyframes mq-won { 0% { transform: scale(1.08); } 45% { transform: scale(1.16); } 100% { transform: scale(1.1); } }

/* TV: no 3D, no filters (a weak GPU pays for each filtered card), bigger
   focus ring read from across the room. */
.mq-tv .mq-card { transition: transform 200ms ease, opacity 200ms ease; }
.mq-tv .mq-card:focus-visible, .mq-tv .mq-card:focus { transform: scale(1.09); z-index: 2; box-shadow: 0 0 0 4px #f3d58a, 0 0 26px rgba(243,213,138,0.5); }
.mq-tv .mq-card:focus .mq-cap { opacity: 1; transform: none; }
.mq-tv.mq-spinning .mq-card { filter: none; opacity: 0.35; }
.mq-tv.mq-spinning .mq-card.mq-lit, .mq-tv .mq-card.mq-won { opacity: 1; }
.mq-tv .mq-card::after { display: none; }

@media (prefers-reduced-motion: reduce) {
  .mq-track { animation: none; }
  .mq-bulbs::after { animation: none; }
}
`;
