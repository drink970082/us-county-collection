import type { Visit } from "./counties";
import type { Driven, Range } from "./interstates";
import type { Year } from "./years";

/**
 * What the browser remembers: no coordinates, only county ids, first-visit dates, day counts,
 * mile ranges on Interstates and yearly totals. Older saves lack some of these.
 */
export interface Saved { v: 1; visits: [id: string, firstDay: string, days?: number][]; roads?: [name: string, ranges: Range[]][]; years?: Year[] }

/** Lower bounds of the day-count colors. Level 1 is the first one, 0 is not visited. */
export const LEVELS = [1, 2, 5, 10, 30];
export const NO_COUNT = LEVELS.length + 1;

/** Counties and Interstates found in the file. */
export class Collection {
  private found = new Map<string, { firstDay: string; days?: number }>();

  /** Undefined when saved before Interstates were measured. */
  roads: Driven[] | undefined = [];
  /** Undefined when saved before years were summarized. */
  years: Year[] | undefined = [];

  import(visits: Visit[], roads: Driven[], years: Year[]) {
    this.roads = roads; this.years = years;
    this.found = new Map(visits.map((v) => [v.id, { firstDay: v.firstDay, days: v.days }]));
  }
  has(id: string) { return this.found.has(id); }
  firstDay(id: string) { return this.found.get(id)?.firstDay; }
  /** Days with a location point in the county. Undefined when saved before days were counted. */
  days(id: string) { return this.has(id) ? this.found.get(id)!.days : 0; }
  level(id: string) { const d = this.days(id); return d === undefined ? NO_COUNT : LEVELS.filter((min) => d >= min).length; }
  clear() { this.found.clear(); this.roads = []; this.years = []; }

  save(): Saved {
    const tenth = (n: number) => Math.round(n * 10) / 10;
    return {
      v: 1, visits: [...this.found].map(([id, a]) => a.days === undefined ? [id, a.firstDay] : [id, a.firstDay, a.days]),
      roads: this.roads?.map((r) => [r.name, r.ranges.map(([a, b]): Range => [tenth(a), tenth(b)])]),
      years: this.years,
    };
  }
  load(text: string | null) {
    try {
      const s = JSON.parse(text ?? "") as Saved;
      if (s.v !== 1) return;
      this.found = new Map(s.visits.map(([id, firstDay, days]) => [id, { firstDay, days }]));
      this.roads = s.roads?.map(([name, ranges]) => ({ name, ranges }));
      this.years = s.years;
    } catch { /* nothing saved, or unreadable: start empty */ }
  }
}
