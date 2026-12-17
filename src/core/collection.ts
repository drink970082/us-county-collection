import type { Visit } from "./counties";

/** What the browser remembers: no coordinates, only county ids, first-visit dates and day counts. Older saves have no day counts. */
export interface Saved { v: 1; visits: [id: string, firstDay: string, days?: number][] }

/** Lower bounds of the day-count colors. Level 1 is the first one, 0 is not visited. */
export const LEVELS = [1, 2, 5, 10, 30];
export const NO_COUNT = LEVELS.length + 1;

/** Counties found in the file. */
export class Collection {
  private found = new Map<string, { firstDay: string; days?: number }>();

  import(visits: Visit[]) { this.found = new Map(visits.map((v) => [v.id, { firstDay: v.firstDay, days: v.days }])); }
  has(id: string) { return this.found.has(id); }
  firstDay(id: string) { return this.found.get(id)?.firstDay; }
  /** Days with a location point in the county. Undefined when saved before days were counted. */
  days(id: string) { return this.has(id) ? this.found.get(id)!.days : 0; }
  level(id: string) { const d = this.days(id); return d === undefined ? NO_COUNT : LEVELS.filter((min) => d >= min).length; }
  clear() { this.found.clear(); }

  save(): Saved { return { v: 1, visits: [...this.found].map(([id, a]) => a.days === undefined ? [id, a.firstDay] : [id, a.firstDay, a.days]) }; }
  load(text: string | null) {
    try {
      const s = JSON.parse(text ?? "") as Saved;
      if (s.v !== 1) return;
      this.found = new Map(s.visits.map(([id, firstDay, days]) => [id, { firstDay, days }]));
    } catch { /* nothing saved, or unreadable: start empty */ }
  }
}
