import { expect, it } from "vitest";
import { Collection, NO_COUNT } from "../src/core/collection";

const visit = (id: string, days = 1) => ({ id, firstDay: "2026-01-02", days, fixes: 1 });

it("replaces the list on a new import and survives a reload", () => {
  const a = new Collection();
  a.import([visit("13063")], [], []); a.import([visit("08031")], [{ name: "I-40", ranges: [[1.04, 20.26]] }], [{ year: "2026", counties: 1, miles: 19 }]);
  const b = new Collection();
  b.load(JSON.stringify(a.save()));
  expect([b.has("08031"), b.has("13063"), b.firstDay("08031")]).toEqual([true, false, "2026-01-02"]);
  expect(b.roads).toEqual([{ name: "I-40", ranges: [[1, 20.3]] }]);
  expect(b.years).toEqual([{ year: "2026", counties: 1, miles: 19 }]);
});
it("ignores corrections saved by an earlier version", () => {
  const c = new Collection();
  c.load('{"v":1,"visits":[["08031","2026-01-02",3]],"edits":[["08031",false],["36061",true]]}');
  expect([c.has("08031"), c.has("36061")]).toEqual([true, false]);
});
it("starts empty when saved data is missing or broken", () => {
  for (const x of [null, "{", "{}", '{"v":1}', "null"]) { const c = new Collection(); c.load(x); expect(c.save().visits).toEqual([]); }
});
it("puts day counts into color levels and keeps them across a reload", () => {
  const a = new Collection(), days = [1, 2, 4, 5, 9, 10, 29, 30, 800];
  a.import(days.map((n) => visit(`c${n}`, n)), [], []);
  const b = new Collection();
  b.load(JSON.stringify(a.save()));
  expect(days.map((n) => b.level(`c${n}`))).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5]);
  expect(b.level("13063")).toBe(0);
});
it("reads a save from before days were counted", () => {
  const c = new Collection();
  c.load('{"v":1,"visits":[["08031","2026-01-02"]],"edits":[]}');
  expect([c.has("08031"), c.firstDay("08031"), c.days("08031"), c.level("08031")]).toEqual([true, "2026-01-02", undefined, NO_COUNT]);
  expect([c.roads, c.years]).toEqual([undefined, undefined]);
});
