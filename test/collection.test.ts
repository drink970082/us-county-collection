import { expect, it } from "vitest";
import { Collection, NO_COUNT } from "../src/core/collection";

const visit = (id: string, days = 1) => ({ id, firstDay: "2026-01-02", days, fixes: 1 });

it("keeps corrections across a reload and a new import", () => {
  const a = new Collection();
  a.import([visit("08031"), visit("13063")]);
  a.set("13063", false); a.set("36061", true);
  const b = new Collection();
  b.load(JSON.stringify(a.save()));
  b.import([visit("08031"), visit("13063"), visit("17031")]);
  expect(["08031", "13063", "36061", "17031"].map((x) => b.has(x))).toEqual([true, false, true, true]);
  expect(b.firstDay("08031")).toBe("2026-01-02");
});
it("forgets a correction that matches the file again", () => {
  const c = new Collection();
  c.import([visit("08031")]); c.set("08031", false); c.set("08031", true);
  expect(c.save().edits).toEqual([]);
});
it("starts empty when saved data is missing or broken", () => {
  for (const x of [null, "{", "{}", '{"v":1}', "null"]) { const c = new Collection(); c.load(x); expect(c.save().visits).toEqual([]); }
});
it("puts day counts into color levels and keeps them across a reload", () => {
  const a = new Collection(), days = [1, 2, 4, 5, 9, 10, 29, 30, 800];
  a.import(days.map((n) => visit(`c${n}`, n)));
  const b = new Collection();
  b.load(JSON.stringify(a.save()));
  expect(days.map((n) => b.level(`c${n}`))).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5]);
  b.set("c800", false); b.set("36061", true);
  expect(["c800", "36061", "13063"].map((x) => b.level(x))).toEqual([0, NO_COUNT, 0]);
});
it("reads a save from before days were counted", () => {
  const c = new Collection();
  c.load('{"v":1,"visits":[["08031","2026-01-02"]],"edits":[]}');
  expect([c.has("08031"), c.firstDay("08031"), c.days("08031"), c.level("08031")]).toEqual([true, "2026-01-02", undefined, NO_COUNT]);
});
