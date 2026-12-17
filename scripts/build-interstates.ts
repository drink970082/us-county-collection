// Writes public/data/interstates.json: one centerline per one- or two-digit Interstate, with mile measures.
// Source: Census TIGER 2025 primary roads, where each direction of travel is a separate line.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LENGTHS } from "./interstate-lengths";

type P = [lon: number, lat: number];
interface Edge { a: string; b: string; pts: P[]; L: number; names: Set<string> }

const root = fileURLToPath(new URL("..", import.meta.url));
const zip = join(root, ".cache/census/roads.zip");
if (!existsSync(zip)) {
  mkdirSync(join(root, ".cache/census"), { recursive: true });
  execFileSync("curl", ["-sSfL", "-o", zip, "https://www2.census.gov/geo/tiger/TIGER2025/PRIMARYROADS/tl_2025_us_primaryroads.zip"], { stdio: "inherit" });
}
const tmp = join(mkdtempSync(join(tmpdir(), "roads-")), "roads.json");
execFileSync("npx", ["mapshaper-xl", "4gb", zip, "-simplify", "dp", "interval=10", "-o", tmp, "format=topojson", "no-quantization"], { cwd: root, stdio: "inherit" });
const topo = JSON.parse(readFileSync(tmp, "utf8"));

const R = 3958.8, rad = Math.PI / 180;
const dist = (a: P, b: P) => {
  const h = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};
const length = (pts: P[]) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1]!, p) : 0), 0);
const key = (p: P) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
const unkey = (k: string) => k.split(",").map(Number) as P;

/** "I- 35 E" -> "35E", "I- 10 W" -> "10". Null for business loops, express lanes and three-digit routes. */
function route(full: string | null): string | null {
  const m = /^(?:[ENSW] )?I- ?(\d{1,2}) ?([ENSWC])?$/.exec(full ?? "");
  if (!m) return null;
  return (m[1] === "35" && /[EW]/.test(m[2] ?? "")) || (m[1] === "69" && /[CEW]/.test(m[2] ?? "")) ? m[1]! + m[2]! : m[1]!;
}
/** Numbers used by two unrelated roads. */
function label(r: string, p: P): string {
  const west = p[0] < -100;
  if (r === "76") return west ? "I-76 (CO-NE)" : "I-76 (OH-NJ)";
  if (r === "84") return west ? "I-84 (OR-UT)" : "I-84 (PA-MA)";
  if (r === "86") return west ? "I-86 (ID)" : "I-86 (PA-NY)";
  if (r === "87") return p[1] < 38 ? "I-87 (NC)" : "I-87 (NY)";
  if (r === "88") return p[0] < -85 ? "I-88 (IL)" : "I-88 (NY)";
  if (r === "42") return p[0] < -85 ? "I-42 (AR)" : "I-42 (NC)";
  return `I-${r}`;
}

// --- graph of every primary road; arcs are shared between features, so they join where roads meet
const obj = Object.values(topo.objects)[0] as { geometries: { type: string; arcs: any; properties: { FULLNAME: string | null } }[] };
const edges: Edge[] = (topo.arcs as P[][]).map((pts) => ({ a: key(pts[0]!), b: key(pts.at(-1)!), pts, L: length(pts), names: new Set<string>() }));
for (const g of obj.geometries) {
  const r = route(g.properties.FULLNAME);
  if (r) for (const i of (g.arcs as any[]).flat(2) as number[]) { const e = edges[i < 0 ? ~i : i]!; e.names.add(label(r, e.pts[0]!)); }
}
const adj = new Map<string, Edge[]>();
const link = (e: Edge) => { for (const k of [e.a, e.b]) { const l = adj.get(k); if (l) l.push(e); else adj.set(k, [e]); } };
edges.forEach(link);

class Heap {
  private h: [number, string][] = [];
  get size() { return this.h.length; }
  push(x: [number, string]) { const h = this.h; let i = h.push(x) - 1; while (i) { const p = (i - 1) >> 1; if (h[p]![0] <= h[i]![0]) break; [h[p], h[i]] = [h[i]!, h[p]!]; i = p; } }
  pop() {
    const h = this.h, top = h[0]!, last = h.pop()!;
    if (h.length) { h[0] = last; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1]![0] < h[c]![0]) c++; if (h[i]![0] <= h[c]![0]) break; [h[c], h[i]] = [h[i]!, h[c]!]; i = c; } }
    return top;
  }
}
function dijkstra(from: string[], weight: (e: Edge) => number, extra: Map<string, Edge[]>, max = Infinity) {
  const d = new Map<string, number>(), via = new Map<string, Edge>(), q = new Heap();
  for (const k of from) { d.set(k, 0); q.push([0, k]); }
  while (q.size) {
    const [w, k] = q.pop();
    if (w > d.get(k)! || w > max) continue;
    for (const e of [...(adj.get(k) ?? []), ...(extra.get(k) ?? [])]) {
      const n = e.a === k ? e.b : e.a, v = w + weight(e);
      if (v < (d.get(n) ?? Infinity)) { d.set(n, v); via.set(n, e); q.push([v, n]); }
    }
  }
  return { d, via };
}
function walk(to: string, via: Map<string, Edge>): P[] {
  const out: P[] = [unkey(to)];
  for (let k = to, e = via.get(k); e; e = via.get(k)) {
    out.push(...(e.b === k ? [...e.pts].reverse() : e.pts).slice(1));
    k = e.a === k ? e.b : e.a;
  }
  return out;
}

