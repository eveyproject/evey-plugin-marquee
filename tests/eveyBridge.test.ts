import { describe, it, expect, afterEach } from "vitest";
import { EveyBridge } from "../src/adapters/evey/EveyBridge";

function setEvey(evey: unknown): void {
  (globalThis as unknown as { window: { evey?: unknown } }).window = { evey } as never;
}

describe("EveyBridge.readPoster", () => {
  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it("returns the host-relayed data URL for a media id", async () => {
    let askedId = "";
    setEvey({ media: { poster: async (id: string) => { askedId = id; return "data:image/jpeg;base64,AAAA"; } } });
    const url = await new EveyBridge().readPoster("mi-42");
    expect(askedId).toBe("mi-42");
    expect(url).toBe("data:image/jpeg;base64,AAAA");
  });

  it("degrades to an empty string (placeholder kept) on any failure or missing bridge", async () => {
    setEvey({ media: { poster: async () => { throw new Error("no artwork"); } } });
    expect(await new EveyBridge().readPoster("mi-1")).toBe("");

    setEvey({ media: {} }); // host without the poster method (older host)
    expect(await new EveyBridge().readPoster("mi-1")).toBe("");

    setEvey({ media: { poster: async () => "data:x" } });
    expect(await new EveyBridge().readPoster("")).toBe(""); // no id
  });
});

describe("MarqueeApp poster shrinking", () => {
  it("keeps the original poster when shrinking fails", async () => {
    const { MarqueeApp } = await import("../src/application/MarqueeApp");
    const painted: string[] = [];
    const renderer = {
      mount() {}, setWall() {}, runRoulette: () => false, resetRoulette() {}, setPaused() {}, onActivate() {}, dispose() {},
      setPosterImage: (_i: number, url: string) => { painted.push(url); },
    };
    const bridge = {
      onReady() {}, resize() {}, navigate() {},
      listMedia: async () => [{ id: "a", title: "A", posterUrl: "x" }],
      readPoster: async () => "data:image/jpeg;base64,RAW",
    };
    const app = new MarqueeApp({ renderer, bridge, shrink: async () => { throw new Error("decode failed"); } });
    const anyApp = app as unknown as { overlay: unknown; plan: unknown; library: unknown; buildWall(): void };
    anyApp.overlay = { setEmptyMessage() {} };
    anyApp.plan = { height: 300, rows: 1, rowHeight: 200, perRow: 4, posterCount: 4, posterWidth: 200, loadConcurrency: 2 };
    anyApp.library = await bridge.listMedia();
    anyApp.buildWall();
    await new Promise((r) => setTimeout(r, 10));
    expect(painted).toEqual(["data:image/jpeg;base64,RAW"]);
  });
});
