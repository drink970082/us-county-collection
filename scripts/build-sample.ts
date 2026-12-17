// Writes public/data/sample-timeline.json: a made-up person in Chicago, in the Android export format.
// Trips follow an Interstate where one connects two places, else a straight line. No real location history is used.
import { readFileSync, writeFileSync } from "node:fs";

import { cut, decode } from "../src/core/interstates";

type Place = [lat: number, lon: number];
const P = {
  chicago: [41.88, -87.63], evanston: [42.05, -87.69], naperville: [41.77, -88.15], joliet: [41.53, -88.08],
  milwaukee: [43.04, -87.91], madison: [43.07, -89.4], dells: [43.63, -89.77], gary: [41.59, -87.35],
  southBend: [41.68, -86.25], indianapolis: [39.77, -86.16], louisville: [38.25, -85.76], nashville: [36.16, -86.78],
  bloomington: [40.48, -88.99], springfieldIL: [39.8, -89.65], stLouis: [38.63, -90.2], rolla: [37.95, -91.77],
  springfieldMO: [37.21, -93.29], tulsa: [36.15, -95.99], oklahomaCity: [35.47, -97.52], amarillo: [35.2, -101.83],
  tucumcari: [35.17, -103.72], albuquerque: [35.08, -106.65], gallup: [35.53, -108.74], flagstaff: [35.2, -111.65],
  kingman: [35.19, -114.05], barstow: [34.9, -117.02], sanBernardino: [34.07, -117.3], losAngeles: [34.05, -118.24], ohare: [41.98, -87.9],
  lax: [33.94, -118.4], denver: [39.74, -104.99], denverAirport: [39.85, -104.67], boulder: [40.01, -105.27], vail: [39.64, -106.37],
} satisfies Record<string, Place>;
type Name = keyof typeof P;

const MINUTE = 60_000, STEP = 3; // minutes between points
const segments: object[] = [];
const stamp = (t: number) => `${new Date(t - 6 * 60 * MINUTE).toISOString().slice(0, 19)}.000-06:00`;
const point = ([lat, lon]: Place) => `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;
const at = (month: number, day: number, hour: number) => Date.UTC(2025, month - 1, day, hour + 6);
const miles = (a: Place, b: Place) => Math.hypot((b[0] - a[0]) * 69, (b[1] - a[1]) * 69 * Math.cos((a[0] * Math.PI) / 180));

const routes = decode(JSON.parse(readFileSync(new URL("../public/data/interstates.json", import.meta.url), "utf8")));
/** The way between two places: the shortest Interstate that passes within 12 miles of both, or a straight line. */
function way(a: Place, b: Place): Place[] {
  let best: Place[] | undefined, bestLength = miles(a, b) * 1.35 + 5;
  for (const r of routes) for (const { pts, m } of r.pieces) {
    const nearest = (p: Place) => pts.reduce((j, q, i) => (miles(p, [q[1], q[0]]) < miles(p, [pts[j]![1], pts[j]![0]]) ? i : j), 0);
    const i = nearest(a), j = nearest(b), far = (p: Place, k: number) => miles(p, [pts[k]![1], pts[k]![0]]);
    if (i === j || far(a, i) > 12 || far(b, j) > 12 || Math.abs(m[i]! - m[j]!) > bestLength) continue;
    const line = cut(r, [[Math.min(m[i]!, m[j]!), Math.max(m[i]!, m[j]!)]])[0]!.map(([lon, lat]): Place => [lat, lon]);
    best = i < j ? line : line.reverse(); bestLength = Math.abs(m[i]! - m[j]!);
  }
  return best ? [a, ...best, b] : [a, b];
}

/** Travel through the named places and return the arrival time. */
function go(t: number, names: Name[], type = "IN_PASSENGER_VEHICLE", mph = 60): number {
  const start = t, path: object[] = [{ point: point(P[names[0]!]), time: stamp(t) }];
  for (let i = 1; i < names.length; i++) {
    const a: Place = P[names[i - 1]!], b: Place = P[names[i]!], line = type === "FLYING" ? [a, b] : way(a, b);
    const at = [0]; for (let k = 1; k < line.length; k++) at.push(at[k - 1]! + miles(line[k - 1]!, line[k]!));
    const n = Math.max(1, Math.ceil(((at.at(-1)! / mph) * 60) / STEP));
    for (let k = 1, j = 1; k <= n; k++) {
      const want = (at.at(-1)! * k) / n;
      while (j < line.length - 1 && at[j]! < want) j++;
      const p = line[j - 1]!, q = line[j]!, f = Math.min(1, (want - at[j - 1]!) / (at[j]! - at[j - 1]! || 1));
      t += STEP * MINUTE;
      path.push({ point: point([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]), time: stamp(t) });
    }
  }
  segments.push({ startTime: stamp(start), endTime: stamp(t), timelinePath: path });
  segments.push({ startTime: stamp(start), endTime: stamp(t), activity: { topCandidate: { type } } });
  return t;
}
const roundTrip = (month: number, day: number, names: Name[], nights = 0) => {
  go(at(month, day, 9), names);
  go(at(month, day + nights, nights ? 10 : 17), [...names].reverse());
};

for (let month = 1; month <= 12; month++) {
  for (const day of [3, 10, 24]) roundTrip(month, day, ["chicago", "evanston"]);
  roundTrip(month, 17, ["chicago", "naperville"]);
}
for (const month of [2, 4, 5, 8, 10, 12]) roundTrip(month, 14, ["chicago", "milwaukee"]);
for (const month of [3, 7, 11]) roundTrip(month, 20, ["chicago", "joliet"]);
for (const month of [4, 9]) roundTrip(month, 26, ["chicago", "gary", "southBend"], 1);
roundTrip(5, 23, ["chicago", "milwaukee", "madison", "dells"], 2);
roundTrip(10, 3, ["chicago", "gary", "indianapolis", "louisville", "nashville"], 3);

// Route 66 to Los Angeles, then a flight home.
go(at(6, 7, 8), ["chicago", "joliet", "bloomington", "springfieldIL", "stLouis"]);
go(at(6, 8, 8), ["stLouis", "rolla", "springfieldMO", "tulsa"]);
go(at(6, 9, 8), ["tulsa", "oklahomaCity", "amarillo"]);
go(at(6, 10, 8), ["amarillo", "tucumcari", "albuquerque"]);
go(at(6, 11, 8), ["albuquerque", "gallup", "flagstaff"]);
go(at(6, 12, 8), ["flagstaff", "kingman", "barstow", "sanBernardino", "losAngeles"]);
go(at(6, 15, 8), ["losAngeles", "lax"]);
go(at(6, 15, 11), ["lax", "ohare"], "FLYING", 480);
go(at(6, 15, 17), ["ohare", "chicago"]);

// A flight to Colorado and back.
go(at(1, 16, 7), ["chicago", "ohare"]);
go(at(1, 16, 10), ["ohare", "denverAirport"], "FLYING", 450);
go(at(1, 16, 14), ["denverAirport", "denver", "boulder"]);
go(at(1, 18, 9), ["boulder", "denver", "vail"]);
go(at(1, 19, 8), ["vail", "denver", "denverAirport"]);
go(at(1, 19, 15), ["denverAirport", "ohare"], "FLYING", 450);
go(at(1, 19, 19), ["ohare", "chicago"]);

segments.sort((a, b) => ((a as { startTime: string }).startTime < (b as { startTime: string }).startTime ? -1 : 1));
writeFileSync(new URL("../public/data/sample-timeline.json", import.meta.url), JSON.stringify({ semanticSegments: segments }));
