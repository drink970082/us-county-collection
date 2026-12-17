import { CountyIndex, type Visit } from "./core/counties";
import { dropAirborne, dropLabelledFlights } from "./core/ground";
import { InterstateIndex, type Driven } from "./core/interstates";
import { collectYears, type Year } from "./core/years";
import { parseTimeline, UnsupportedFormatError } from "./core/parse";

export interface Request { file: File; countiesUrl: string; interstatesUrl: string }
export type Reply = { ok: true; visits: Visit[]; roads: Driven[]; years: Year[]; fixes: number } | { ok: false; message: string };

async function run({ file, countiesUrl, interstatesUrl }: Request): Promise<Reply> {
  let root: unknown;
  try { root = JSON.parse(await file.text()); }
  catch { return { ok: false, message: "This file is not valid JSON. Export it from your phone again." }; }
  try {
    const tl = parseTimeline(root);
    const [c, i] = await Promise.all([fetch(countiesUrl), fetch(interstatesUrl)]);
    if (!c.ok || !i.ok) return { ok: false, message: "Could not load the county and Interstate maps. Check your connection and try again." };
    const counties = new CountyIndex(await c.json()), interstates = new InterstateIndex(await i.json());
    const ground = dropAirborne(dropLabelledFlights(tl.fixes, tl.flights));
    return { ok: true, ...collectYears(ground, counties, interstates), roads: interstates.collect(ground), fixes: tl.fixes.length };
  } catch (e) {
    if (e instanceof UnsupportedFormatError) return { ok: false, message: `${e.message}. Use the Timeline export from your phone.` };
    return { ok: false, message: "Something went wrong while reading this file." };
  }
}

self.onmessage = async (e: MessageEvent<Request>) => self.postMessage(await run(e.data));
