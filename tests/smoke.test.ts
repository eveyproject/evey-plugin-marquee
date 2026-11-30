// Smoke test for the whole bootstrap path (bridge -> app -> DOM renderer ->
// poster streaming -> dispose), without a browser: vitest runs in a plain
// "node" environment (devDependencies stay esbuild/typescript/vitest), so
// this hand-rolls the small DOM surface the bundle touches. Beyond "it
// boots without errors", it checks the budgets that keep a TV box alive:
// how many posters are asked from the host, and how many at once.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

class FakeClassList {
  constructor(private owner: FakeElement) {}
  private get set(): Set<string> {
    return new Set(this.owner.className.split(/\s+/).filter(Boolean));
  }
  private write(s: Set<string>) {
    this.owner.className = Array.from(s).join(" ");
  }
  add(...cs: string[]) { const s = this.set; cs.forEach((c) => s.add(c)); this.write(s); }
  remove(...cs: string[]) { const s = this.set; cs.forEach((c) => s.delete(c)); this.write(s); }
  contains(c: string) { return this.set.has(c); }
  toggle(c: string, force?: boolean) {
    const on = force ?? !this.contains(c);
    if (on) this.add(c); else this.remove(c);
    return on;
  }
}

class FakeElement {
  tagName: string;
  className = "";
  style: Record<string, unknown> & { setProperty(k: string, v: string): void } = {
    setProperty(k: string, v: string) { (this as Record<string, unknown>)[k] = v; },
  };
  classList = new FakeClassList(this);
  children: FakeElement[] = [];
  parentNode: FakeElement | null = null;
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  tabIndex = 0;
  type = "";
  alt = "";
  src = "";
  decoding = "";
  draggable = true;
  onload: (() => void) | null = null;
  offsetWidth = 0;
  private text = "";
  private listeners = new Map<string, Set<(e: unknown) => void>>();

  constructor(tagName: string) {
    this.tagName = tagName.toLowerCase();
  }

  get textContent(): string { return this.text; }
  set textContent(v: string) { this.text = v; this.children = []; }
  set innerHTML(_v: string) { this.children = [new FakeElement("svg")]; this.children[0].parentNode = this; }
  get firstChild(): FakeElement | null { return this.children[0] ?? null; }

