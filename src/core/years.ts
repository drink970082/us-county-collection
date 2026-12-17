import { localDay, type CountyIndex, type Visit } from "./counties";
import { overlap, total, type InterstateIndex } from "./interstates";
import type { Fix } from "./types";

/** `counties` and `miles` count each county and each Interstate mile once within the year. */
export interface Year { year: string; counties: number; miles: number }

/** County visits overall plus a summary of each year with location points in the US. `fixes` must be sorted by time. */
export function collectYears(fixes: Fix[], counties: CountyIndex, interstates: InterstateIndex): { visits: Visit[]; years: Year[] } {
  const groups = new Map<string, Fix[]>(), visits = new Map<string, Visit>(), years: Year[] = [];
  for (const f of fixes) {
    const year = localDay(f).slice(0, 4), g = groups.get(year);
    if (g) g.push(f); else groups.set(year, [f]);
  }
  for (const [year, group] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const found = counties.collect(group);
    if (!found.length) continue;
    for (const v of found) { // years share no days, so counts add up
      const old = visits.get(v.id);
      if (old) { old.days += v.days; old.fixes += v.fixes; } else visits.set(v.id, { ...v });
    }
    let miles = 0;
    for (const d of interstates.collect(group)) miles += total(d.ranges) - overlap(d.ranges, interstates.routes.find((r) => r.name === d.name)!.shared);
    years.push({ year, counties: found.length, miles: Math.round(miles) });
  }
  return { visits: [...visits.values()], years };
}
