import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Fix } from "./types";

export interface CountyProps { name: string; st: string }
interface County { id: string; name: string; st: string; box: [number, number, number, number]; rings: number[][][] }
export interface Visit { id: string; first: number; fixes: number }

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
    const out = new Map<string, Visit>();
    for (const f of fixes) {
      const c = this.find(f.lon, f.lat);
      if (!c) continue;
      const v = out.get(c.id);
      if (v) v.fixes++; else out.set(c.id, { id: c.id, first: f.t, fixes: 1 });
    }
    return [...out.values()];
  }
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
