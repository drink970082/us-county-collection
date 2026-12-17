import type { Fix, Span, Timeline } from "./types";

type Json = Record<string, any>;

export class UnsupportedFormatError extends Error {}

/** Accepts "35.1°, -78.2°" (Android) and "geo:35.1,-78.2" (iOS). */
export function parseLatLng(s: unknown): [number, number] | null {
  if (typeof s !== "string") return null;
  const m = /^(?:geo:)?\s*(-?\d+(?:\.\d+)?)\u00b0?\s*,\s*(-?\d+(?:\.\d+)?)\u00b0?\s*$/.exec(s);
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

/** Parse the JSON root of an on-device Timeline export. Bad entries are skipped, unknown files throw. */
export function parseTimeline(root: unknown): Timeline {
  const r = root as Json | null;
  if (Array.isArray(r)) return fromSegments(r, "ios");
  if (Array.isArray(r?.semanticSegments)) return fromSegments(r.semanticSegments, "android");
  if (Array.isArray(r?.locations)) throw new UnsupportedFormatError("Old Takeout Records.json is not supported yet");
  throw new UnsupportedFormatError("Not a Google Timeline export");
}

function fromSegments(segments: Json[], format: Timeline["format"]): Timeline {
  const fixes: Fix[] = [], flights: Span[] = [];
  for (const s of segments) {
    const start = Date.parse(s?.startTime), end = Date.parse(s?.endTime);
    if (Array.isArray(s?.timelinePath)) {
      for (const p of s.timelinePath) {
        const ll = parseLatLng(p?.point);
        const t = p?.time !== undefined ? Date.parse(p.time)
          : start + Number(p?.durationMinutesOffsetFromStartTime) * 60_000;
        if (ll && Number.isFinite(t)) fixes.push({ t, lat: ll[0], lon: ll[1] });
      }
    }
    const type = s?.activity?.topCandidate?.type;
    if (typeof type === "string" && type.toUpperCase() === "FLYING" && end >= start) flights.push({ start, end });
  }
  fixes.sort((a, b) => a.t - b.t);
  flights.sort((a, b) => a.start - b.start);
  return { format, fixes, flights };
}
