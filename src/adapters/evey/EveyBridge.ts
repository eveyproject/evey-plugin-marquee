// Adapter for the Evey iframe bridge (window.evey).
// Falls back to immediate defaults when running standalone (local dev).

import type { HostBridge, HostInit } from "../../domain/ports/HostBridge";
import type { MediaSummary } from "../../domain/model/media";
import { normalizeSurface } from "../../domain/services/wallPlan";

interface RawInit {
  locale?: string;
  theme?: string;
  surface?: string;
  suggestedHeight?: number;
}

interface RawPublicMediaItem {
  id?: string;
  title?: string;
  year?: number;
  posterUrl?: string;
}

interface RawListResponse {
  items?: RawPublicMediaItem[];
}

interface EveyGlobal {
  onInit(cb: (data: RawInit) => void): void;
  resize(height: number): void;
  navigate(path: string): void;
  media?: {
    list(opts?: { libraryId?: string }): Promise<unknown>;
    get(id: string): Promise<unknown>;
    poster?(id: string): Promise<unknown>;
  };
}

declare global {
  interface Window {
    evey?: EveyGlobal;
  }
}

function toMediaSummary(raw: RawPublicMediaItem): MediaSummary | null {
  if (!raw || typeof raw.id !== "string" || !raw.id) return null;
  if (typeof raw.posterUrl !== "string" || !raw.posterUrl) return null;
  return {
    id: raw.id,
    title: typeof raw.title === "string" ? raw.title : "",
    year: typeof raw.year === "number" && raw.year > 0 ? raw.year : undefined,
    posterUrl: raw.posterUrl,
  };
}

export class EveyBridge implements HostBridge {
  private warned = false;

  // One line in the console for the first poster that fails, so a wall of
  // placeholders says why without flooding the console.
  private warnOnce(message: string): void {
    if (this.warned) return;
    this.warned = true;
    console.warn(`[marquee] ${message}`);
  }

  onReady(cb: (init: HostInit) => void): void {
    const normalize = (data: RawInit | undefined): HostInit => ({
      locale: data?.locale ?? "en",
      theme: data?.theme ?? "dark",
      surface: normalizeSurface(data?.surface),
      suggestedHeight:
        typeof data?.suggestedHeight === "number" && data.suggestedHeight > 0 ? data.suggestedHeight : undefined,
    });
    if (typeof window !== "undefined" && window.evey) {
      window.evey.onInit((data) => cb(normalize(data)));
    } else {
      // Standalone dev: no host bridge.
      cb(normalize({ locale: navigator?.language }));
    }
  }

  resize(heightPx: number): void {
    window.evey?.resize(Math.round(heightPx));
  }

  navigate(path: string): void {
    window.evey?.navigate(path);
  }

  async readPoster(id: string): Promise<string> {
    const api = window.evey?.media;
    if (!api?.poster || !id) return "";
    try {
      const url = await api.poster(id);
      if (typeof url === "string" && url) return url;
      this.warnOnce(`media.poster returned no image for ${id}`);
      return "";
    } catch (err) {
      this.warnOnce(`media.poster failed for ${id}: ${(err as Error)?.message ?? String(err)}`);
      return "";
    }
  }

  async listMedia(): Promise<MediaSummary[]> {
    const api = window.evey?.media;
    if (!api?.list) return [];
    try {
      const res = (await api.list({})) as RawListResponse | RawPublicMediaItem[] | null;
      const items = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
      const out: MediaSummary[] = [];
      for (const raw of items) {
        const summary = toMediaSummary(raw);
        if (summary) out.push(summary);
      }
      return out;
    } catch {
      return [];
    }
  }
}
