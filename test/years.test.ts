import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { CountyIndex } from "../src/core/counties";
import { InterstateIndex } from "../src/core/interstates";
import type { Fix } from "../src/core/types";
import { collectYears } from "../src/core/years";

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, "utf8"));
const counties = new CountyIndex(read("counties-calc.json")), interstates = new InterstateIndex(read("interstates.json"));
const denver = (t: number): Fix => ({ t, lat: 39.7392, lon: -104.9903 }), nyc = (t: number): Fix => ({ t, lat: 40.7831, lon: -73.9712 });

it("splits years by local date and agrees with one pass over all points", () => {
  const fixes = [
    denver(Date.UTC(2024, 5, 1, 18)), denver(Date.UTC(2025, 0, 1, 3)), // New Year's Eve, 20:00 in Denver
    nyc(Date.UTC(2025, 6, 1, 18)), denver(Date.UTC(2025, 7, 1, 18)),
    { t: Date.UTC(2026, 1, 1), lat: 25.03, lon: 121.56 }, // not in the US
  ];
  const { visits, years } = collectYears(fixes, counties, interstates);
  expect(years).toEqual([{ year: "2024", counties: 1, miles: 0 }, { year: "2025", counties: 2, miles: 0 }]);
  expect(visits).toEqual(counties.collect(fixes));
});