  appendChild(child: FakeElement): FakeElement {
    child.parentNode?.children.splice(child.parentNode.children.indexOf(child), 1);
    this.children.push(child);
    child.parentNode = this;
    return child;
  }
  remove(): void {
    this.parentNode?.children.splice(this.parentNode.children.indexOf(this), 1);
    this.parentNode = null;
  }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  focus() {}
  addEventListener(type: string, cb: (e: unknown) => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(cb);
  }
  removeEventListener(type: string, cb: (e: unknown) => void): void {
    this.listeners.get(type)?.delete(cb);
  }
  private matches(sel: string): boolean {
    return sel.split(",").some((one) => {
      const s = one.trim();
      return s.startsWith(".") ? this.classList.contains(s.slice(1)) : this.tagName === s;
    });
  }
  querySelectorAll(sel: string): FakeElement[] {
    const out: FakeElement[] = [];
    const walk = (n: FakeElement) => n.children.forEach((c) => { if (c.matches(sel)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
  querySelector(sel: string): FakeElement | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  closest(sel: string): FakeElement | null {
    for (let n: FakeElement | null = this; n; n = n.parentNode) if (n.matches(sel)) return n;
    return null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() { return {}; } };
  }
}

const CANNED_LIBRARY = Array.from({ length: 120 }, (_, i) => ({
  id: `mi-${i}`,
  title: `Movie ${i}`,
  year: 2000 + (i % 25),
  posterUrl: `https://host/api/v1/media/mi-${i}/artwork?kind=poster`,
}));

interface Stubs {
  doc: { body: FakeElement; head: FakeElement };
  posterCalls: string[];
  maxInFlight: () => number;
  resizes: number[];
}

function installDomStubs(surface: string, library: unknown[] = CANNED_LIBRARY): Stubs {
  const documentElement = new FakeElement("html");
  const head = new FakeElement("head");
  const body = new FakeElement("body");
  const doc = {
    documentElement,
    head,
    body,
    hidden: false,
    activeElement: null,
    createElement: (tag: string) => new FakeElement(tag),
    querySelector: (sel: string) => body.querySelector(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  (documentElement as unknown as { ownerDocument: unknown }).ownerDocument = doc;

  const posterCalls: string[] = [];
  const resizes: number[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const win: Record<string, unknown> = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener: () => {},
    removeEventListener: () => {},
    setInterval: (fn: () => void, ms: number) => setInterval(fn, ms) as unknown as number,
    clearInterval: (id: number) => clearInterval(id as unknown as ReturnType<typeof setInterval>),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    evey: {
      onInit(cb: (data: Record<string, unknown>) => void) {
        cb({ locale: "fr", theme: "dark", surface });
      },
      resize: (h: number) => resizes.push(h),
      navigate: () => {},
      media: {
        list: async () => ({ items: library }),
        get: async () => ({}),
        poster: async (id: string) => {
          posterCalls.push(id);
          inFlight++;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await new Promise((r) => setTimeout(r, 1));
          inFlight--;
          return `data:image/jpeg;base64,${id}`;
        },
      },
    },
  };

  class FakeIntersectionObserver {
    observe() {}
    disconnect() {}
  }

  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", { language: "fr" });
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});

  return { doc, posterCalls, maxInFlight: () => maxInFlight, resizes };
}

async function settle(ms = 60): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function boot(surface: string, library?: unknown[]) {
  vi.resetModules();
  const stubs = installDomStubs(surface, library);
  const { MarqueeApp } = await import("../src/application/MarqueeApp");
  const { DomRenderer } = await import("../src/adapters/render/DomRenderer");
  const { EveyBridge } = await import("../src/adapters/evey/EveyBridge");
  const app = new MarqueeApp({ renderer: new DomRenderer(), bridge: new EveyBridge() });
  app.start();
  await settle();
  return { app, ...stubs };
}

describe("bootstrap smoke test", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    errorSpy.mockRestore();
  });

  it("builds the wall, streams every poster in and disposes without errors", async () => {
    const { app, doc, posterCalls, resizes } = await boot("web");
    const cards = doc.body.querySelectorAll(".mq-card");
    expect(cards.length).toBeGreaterThan(0);
    expect(resizes[0]).toBeGreaterThan(0);
    expect(new Set(posterCalls).size).toBe(posterCalls.length); // each poster asked once
    const painted = cards.filter((c) => c.querySelector("img")?.src.startsWith("data:"));
    expect(painted.length).toBe(cards.length);
    expect(() => app.dispose()).not.toThrow();
    expect(doc.body.children.length).toBe(0);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("asks a TV host for a small, fixed number of posters, two at a time", async () => {
    const { app, posterCalls, maxInFlight } = await boot("tv");
    expect(posterCalls.length).toBeGreaterThan(0);
    expect(posterCalls.length).toBeLessThanOrEqual(14);
    expect(maxInFlight()).toBeLessThanOrEqual(2);
    app.dispose();
  });

  it("keeps a phone under its own poster budget", async () => {
    const { app, posterCalls, maxInFlight } = await boot("mobile");
    expect(posterCalls.length).toBeLessThanOrEqual(16);
    expect(maxInFlight()).toBeLessThanOrEqual(3);
    app.dispose();
  });

  it("stops asking for posters once disposed", async () => {
    vi.resetModules();
    const stubs = installDomStubs("tv");
    const { MarqueeApp } = await import("../src/application/MarqueeApp");
    const { DomRenderer } = await import("../src/adapters/render/DomRenderer");
    const { EveyBridge } = await import("../src/adapters/evey/EveyBridge");
    const app = new MarqueeApp({ renderer: new DomRenderer(), bridge: new EveyBridge() });
    app.start();
    await settle(0);
    app.dispose();
    const asked = stubs.posterCalls.length;
    await settle();
    expect(stubs.posterCalls.length).toBeLessThanOrEqual(asked + 2); // only the calls already in flight
  });

  it("shows the empty-library message when nothing has a poster", async () => {
    const { app, doc } = await boot("web", []);
    expect(doc.body.querySelectorAll(".mq-card").length).toBe(0);
    const empty = doc.body.querySelector(".mq-empty");
    expect(empty?.style.display).toBe("flex");
    expect(() => app.dispose()).not.toThrow();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
