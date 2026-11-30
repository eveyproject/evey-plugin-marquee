// Driven port: the plugin host (Evey iframe bridge).

import type { MediaSummary } from "../model/media";
import type { Surface } from "../services/wallPlan";

export interface HostInit {
  locale: string;
  theme: string; // host theme mode ("dark" / "light")
  surface: Surface;
  suggestedHeight?: number;
}

export interface HostBridge {
  onReady(cb: (init: HostInit) => void): void;
  resize(heightPx: number): void;
  navigate(path: string): void;
  // Reads the caller's library, gated server-side to the safe `public`
  // projection (id/title/year/posterUrl only). Resolves an empty array on
  // any error so callers degrade to an idle/empty wall instead of throwing.
  listMedia(): Promise<MediaSummary[]>;
  // Resolves a media item's poster as a data: URL relayed by the host (the
  // sandbox CSP forbids the CDN URL). The web host shrinks it, a native host
  // may hand the full-size artwork. Resolves "" on any failure so the card
  // keeps its placeholder.
  readPoster(id: string): Promise<string>;
}
