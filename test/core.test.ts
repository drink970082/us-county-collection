import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CountyIndex } from "../src/core/counties";
import { dropAirborne, dropLabelledFlights } from "../src/core/ground";
import { parseLatLng, parseTimeline, UnsupportedFormatError } from "../src/core/parse";
import type { Fix } from "../src/core/types";

const at = (min: number, lat: number, lon: number): Fix => ({ t: min * 60_000, lat, lon });

describe("parse", () => {
  it("reads both coordinate styles and rejects junk", () => {
    expect(parseLatLng("35.5\u00b0, -78.25\u00b0")).toEqual([35.5, -78.25]);
    expect(parseLatLng("geo:35.5,-78.25")).toEqual([35.5, -78.25]);
    for (const bad of ["", "geo:", "95.0, 10.0", "1,2,3", null, 5]) expect(parseLatLng(bad)).toBeNull();
  });
  it("reads an Android export, sorts it and keeps the UTC offset", () => {
    const tl = parseTimeline({ semanticSegments: [
      { startTime: "2026-07-01T10:00:00.000-04:00", endTime: "2026-07-01T12:00:00.000-04:00", timelinePath: [
        { point: "40.0\u00b0, -100.0\u00b0", time: "2026-07-01T11:00:00.000-04:00" },
        { point: "41.0\u00b0, -100.0\u00b0", time: "2026-07-01T10:30:00.000-04:00" },
        { point: "broken", time: "2026-07-01T10:30:00.000-04:00" }] },
      { startTime: "2026-07-02T10:00:00.000-04:00", endTime: "2026-07-02T12:00:00.000-04:00", activity: { topCandidate: { type: "FLYING" } } },
    ] });
    expect(tl.format).toBe("android");
    expect(tl.fixes.map((f) => f.lat)).toEqual([41, 40]);
    expect(tl.fixes[0]!.t).toBe(Date.UTC(2026, 6, 1, 14, 30));
    expect(tl.flights).toHaveLength(1);
  });
  it("reads an iOS export with minute offsets", () => {
    const tl = parseTimeline([
      { startTime: "2026-07-01T10:00:00.000Z", endTime: "2026-07-01T12:00:00.000Z", timelinePath: [{ point: "geo:40.0,-100.0", durationMinutesOffsetFromStartTime: "15" }] },
      { startTime: "2026-07-02T10:00:00.000Z", endTime: "2026-07-02T12:00:00.000Z", activity: { topCandidate: { type: "flying" } } },
    ]);
    expect(tl.format).toBe("ios");
    expect(tl.fixes[0]!.t).toBe(Date.UTC(2026, 6, 1, 10, 15));
    expect(tl.flights).toHaveLength(1);
  });
  it("names the problem for other files", () => {
    for (const x of [{ locations: [] }, {}, null, "x"]) expect(() => parseTimeline(x)).toThrow(UnsupportedFormatError);
  });
});

describe("ground", () => {
  it("drops fixes inside a labelled flight", () => {
    const f = [at(0, 40, -100), at(60, 41, -101), at(120, 42, -102)];
    expect(dropLabelledFlights(f, [{ start: 30 * 60_000, end: 90 * 60_000 }])).toEqual([f[0], f[2]]);
  });
  it("drops an unlabelled cruise but keeps take-off and landing", () => {
    const f = [at(0, 40, -100), at(5, 40, -100), at(35, 40, -96), at(65, 40, -92), at(95, 40, -88), at(100, 40, -88)];
    expect(dropAirborne(f).map((x) => x.lon)).toEqual([-100, -100, -88, -88]);
  });
  it("drops a GPS spike", () => {
    const f = [at(0, 40, -100), at(10, 40, -100), at(20, 40.6, -100), at(24, 40, -100), at(30, 40, -100)];
    expect(dropAirborne(f)).toHaveLength(4);
  });
  it("keeps freeway driving with minute-truncated times", () => {
    const f = [0, 1, 2, 3].map((i) => at(i, 40, -100 + i * 0.038)); // about 2 miles per stamp
    expect(dropAirborne(f)).toHaveLength(4);
  });
});

describe("counties", () => {
  const ix = new CountyIndex(JSON.parse(readFileSync("public/data/counties-calc.json", "utf8")));
  const id = (lat: number, lon: number) => ix.find(lon, lat)?.id ?? null;
  it("covers 50 states and DC with Connecticut planning regions", () => {
    expect(ix.counties).toHaveLength(3144);
    expect(new Set(ix.counties.map((c) => c.st)).size).toBe(51);
    expect(ix.counties.filter((c) => c.st === "09")).toHaveLength(9);
  });
  it.each([
    ["Denver", 39.7392, -104.9903, "08031"],
    ["Manhattan", 40.7831, -73.9712, "36061"],
    ["Honolulu", 21.3069, -157.8583, "15003"],
    ["Anchorage", 61.2181, -149.9003, "02020"],
    ["Fairfax city, an enclave of Fairfax County", 38.8462, -77.3064, "51600"],
    ["Fairfax County around it", 38.80, -77.25, "51059"],
    ["Lake Pontchartrain Causeway, over water", 30.2, -90.12, "22103"],
    ["Toronto", 43.6532, -79.3832, null],
  ])("%s", (_n, lat, lon, want) => expect(id(lat as number, lon as number)).toBe(want));
  it("collects each county once, by first visit", () => {
    const v = ix.collect([at(1, 39.7392, -104.9903), at(2, 40.7831, -73.9712), at(3, 39.74, -104.99)]);
    expect(v.map((x) => [x.id, x.fixes])).toEqual([["08031", 2], ["36061", 1]]);
  });
  it("counts local days, not UTC days or separate visits", () => {
    const utc = (d: number, h: number): Fix => ({ t: Date.UTC(2026, 6, d, h), lat: 39.7392, lon: -104.9903 });
    // Denver: Jul 1 10:00 and 20:00 (already Jul 2 in UTC), then Jul 3.
    expect(ix.collect([utc(1, 17), utc(2, 3), utc(3, 17)])).toEqual([{ id: "08031", firstDay: "2026-07-01", days: 2, fixes: 3 }]);
  });
  it("reads the sample file without counting its flights", () => {
    const tl = parseTimeline(JSON.parse(readFileSync("public/data/sample-timeline.json", "utf8")));
    const v = ix.collect(dropAirborne(dropLabelledFlights(tl.fixes, tl.flights)));
    const st = new Set(v.map((x) => x.id.slice(0, 2)));
    expect(v.find((x) => x.id === "17031")!.days).toBeGreaterThanOrEqual(30); // Chicago
    expect(v.some((x) => x.id === "06037")).toBe(true); // Los Angeles, by road
    expect(["19", "31", "20", "49"].filter((x) => st.has(x))).toEqual([]); // Iowa, Nebraska, Kansas, Utah: only flown over
  });
});
