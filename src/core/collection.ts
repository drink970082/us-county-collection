import type { Visit } from "./counties";

/** What the browser remembers: no coordinates, only county ids and first-visit dates. */
export interface Saved { v: 1; visits: [id: string, firstDay: string][]; edits: [id: string, on: boolean][] }

/** Counties found in the file plus the user's corrections. Corrections survive a new import. */
export class Collection {
  private auto = new Map<string, string>();
  private edits = new Map<string, boolean>();

  import(visits: Visit[]) { this.auto = new Map(visits.map((v) => [v.id, new Date(v.first).toISOString().slice(0, 10)])); }
  has(id: string) { return this.edits.get(id) ?? this.auto.has(id); }
  firstDay(id: string) { return this.auto.get(id); }
  isEdited(id: string) { return this.edits.has(id); }
  set(id: string, on: boolean) { if (on === this.auto.has(id)) this.edits.delete(id); else this.edits.set(id, on); }
  clear() { this.auto.clear(); this.edits.clear(); }

  save(): Saved { return { v: 1, visits: [...this.auto], edits: [...this.edits] }; }
  load(text: string | null) {
    try {
      const s = JSON.parse(text ?? "") as Saved;
      if (s.v !== 1) return;
      const visits = new Map(s.visits), edits = new Map(s.edits);
      this.auto = visits; this.edits = edits;
    } catch { /* nothing saved, or unreadable: start empty */ }
  }
}