const BRIDGE = 1; // miles: gap closed directly
/** Miles: gap closed along other primary roads. Census leaves out the I-5 name for 47 miles at Shasta Lake. */
const joinMiles = (name: string) => (name === "I-5" ? 60 : 25);
function centerlines(name: string): P[][] {
  const own = edges.filter((e) => e.names.has(name)), nodes = [...new Set(own.flatMap((e) => [e.a, e.b]))];
  const extra = new Map<string, Edge[]>();
  const add = (e: Edge) => { for (const k of [e.a, e.b]) { const l = extra.get(k); if (l) l.push(e); else extra.set(k, [e]); } };
  const pos = nodes.map(unkey);
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (Math.abs(pos[i]![1] - pos[j]![1]) > 0.02 || Math.abs(pos[i]![0] - pos[j]![0]) > 0.03) continue;
    const L = dist(pos[i]!, pos[j]!);
    if (L <= BRIDGE) add({ a: nodes[i]!, b: nodes[j]!, pts: [pos[i]!, pos[j]!], L, names: new Set(["bridge"]) });
  }
  const weight = (e: Edge) => (e.names.has(name) ? e.L : e.names.has("bridge") ? e.L * 10 + 0.02 : e.L * 4);
  // Pieces: own arcs and bridges first, then pieces within reach along other primary roads.
  const inside = (e: Edge) => (e.names.has(name) || e.names.has("bridge") ? 0 : e.L);
  const JOIN = joinMiles(name), left = new Set(nodes), out: P[][] = [];
  while (left.size) {
    let group = [[...left][0]!];
    for (let size = 0; size !== group.length;) { size = group.length; const { d } = dijkstra(group, inside, extra, JOIN); group = nodes.filter((k) => (d.get(k) ?? Infinity) <= JOIN); }
    group.forEach((k) => left.delete(k));
    const far = (d: Map<string, number>) => group.reduce((a, b) => ((d.get(b) ?? -1) > (d.get(a) ?? -1) ? b : a));
    const end = far(dijkstra([group[0]!], weight, extra).d), { d, via } = dijkstra([end], weight, extra);
    const line = walk(far(d), via);
    if (length(line) >= 1) out.push(line);
  }
  return out.sort((a, b) => length(b) - length(a));
}

// --- routes, in number order
const names = [...new Set(edges.flatMap((e) => [...e.names]))].sort((a, b) => parseInt(a.slice(2)) - parseInt(b.slice(2)) || a.localeCompare(b));
const CELL = 0.02, grid = new Map<string, [P, P][]>();
const cell = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
function nearEarlier(p: P): boolean { // within 100 m of a lower-numbered route
  const kx = Math.cos(p[1] * rad);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b] of grid.get(cell(p[0] + i * CELL, p[1] + j * CELL)) ?? []) {
    const ax = (a[0] - p[0]) * kx, ay = a[1] - p[1], dx = (b[0] - a[0]) * kx, dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(ax + t * dx, ay + t * dy) * 111195 < 100) return true;
  }
  return false;
}
/** Points every 0.2 miles at most, for the overlap test. */
function* dense(pts: P[]): Generator<[P, number]> {
  let m = 0; yield [pts[0]!, 0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, L = dist(a, b), n = Math.ceil(L / 0.2);
    for (let k = 1; k <= n; k++) yield [[a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], m + (L * k) / n];
    m += L;
  }
}
const routes = names.map((name) => {
  const pieces = centerlines(name), shared: [number, number][] = [], all: [P, P][] = [];
  let base = 0;
  for (const pts of pieces) {
    let from: number | null = null, prev: P | null = null, last = 0;
    for (const [p, m] of dense(pts)) {
      const on = nearEarlier(p);
      if (on && from === null) from = m;
      if (!on && from !== null) { if (m - from > 0.5) shared.push([base + from, base + m]); from = null; }
      if (prev) all.push([prev, p]);
      prev = p; last = m;
    }
    if (from !== null) shared.push([base + from, base + last]);
    base += last;
  }
  for (const s of all) { const k = cell(...s[0]), l = grid.get(k); if (l) l.push(s); else grid.set(k, [s]); }
  return { name, miles: base, pieces, shared };
});

const E5 = 1e5;
const encode = (pts: P[]) => { let x = 0, y = 0; return pts.flatMap((p) => { const X = Math.round(p[0] * E5), Y = Math.round(p[1] * E5), d = [X - x, Y - y]; x = X; y = Y; return d; }); };
const r1 = (n: number) => Math.round(n * 10) / 10;
writeFileSync(join(root, "public/data/interstates.json"), JSON.stringify(routes.map((r) => ({ name: r.name, pieces: r.pieces.map(encode), shared: r.shared.map((s) => s.map(r1)) }))));

let total = 0, overlap = 0;
for (const r of routes) {
  const want = LENGTHS[r.name], err = want ? (r.miles / want - 1) * 100 : NaN;
  total += r.miles; overlap += r.shared.reduce((s, [a, b]) => s + b - a, 0);
  console.log(`${Math.abs(err) <= 2 ? "ok  " : "LOOK"} ${r.name.padEnd(14)} ${r.miles.toFixed(1).padStart(7)} official ${String(want ?? "-").padStart(8)} ${err.toFixed(1).padStart(6)}%  pieces ${r.pieces.map((p) => Math.round(length(p))).join("+")}`);
}
console.log(`total ${total.toFixed(0)}, of which shared ${overlap.toFixed(0)}`);
