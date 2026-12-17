import { CountyIndex, type Visit } from "./core/counties";
import { dropAirborne, dropLabelledFlights } from "./core/ground";
import { parseTimeline, UnsupportedFormatError } from "./core/parse";

export interface Request { file: File; countiesUrl: string }
export type Reply = { ok: true; visits: Visit[]; fixes: number } | { ok: false; message: string };

async function run({ file, countiesUrl }: Request): Promise<Reply> {
  let root: unknown;
  try { root = JSON.parse(await file.text()); }
  catch { return { ok: false, message: "This file is not valid JSON. Export it from your phone again." }; }
  try {
    const tl = parseTimeline(root);
    const res = await fetch(countiesUrl);
    if (!res.ok) return { ok: false, message: "Could not load the county boundaries. Check your connection and try again." };
    const index = new CountyIndex(await res.json());
    return { ok: true, visits: index.collect(dropAirborne(dropLabelledFlights(tl.fixes, tl.flights))), fixes: tl.fixes.length };
  } catch (e) {
    if (e instanceof UnsupportedFormatError) return { ok: false, message: `${e.message}. Use the Timeline export from your phone.` };
    return { ok: false, message: "Something went wrong while reading this file." };
  }
}

self.onmessage = async (e: MessageEvent<Request>) => self.postMessage(await run(e.data));
