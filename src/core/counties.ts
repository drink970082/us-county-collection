import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Fix } from "./types";

export interface CountyProps { name: string; st: string }
interface County { id: string; name: string; st: string; box: [number, number, number, number]; rings: number[][][] }
/** `firstDay` is a local date, `days` the number of different local dates with a fix in the county. */
export interface Visit { id: string; firstDay: string; days: number; fixes: number }

/** Point-in-county lookup with a 1-degree grid index. */
export class CountyIndex {
  readonly counties: County[] = [];
  private grid = new Map<number, County[]>();

  constructor(topology: Topology) {
    const obj = topology.objects.counties as GeometryCollection<CountyProps>;
    for (const f of feature(topology, obj).features) {
      const g = f.geometry;
      const rings = (g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : []) as number[][][];
      const box: County["box"] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const r of rings) for (const p of r) {
        box[0] = Math.min(box[0], p[0]!); box[1] = Math.min(box[1], p[1]!);
        box[2] = Math.max(box[2], p[0]!); box[3] = Math.max(box[3], p[1]!);
      }
      const c: County = { id: String(f.id), name: f.properties.name, st: f.properties.st, box, rings };
      this.counties.push(c);
      for (let x = Math.floor(box[0]); x <= box[2]; x++) for (let y = Math.floor(box[1]); y <= box[3]; y++) {
        const k = key(x, y), cell = this.grid.get(k);
        if (cell) cell.push(c); else this.grid.set(k, [c]);
      }
    }
  }

  find(lon: number, lat: number): County | null {
    for (const c of this.grid.get(key(Math.floor(lon), Math.floor(lat))) ?? []) {
      const b = c.box;
      if (lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3] && inside(c.rings, lon, lat)) return c;
    }
    return null;
  }

  /** Counties with at least one fix inside, in order of first visit. `fixes` must be sorted by time. */
  collect(fixes: Fix[]): Visit[] {
    const out = new Map<string, Visit>(), days = new Map<string, Set<string>>();
    for (const f of fixes) {
      const c = this.find(f.lon, f.lat);
      if (!c) continue;
      const day = localDay(f), v = out.get(c.id);
      if (v) { v.fixes++; v.days = days.get(c.id)!.add(day).size; }
      else { out.set(c.id, { id: c.id, firstDay: day, days: 1, fixes: 1 }); days.set(c.id, new Set([day])); }
    }
    return [...out.values()];
  }
}

/**
 * Local date from longitude (15 degrees per hour). The UTC offset in the file is the
 * exporting phone's, not the place's, so it cannot be used. Midnight can be off by an hour or so.
 */
export function localDay(f: Fix): string {
  const hours = f.lon > 0 ? -12 : Math.round(f.lon / 15); // the US only passes 180 degrees in the Aleutians
  return new Date(f.t + hours * 3_600_000).toISOString().slice(0, 10);
}

const key = (x: number, y: number) => (x + 180) * 1000 + (y + 90);

/** Even-odd rule over every ring, so holes and multi-part counties both work. */
function inside(rings: number[][][], x: number, y: number): boolean {
  let hit = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const xi = r[i]![0]!, yi = r[i]![1]!, xj = r[j]![0]!, yj = r[j]![1]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}
