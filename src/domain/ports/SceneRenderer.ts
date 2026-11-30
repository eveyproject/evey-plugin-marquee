// Driven port: something able to display the poster wall.
// The application decides what goes on the wall and when; the renderer owns
// the DOM, the motion, the keyboard focus and the roulette animation.

import type { Surface, WallPlan } from "../services/wallPlan";

export interface RenderPoster {
  id: string;
  title: string;
  year?: number;
}

export interface SceneRenderer {
  mount(host: HTMLElement, surface: Surface): void;
  // Builds the wall for `posters` (index = poster index everywhere below).
  setWall(plan: WallPlan, posters: RenderPoster[]): void;
  // Paints a poster once its image arrived; "" keeps the placeholder.
  setPosterImage(index: number, url: string): void;
  // Spins the spotlight across the cards currently on screen and lands on
  // one of them. Returns false when there is nothing to spin on.
  runRoulette(seed: number, onLanded: (index: number) => void): boolean;
  // Back to the moving wall after a pick.
  resetRoulette(): void;
  setPaused(paused: boolean): void;
  // A card was clicked, tapped or validated with the remote.
  onActivate(cb: (index: number) => void): void;
  dispose(): void;
}
