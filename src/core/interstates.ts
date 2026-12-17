import { miles } from "./ground";
import type { Fix } from "./types";

/** One route in public/data/interstates.json. `pieces` are delta-encoded lon, lat in 1e-5 degrees. `shared` are mile ranges that also belong to a lower-numbered route. */
export interface RouteData { name: string; pieces: number[][]; shared: Range[] }
export type Range = [from: number, to: number];
export interface Driven { name: string; ranges: Range[] }
interface Seg { route: number; piece: number; m: number; L: number; ax: number; ay: number; bx: number; by: number }
export interface Route { name: string; miles: number; shared: Range[]; pieces: { pts: [number, number][]; m: number[] }[] }

const CELL = 0.05, M = 111_195, RAD = Math.PI / 180;
const NEAR_M = 150; // a fix this close is on the road
const LOOSE_M = 2000; // coarse fixes between two close ones may stray this far
const DETOUR = 1.3, SLACK = 0.5; // road distance allowed for a straight-line distance
const MIN_TOTAL = 1; // miles: less than this on a route is most likely a crossing or a nearby street
const MAX_GAP = 60, MIN_MPH = 50, TOP_MPH = 95;

export function decode(data: RouteData[]): Route[] {
  return data.map((r) => {
    let at = 0;
    const pieces = r.pieces.map((d) => {
      const pts: [number, number][] = [], m: number[] = [];
      for (let i = 0, x = 0, y = 0; i < d.length; i += 2) {
        x += d[i]!; y += d[i + 1]!;
        const p: [number, number] = [x / 1e5, y / 1e5], q = pts.at(-1);
        if (q) at += miles({ t: 0, lon: q[0], lat: q[1] }, { t: 0, lon: p[0], lat: p[1] });
        pts.push(p); m.push(at);
      }
      return { pts, m };
    });
    return { name: r.name, miles: at, shared: r.shared, pieces };
  });
}

/** The parts of a route inside the mile ranges, as lines. */
export function cut(route: Route, ranges: Range[]): [number, number][][] {
  const out: [number, number][][] = [];
  for (const { pts, m } of route.pieces) for (const [a, b] of ranges) {
    const line: [number, number][] = [];
    for (let i = 1; i < pts.length; i++) {
      const m0 = m[i - 1]!, m1 = m[i]!, p = pts[i - 1]!, q = pts[i]!;
      if (m1 <= a || m0 >= b) continue;
      const at = (x: number): [number, number] => { const t = (x - m0) / (m1 - m0); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
      if (!line.length) line.push(at(Math.max(a, m0)));
      line.push(at(Math.min(b, m1)));
    }
    if (line.length) out.push(line);
  }
  return out;
}

/** Sort and merge overlapping ranges. */
export function union(ranges: Range[]): Range[] {
  const out: Range[] = [];
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}
export const total = (ranges: Range[]) => ranges.reduce((s, [a, b]) => s + b - a, 0);
export const overlap = (a: Range[], b: Range[]) => a.reduce((s, x) => s + b.reduce((t, y) => t + Math.max(0, Math.min(x[1], y[1]) - Math.max(x[0], y[0])), 0), 0);

/** Finds which miles of each Interstate were driven. */
export class InterstateIndex {
  readonly routes: Route[];
  private grid = new Map<number, Seg[]>();

  constructor(data: RouteData[]) {
    this.routes = decode(data);
    this.routes.forEach((r, route) => r.pieces.forEach(({ pts, m }, piece) => {
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, s: Seg = { route, piece, m: m[i - 1]!, L: m[i]! - m[i - 1]!, ax, ay, bx, by };
        // Pad by the loose distance, so a lookup only needs the cell of the fix.
        const py = LOOSE_M / M, px = py / Math.cos(Math.max(Math.abs(ay), Math.abs(by)) * RAD);
        for (let x = Math.floor((Math.min(ax, bx) - px) / CELL); x <= (Math.max(ax, bx) + px) / CELL; x++)
          for (let y = Math.floor((Math.min(ay, by) - py) / CELL); y <= (Math.max(ay, by) + py) / CELL; y++) {
            const k = x * 10_000 + y, cell = this.grid.get(k);
            if (cell) cell.push(s); else this.grid.set(k, [s]);
          }
      }
    }));
  }

  /** Nearest point on every route within the loose distance. */
  private near(f: Fix) {
    const out = new Map<number, { off: number; m: number; piece: number }>(), kx = Math.cos(f.lat * RAD);
    for (const s of this.grid.get(Math.floor(f.lon / CELL) * 10_000 + Math.floor(f.lat / CELL)) ?? []) {
      const ax = (s.ax - f.lon) * kx, ay = s.ay - f.lat, dx = (s.bx - s.ax) * kx, dy = s.by - s.ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const off = Math.hypot(ax + t * dx, ay + t * dy) * M, best = out.get(s.route);
      if (off <= LOOSE_M && (!best || off < best.off)) out.set(s.route, { off, m: s.m + t * s.L, piece: s.piece });
    }
    return out;
  }

  /**
   * Link consecutive close fixes along a route. Coarse fixes in between are tolerated if the
   * speed along the road is a freeway speed. `fixes` must be sorted by time and on the ground.
   */
  collect(fixes: Fix[]): Driven[] {
    const found = new Map<number, Range[]>();
    let anchors = new Map<number, { i: number; f: Fix; m: number; piece: number }>();
    fixes.forEach((f, i) => {
      const near = this.near(f), next: typeof anchors = new Map();
      for (const [route, n] of near) {
        const a = anchors.get(route);
        if (n.off > NEAR_M) { if (a) next.set(route, a); continue; }
        next.set(route, { i, f, m: n.m, piece: n.piece });
        if (!a || a.piece !== n.piece) continue;
        const d = Math.abs(n.m - a.m), h = (f.t - a.f.t) / 3_600_000, minute = 1 / 60;
        if (d > miles(a.f, f) * DETOUR + SLACK || d > MAX_GAP || d / (h + minute) > TOP_MPH) continue;
        if (i > a.i + 1 && d / Math.max(h, minute) < MIN_MPH) continue;
        const list = found.get(route), r: Range = a.m < n.m ? [a.m, n.m] : [n.m, a.m];
        if (list) list.push(r); else found.set(route, [r]);
      }
      anchors = next;
    });
    return [...found].sort((a, b) => a[0] - b[0]).map(([r, ranges]) => ({ name: this.routes[r]!.name, ranges: union(ranges) })).filter((d) => total(d.ranges) >= MIN_TOTAL);
  }
}
