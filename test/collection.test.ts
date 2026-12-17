import { expect, it } from "vitest";
import { Collection } from "../src/core/collection";

const visit = (id: string) => ({ id, first: Date.UTC(2026, 0, 2), fixes: 1 });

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
