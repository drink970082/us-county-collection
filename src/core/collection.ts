import type { Visit } from "./counties";

/** What the browser remembers: no coordinates, only county ids, first-visit dates and day counts. Older saves have no day counts. */
export interface Saved { v: 1; visits: [id: string, firstDay: string, days?: number][]; edits: [id: string, on: boolean][] }

/** Lower bounds of the day-count colors. Level 1 is the first one, 0 is not visited. */
export const LEVELS = [1, 2, 5, 10, 30];
export const NO_COUNT = LEVELS.length + 1;

/** Counties found in the file plus the user's corrections. Corrections survive a new import. */
export class Collection {
  private auto = new Map<string, { firstDay: string; days?: number }>();
  private edits = new Map<string, boolean>();

  import(visits: Visit[]) { this.auto = new Map(visits.map((v) => [v.id, { firstDay: v.firstDay, days: v.days }])); }
  has(id: string) { return this.edits.get(id) ?? this.auto.has(id); }
  firstDay(id: string) { return this.auto.get(id)?.firstDay; }
  /** Days with a location point in the county. Undefined when unknown: added by hand, or saved before days were counted. */
  days(id: string) { return this.has(id) ? this.auto.get(id)?.days : 0; }
  level(id: string) { const d = this.days(id); return d === undefined ? NO_COUNT : LEVELS.filter((min) => d >= min).length; }
  isEdited(id: string) { return this.edits.has(id); }
  set(id: string, on: boolean) { if (on === this.auto.has(id)) this.edits.delete(id); else this.edits.set(id, on); }
  clear() { this.auto.clear(); this.edits.clear(); }

  save(): Saved { return { v: 1, visits: [...this.auto].map(([id, a]) => a.days === undefined ? [id, a.firstDay] : [id, a.firstDay, a.days]), edits: [...this.edits] }; }
  load(text: string | null) {
    try {
      const s = JSON.parse(text ?? "") as Saved;
      if (s.v !== 1) return;
      const visits = new Map(s.visits.map(([id, firstDay, days]) => [id, { firstDay, days }])), edits = new Map(s.edits);
      this.auto = visits; this.edits = edits;
    } catch { /* nothing saved, or unreadable: start empty */ }
  }
}
