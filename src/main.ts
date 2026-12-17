import "./style.css";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { download, drawCard, levelLabel } from "./card";
import { Collection, LEVELS } from "./core/collection";
import type { CountyProps } from "./core/counties";
import { cut, decode, overlap, total, type Range, type Route } from "./core/interstates";
import { createMap, type Mode, type Roads } from "./map";
import { STATES } from "./states";
import type { Reply, Request } from "./worker";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
  const e = document.createElement(tag); e.className = cls; e.textContent = text; return e;
};
const KEY = "us-county-collection";
const data = (f: string) => new URL(`data/${f}`, document.baseURI).href;
const status = (text: string, error = false) => { $("status").textContent = text; $("status").classList.toggle("error", error); };

const dayCount = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`;

interface Row { id: string; name: string; st: string }
interface StateRow { box: HTMLDetailsElement; counties: Row[]; num: HTMLElement; bar: HTMLElement; list: HTMLElement }

async function main() {
  const res = await fetch(data("counties-display.json"));
  if (!res.ok) return status("Could not load the map. Reload the page to try again.", true);
  const topo = (await res.json()) as Topology;
  const obj = topo.objects.counties as GeometryCollection<CountyProps>;
  const fc = feature(topo, obj);
  const st = (g: unknown) => (g as { properties: CountyProps }).properties.st;
  const rows: Row[] = fc.features.map((f) => ({ id: String(f.id), name: f.properties.name, st: f.properties.st }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const coll = new Collection();
  coll.load(localStorage.getItem(KEY));

  const describe = (id: string) => {
    const r = byId.get(id)!, day = coll.firstDay(id), n = coll.days(id);
    const how = !coll.has(id) ? "not visited" : `${n ? `${dayCount(n)}, ` : ""}first visited ${day}`;
    return `${r.name}, ${STATES[r.st]}: ${how}`;
  };
  const stateLines = mesh(topo, obj, (a, b) => a === b || st(a) !== st(b));
  const map = createMap(fc, stateLines, describe, (name) => {
    const r = routes.find((x) => x.name === name)!, n = total(rangesOf(name));
    return `${name}: ${n ? `${mi(n)} of ${mi(r.miles)} miles` : "not traveled"}`;
  });

  let routes: Route[] = [], roads: Roads | undefined;
  const mi = (n: number) => Math.round(n).toLocaleString("en-US");
  const rangesOf = (name: string): Range[] => coll.roads?.find((r) => r.name === name)?.ranges ?? [];
  const lines = (of: (r: Route) => Range[]): Roads["all"] => ({
    type: "FeatureCollection",
    features: routes.map((r) => ({ type: "Feature", properties: { name: r.name }, geometry: { type: "MultiLineString", coordinates: cut(r, of(r)) } })),
  });
  /** Redraw the Interstates on the map and in the list. Does nothing until they are loaded. */
  function showRoads() {
    if (!routes.length) return;
    roads = { all: roads?.all ?? lines((r) => [[0, r.miles]]), on: lines((r) => rangesOf(r.name)) };
    map.roads(roads);
    const done = routes.map((r) => ({ r, n: total(rangesOf(r.name)) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    $("roads").replaceChildren(...done.map(({ r, n }) => {
      const row = el("div", "state road"), track = el("span", "track"), bar = el("span", "bar");
      bar.style.width = `${Math.min(100, (n / r.miles) * 100)}%`; track.append(bar);
      row.append(el("span", "name", r.name), el("span", "num", `${mi(n)} of ${mi(r.miles)} mi (${percent(n, r.miles)})`), track);
      return row;
    }));
    $("roads-old").hidden = coll.roads !== undefined;
  }

  const states = new Map<string, StateRow>();
  for (const [code, name] of Object.entries(STATES)) {
    const counties = rows.filter((r) => r.st === code).sort((a, b) => a.name.localeCompare(b.name));
    const box = el("details", "state"), head = el("summary"), num = el("span", "num"), track = el("span", "track"), bar = el("span", "bar"), list = el("ul", "counties");
    track.append(bar); head.append(el("span", "name", name), num, track); box.append(head, list);
    const row: StateRow = { box, counties, num, bar, list };
    box.addEventListener("toggle", () => fillList(row));
    states.set(code, row);
  }

  function fillList(s: StateRow) {
    s.list.replaceChildren(...(!s.box.open ? [] : s.counties.map((c) => {
      const n = coll.days(c.id), item = el("li", coll.has(c.id) ? "on" : "");
      item.append(el("span", "", c.name), el("span", "days", n ? dayCount(n) : ""));
      return item;
    })));
  }
  const visited = (s: StateRow) => s.counties.filter((c) => coll.has(c.id)).length;
  const percent = (n: number, of: number) => { const p = (n / of) * 100; return n && p < 1 ? "<1%" : n < of && p > 99 ? "99%" : `${Math.round(p)}%`; };
  let of = "", where = "", mode: Mode = "visited", isSample = false;
  function totals() {
    let sum = 0, touched = 0, dc = 0;
    for (const [code, s] of states) {
      const n = visited(s); sum += n;
      if (n) { if (code === "11") dc = 1; else touched++; }
      s.num.textContent = `${n} of ${s.counties.length} (${percent(n, s.counties.length)})`;
      s.bar.style.width = `${(n / s.counties.length) * 100}%`;
    }
    if (mode === "interstates") {
      // Stretches with two numbers count once.
      const unique = (r: Route, x: Range[]) => total(x) - overlap(x, r.shared);
      const all = routes.reduce((s, r) => s + unique(r, [[0, r.miles]]), 0), used = routes.filter((r) => rangesOf(r.name).length).length;
      const n = routes.reduce((s, r) => s + unique(r, rangesOf(r.name)), 0);
      of = `of ${mi(all)} Interstate miles`; where = `on ${used} ${used === 1 ? "route" : "routes"}`;
      $<HTMLButtonElement>("image").disabled = !n;
      $("count").textContent = mi(n); $("count-note").textContent = `${of} (${percent(n, all)}), ${where}`;
      return;
    }
    of = `of ${rows.length.toLocaleString("en-US")} US counties`;
    where = `in ${touched} ${touched === 1 ? "state" : "states"}${dc ? " and DC" : ""}`;
    $<HTMLButtonElement>("image").disabled = !sum;
    $("count").textContent = sum.toLocaleString("en-US");
    $("count-note").textContent = `of ${rows.length.toLocaleString("en-US")} counties (${percent(sum, rows.length)}), ${where}`;
  }
  function showYears() {
    const fresh = new Map<string, Row[]>();
    for (const r of rows) {
      const year = coll.firstDay(r.id)?.slice(0, 4);
      if (year) fresh.set(year, [...(fresh.get(year) ?? []), r]);
    }
    const most = Math.max(1, ...[...fresh.values()].map((x) => x.length));
    $("years").replaceChildren(...[...(coll.years ?? [])].reverse().map((y) => {
      const found = (fresh.get(y.year) ?? []).sort((a, b) => coll.firstDay(a.id)!.localeCompare(coll.firstDay(b.id)!) || a.name.localeCompare(b.name));
      const box = el("details", "state"), head = el("summary"), track = el("span", "track"), bar = el("span", "bar"), list = el("ul", "firsts");
      bar.style.width = `${(found.length / most) * 100}%`; track.append(bar);
      head.append(el("span", "name", y.year), el("span", "num", `${found.length} new ${found.length === 1 ? "county" : "counties"}`), track);
      list.append(...found.map((r) => {
        const item = el("li"), day = coll.firstDay(r.id)!;
        item.append(el("span", "", `${r.name}, ${STATES[r.st]}`), el("span", "days", day.slice(5)));
        return item;
      }));
      box.append(head, el("p", "muted", `${y.counties.toLocaleString("en-US")} ${y.counties === 1 ? "county" : "counties"} visited, ${mi(y.miles)} Interstate miles`), list);
      return box;
    }));
    $("years-old").hidden = coll.years !== undefined;
  }
  function sortStates() {
    const share = (s: StateRow) => visited(s) / s.counties.length;
    $("states").replaceChildren(...[...states.values()].sort((a, b) => share(b) - share(a)).map((s) => s.box));
  }
  function legend() {
    const old = rows.some((r) => coll.days(r.id) === undefined);
    $("image-note").hidden = mode !== "days";
    $("legend").hidden = mode !== "days";
    $("no-count").hidden = $("recount").hidden = !old;
  }
  async function colorBy(by: Mode) {
    if (by === "interstates" && !routes.length) {
      try {
        const res = await fetch(data("interstates.json"));
        if (!res.ok) throw new Error(String(res.status));
        routes = decode(await res.json());
      } catch { return status("Could not load the Interstates. Check your connection and try again.", true); }
      showRoads();
    }
    mode = by; map.color(by); legend(); totals();
    $("by-county").hidden = by === "interstates"; $("by-road").hidden = by !== "interstates";
    document.querySelectorAll<HTMLElement>("[data-color]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.color === by)));
  }
  $("levels").replaceChildren(...LEVELS.map((_, i) => {
    const item = el("li"), swatch = el("span", "swatch");
    swatch.style.background = `var(--days-${i + 1})`;
    item.append(swatch, levelLabel(i));
    return item;
  }));
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(coll.save())); }
    catch { status("Your browser blocked saving, so this list will be gone when you close the page.", true); }
  }
  function refresh() {
    for (const r of rows) map.paint(r.id, coll.level(r.id));
    showRoads(); showYears(); totals(); legend(); sortStates(); states.forEach(fillList);
  }

  let busy = false;
  function open(file: File | undefined, sample = false) {
    if (!file || busy) return;
    busy = true; status(sample ? "Reading the sample..." : `Reading ${file.name}...`);
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const done = (r: Reply) => {
      w.terminate(); busy = false; $<HTMLInputElement>("file").value = "";
      if (!r.ok) return status(r.message, true);
      isSample = sample; coll.import(r.visits, r.roads, r.years); refresh();
      if (sample) return status(`Sample: a made-up year of trips from Chicago, ${r.visits.length} counties. It is not saved. Reload the page to leave it.`);
      status(r.visits.length ? `Found ${r.visits.length} ${r.visits.length === 1 ? "county" : "counties"} in ${r.fixes.toLocaleString("en-US")} location points.` : "This file has no location points in the United States.");
      save();
    };
    w.onmessage = (e: MessageEvent<Reply>) => done(e.data);
    w.onerror = () => done({ ok: false, message: "This file could not be read. It may be too large for this device." });
    w.postMessage({ file, countiesUrl: data("counties-calc.json"), interstatesUrl: data("interstates.json") } satisfies Request);
  }

  totals(); sortStates();
  await map.ready;
  refresh();
  $("file").onchange = () => open($<HTMLInputElement>("file").files?.[0]);
  $("image").onclick = async () => {
    try {
      await download(drawCard(fc, stateLines, { count: $("count").textContent!, of, where, mode, sample: isSample, roads: mode === "interstates" ? roads : undefined, level: (id) => coll.level(id) }), mode === "interstates" ? "us-interstates.png" : "us-counties.png");
    } catch { status("Could not make the image in this browser.", true); }
  };
  $("sample").onclick = async () => {
    try {
      const res = await fetch(data("sample-timeline.json"));
      if (!res.ok) throw new Error(String(res.status));
      open(new File([await res.blob()], "sample-timeline.json"), true);
    } catch { status("Could not load the sample. Check your connection and try again.", true); }
  };
  document.addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
  document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
  document.addEventListener("drop", (e) => { e.preventDefault(); $("drop").classList.remove("over"); open(e.dataTransfer?.files[0]); });
  document.querySelectorAll<HTMLElement>("[data-view]").forEach((b) => { b.onclick = () => map.show(b.dataset.view!); });
  document.querySelectorAll<HTMLElement>("[data-color]").forEach((b) => { b.onclick = () => void colorBy(b.dataset.color as Mode); });
  document.querySelectorAll<HTMLElement>("[data-list]").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll<HTMLElement>("[data-list]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $("by-state").hidden = b.dataset.list !== "state"; $("by-year").hidden = b.dataset.list !== "year";
    };
  });
  $("clear").onclick = () => {
    if (!confirm("Remove the saved county list from this browser?")) return;
    isSample = false; coll.clear(); localStorage.removeItem(KEY); refresh(); status("Saved data removed.");
  };
  document.body.dataset.ready = "1";
}
void main();
