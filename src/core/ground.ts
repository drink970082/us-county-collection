import type { Fix, Span } from "./types";

const AIR_MPH = 130;
const AIR_MIN_MILES = 3;

export function miles(a: Fix, b: Fix): number {
  const k = Math.PI / 180, dLat = (b.lat - a.lat) * k, dLon = (b.lon - a.lon) * k;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * k) * Math.cos(b.lat * k) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Drop fixes inside a labelled flight. `flights` must be sorted by start. */
export function dropLabelledFlights(fixes: Fix[], flights: Span[]): Fix[] {
  return fixes.filter((f) => !flights.some((s) => s.start <= f.t && f.t <= s.end));
}

/** Timestamps are truncated to the minute, so use the slowest speed consistent with them. */
function tooFast(a: Fix, b: Fix): boolean {
  const d = miles(a, b);
  return d > AIR_MIN_MILES && d / ((b.t - a.t) / 3_600_000 + 1 / 60) > AIR_MPH;
}

/**
 * Drop fixes reached AND left faster than any car: unlabelled flights and GPS spikes.
 * Take-off and landing fixes have one slow side, so they stay.
 */
export function dropAirborne(fixes: Fix[]): Fix[] {
  return fixes.filter((f, i) => {
    const p = fixes[i - 1], n = fixes[i + 1];
    return !(p && n && tooFast(p, f) && tooFast(f, n));
  });
}
