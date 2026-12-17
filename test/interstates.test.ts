import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LENGTHS } from "../scripts/interstate-lengths";
import { dropAirborne, dropLabelledFlights } from "../src/core/ground";
import { cut, InterstateIndex, overlap, total, union } from "../src/core/interstates";
import { parseTimeline } from "../src/core/parse";
import type { Fix } from "../src/core/types";

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, "utf8"));
const ix = new InterstateIndex(read("interstates.json"));
const route = (name: string) => ix.routes.find((r) => r.name === name)!;

/** Fixes along a route at a steady speed, moved sideways by `off` degrees of latitude. */
function drive(name: string, from: number, to: number, mph: number, off = (_i: number) => 0): Fix[] {
  const out: Fix[] = [];
  for (let m = from, i = 0; m <= to; m += mph / 30, i++) { // one fix every 2 minutes
    const [lon, lat] = cut(route(name), [[m, m + 0.01]])[0]![0]!;
    out.push({ t: Math.floor((m / mph) * 60) * 60_000, lon, lat: lat + off(i) });
  }
  return out;
}

describe("interstates", () => {
  it.each(["I-5", "I-10", "I-40", "I-75", "I-80", "I-90", "I-95", "I-84 (PA-MA)"])("%s is within 2% of its official length", (n) =>
    expect(Math.abs(route(n).miles / LENGTHS[n]! - 1)).toBeLessThan(0.02));
  it("merges ranges and measures overlap", () => {
    expect(union([[5, 8], [0, 2], [1, 3]])).toEqual([[0, 3], [5, 8]]);
    expect(overlap([[0, 10]], [[2, 4], [9, 12]])).toBe(3);
  });
  it("measures a drive, with coarse fixes in between", () => {
    const d = ix.collect(drive("I-40", 1500, 1600, 65, (i) => (i % 3 ? 0.01 : 0))).find((r) => r.name === "I-40")!;
    expect(total(d.ranges)).toBeGreaterThan(92); expect(total(d.ranges)).toBeLessThan(101);
  });
  it("ignores a parallel road half a mile away, and slow travel with only stray close fixes", () => {
    expect(ix.collect(drive("I-40", 1500, 1600, 65, () => 0.01)).filter((r) => r.name === "I-40")).toEqual([]);
    expect(ix.collect(drive("I-40", 1500, 1600, 35, (i) => (i % 3 ? 0.01 : 0))).filter((r) => r.name === "I-40")).toEqual([]);
  });
  it("finds the sample road trip", () => {
    const tl = parseTimeline(read("sample-timeline.json"));
    const d = ix.collect(dropAirborne(dropLabelledFlights(tl.fixes, tl.flights)));
    for (const n of ["I-55", "I-44", "I-40"]) expect(total(d.find((r) => r.name === n)!.ranges)).toBeGreaterThan(200);
    expect(d.some((r) => r.name === "I-80" && total(r.ranges) > 100)).toBe(false); // only flown over
  });
});
