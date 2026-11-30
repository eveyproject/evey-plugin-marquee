import { describe, it, expect } from "vitest";
import { planWall, rowSequence, normalizeSurface } from "../src/domain/services/wallPlan";
import { runPool } from "../src/domain/services/pool";

describe("planWall", () => {
  it("never gives a TV or a phone more posters than its budget, however wide", () => {
    for (const width of [320, 960, 1920, 3840]) {
      expect(planWall({ surface: "tv", width }).posterCount).toBeLessThanOrEqual(14);
      expect(planWall({ surface: "mobile", width }).posterCount).toBeLessThanOrEqual(16);
      expect(planWall({ surface: "web", width }).posterCount).toBeLessThanOrEqual(60);
    }
  });

  it("never fills more cards than distinct posters, so nothing repeats on screen", () => {
    for (const surface of ["web", "mobile", "tv"] as const) {
      for (const width of [360, 800, 1280, 1920]) {
        const p = planWall({ surface, width });
        if (p.rows === 2) expect(2 * p.perRow).toBeLessThanOrEqual(p.posterCount);
      }
    }
  });

  it("gives the TV one row of big posters", () => {
    const p = planWall({ surface: "tv", width: 1280, suggestedHeight: 340 });
    expect(p.rows).toBe(1);
    expect(p.rowHeight).toBeGreaterThan(200);
  });

  it("makes a row loop wider than the slot, so a poster never shows twice at once", () => {
    for (const width of [360, 800, 1280, 2560]) {
      const p = planWall({ surface: "web", width });
      const cardWidth = (p.rowHeight * 2) / 3 + 12;
      expect(p.perRow * cardWidth).toBeGreaterThan(width);
    }
  });

  it("follows the height a TV host suggests, within bounds", () => {
    expect(planWall({ surface: "tv", width: 1280, suggestedHeight: 360 }).height).toBe(360);
    expect(planWall({ surface: "tv", width: 1280, suggestedHeight: 2000 }).height).toBe(420);
    expect(planWall({ surface: "tv", width: 1280, suggestedHeight: 10 }).height).toBe(260);
  });

  it("sizes poster images for the screen density, within the surface cap", () => {
    const reportsOne = planWall({ surface: "mobile", width: 390, dpr: 1 });
    const dense = planWall({ surface: "mobile", width: 390, dpr: 3 });
    const cardWidth = (reportsOne.rowHeight * 2) / 3;
    // A frame that reports 1 still gets images for a dense screen.
    expect(reportsOne.posterWidth).toBeGreaterThanOrEqual(Math.floor(cardWidth * 2));
    expect(dense.posterWidth).toBeGreaterThan(reportsOne.posterWidth);
    expect(dense.posterWidth).toBeLessThanOrEqual(342);
    expect(planWall({ surface: "tv", width: 960, suggestedHeight: 340, dpr: 2 }).posterWidth).toBeGreaterThanOrEqual(340);
  });

  it("keeps posters a readable size on a phone", () => {
    expect(planWall({ surface: "mobile", width: 390 }).rowHeight).toBeGreaterThanOrEqual(100);
  });
});

describe("rowSequence", () => {
  it("wraps a small selection and starts the second row elsewhere", () => {
    expect(rowSequence(0, 5, 3)).toEqual([0, 1, 2, 0, 1]);
    expect(rowSequence(1, 5, 3)).toEqual([2, 0, 1, 2, 0]);
    expect(rowSequence(0, 4, 0)).toEqual([]);
  });
});

describe("normalizeSurface", () => {
  it("falls back to web for anything unknown", () => {
    expect(normalizeSurface("tv")).toBe("tv");
    expect(normalizeSurface("mobile")).toBe("mobile");
    expect(normalizeSurface("desktop")).toBe("web");
    expect(normalizeSurface(undefined)).toBe("web");
  });
});

describe("runPool", () => {
  it("never runs more than `concurrency` workers at once and visits every item", async () => {
    let inFlight = 0;
    let max = 0;
    const seen: number[] = [];
    await runPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 2));
      seen.push(n);
      inFlight--;
    });
    expect(max).toBe(3);
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("stops picking new items once cancelled, and survives a failing worker", async () => {
    let calls = 0;
    let cancelled = false;
    await runPool([1, 2, 3, 4, 5], 1, async (n) => {
      calls++;
      if (n === 1) throw new Error("boom");
      if (n === 2) cancelled = true;
    }, () => cancelled);
    expect(calls).toBe(2);
  });
});
