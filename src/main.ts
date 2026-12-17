import "./style.css";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { Collection, LEVELS } from "./core/collection";
import type { CountyProps } from "./core/counties";
import { createMap, type Mode } from "./map";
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
    const how = !coll.has(id) ? "not visited" : coll.isEdited(id) ? "added by you" : `${n ? `${dayCount(n)}, ` : ""}first visited ${day}`;
    return `${r.name}, ${STATES[r.st]}: ${how}`;
  };
  const map = createMap(fc, mesh(topo, obj, (a, b) => a === b || st(a) !== st(b)), { describe, isOn: (id) => coll.has(id), toggle: (id) => change(id, !coll.has(id)) });

  const states = new Map<string, StateRow>();
  for (const [code, name] of Object.entries(STATES)) {
    const counties = rows.filter((r) => r.st === code).sort((a, b) => a.name.localeCompare(b.name));
    const box = el("details", "state"), head = el("summary"), num = el("span", "num"), track = el("span", "track"), bar = el("span", "bar"), list = el("div", "counties");
    track.append(bar); head.append(el("span", "name", name), num, track); box.append(head, list);
    const row: StateRow = { box, counties, num, bar, list };
    box.addEventListener("toggle", () => fillList(row));
    states.set(code, row);
  }

  function fillList(s: StateRow) {
    s.list.replaceChildren(...(!s.box.open ? [] : s.counties.map((c) => {
      const label = el("label"), input = el("input");
      input.type = "checkbox"; input.checked = coll.has(c.id); input.dataset.id = c.id;
      input.onchange = () => change(c.id, input.checked);
      const n = coll.days(c.id);
      label.append(input, el("span", "", c.name), el("span", "days", n ? dayCount(n) : ""));
      return label;
    })));
  }
  const visited = (s: StateRow) => s.counties.filter((c) => coll.has(c.id)).length;
  const percent = (n: number, of: number) => { const p = (n / of) * 100; return n && p < 1 ? "<1%" : n < of && p > 99 ? "99%" : `${Math.round(p)}%`; };
  function totals() {
    let sum = 0, touched = 0, dc = 0;
    for (const [code, s] of states) {
      const n = visited(s); sum += n;
      if (n) { if (code === "11") dc = 1; else touched++; }
      s.num.textContent = `${n} of ${s.counties.length} (${percent(n, s.counties.length)})`;
      s.bar.style.width = `${(n / s.counties.length) * 100}%`;
    }
    $("count").textContent = sum.toLocaleString("en-US");
    $("count-note").textContent = `of ${rows.length.toLocaleString("en-US")} counties (${percent(sum, rows.length)}), in ${touched} ${touched === 1 ? "state" : "states"}${dc ? " and DC" : ""}`;
  }
  function sortStates() {
    const share = (s: StateRow) => visited(s) / s.counties.length;
    $("states").replaceChildren(...[...states.values()].sort((a, b) => share(b) - share(a)).map((s) => s.box));
  }
  let mode: Mode = "visited";
  function legend() {
    const on = rows.filter((r) => coll.has(r.id)), unknown = on.some((r) => coll.days(r.id) === undefined);
    $("legend").hidden = mode !== "days";
    $("no-count").hidden = !unknown;
    $("recount").hidden = !on.some((r) => !coll.isEdited(r.id) && coll.days(r.id) === undefined);
  }
  function colorBy(by: Mode) {
    mode = by; map.color(by); legend();
    document.querySelectorAll<HTMLElement>("[data-color]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.color === by)));
  }
  $("levels").replaceChildren(...LEVELS.map((min, i) => {
    const next = LEVELS[i + 1], item = el("li"), swatch = el("span", "swatch");
    swatch.style.background = `var(--days-${i + 1})`;
    item.append(swatch, next === undefined ? `${min}+` : next - 1 === min ? `${min}` : `${min}-${next - 1}`);
    return item;
  }));
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(coll.save())); }
    catch { status("Your browser blocked saving, so this list will be gone when you close the page.", true); }
  }
  function change(id: string, on: boolean) {
    coll.set(id, on); map.paint(id, coll.level(id)); totals(); legend(); save();
    const input = states.get(byId.get(id)!.st)!.list.querySelector<HTMLInputElement>(`input[data-id="${id}"]`);
    if (!input) return;
    const n = coll.days(id);
    input.checked = on;
    input.parentElement!.querySelector(".days")!.textContent = n ? dayCount(n) : "";
  }
  function refresh() {
    for (const r of rows) map.paint(r.id, coll.level(r.id));
    totals(); legend(); sortStates(); states.forEach(fillList);
  }

  let busy = false;
  function open(file: File | undefined) {
    if (!file || busy) return;
    busy = true; status(`Reading ${file.name}...`);
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const done = (r: Reply) => {
      w.terminate(); busy = false; $<HTMLInputElement>("file").value = "";
      if (!r.ok) return status(r.message, true);
      coll.import(r.visits); refresh();
      status(r.visits.length ? `Found ${r.visits.length} ${r.visits.length === 1 ? "county" : "counties"} in ${r.fixes.toLocaleString("en-US")} location points.` : "This file has no location points in the United States.");
      save();
    };
    w.onmessage = (e: MessageEvent<Reply>) => done(e.data);
    w.onerror = () => done({ ok: false, message: "This file could not be read. It may be too large for this device." });
    w.postMessage({ file, countiesUrl: data("counties-calc.json") } satisfies Request);
  }

  totals(); sortStates();
  await map.ready;
  refresh();
  $("file").onchange = () => open($<HTMLInputElement>("file").files?.[0]);
  document.addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
  document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
  document.addEventListener("drop", (e) => { e.preventDefault(); $("drop").classList.remove("over"); open(e.dataTransfer?.files[0]); });
  document.querySelectorAll<HTMLElement>("[data-view]").forEach((b) => { b.onclick = () => map.show(b.dataset.view!); });
  document.querySelectorAll<HTMLElement>("[data-color]").forEach((b) => { b.onclick = () => colorBy(b.dataset.color as Mode); });
  $("clear").onclick = () => {
    if (!confirm("Remove the saved county list and your corrections from this browser?")) return;
    coll.clear(); localStorage.removeItem(KEY); refresh(); status("Saved data removed.");
  };
  document.body.dataset.ready = "1";
}
void main();
