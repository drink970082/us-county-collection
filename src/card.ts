import { geoAlbersUsa, geoPath } from "d3-geo";
import type { FeatureCollection, MultiLineString } from "geojson";
import { LEVELS } from "./core/collection";
import { css, levelColor, type Mode, type Roads } from "./map";

export interface Card { count: string; of: string; where: string; mode: Mode; sample: boolean; roads?: Roads; level(id: string): number }

const SIZE = 1080, PAD = 60;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Draw the square share image. One pixel is about 3 miles, so it cannot show an exact location. */
export function drawCard(counties: FeatureCollection, stateLines: MultiLineString, card: Card): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d")!;
  const text = (s: string, x: number, y: number, size: number, color: string, weight = 400, align: CanvasTextAlign = "left") => {
    c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = css(color); c.textAlign = align; c.fillText(s, x, y);
  };
  c.fillStyle = css("--surface"); c.fillRect(0, 0, SIZE, SIZE);

  text("US County Collection", PAD, 96, 36, "--ink", 600);
  if (card.sample) text("Sample data", SIZE - PAD, 96, 28, "--ink-2", 400, "right");

  const path = geoPath(geoAlbersUsa().fitExtent([[PAD, 140], [SIZE - PAD, 750]], counties), c);
  const colors = new Map<number, typeof counties.features>();
  for (const f of counties.features) {
    const level = card.level(String(f.id)), group = colors.get(level);
    if (group) group.push(f); else colors.set(level, [f]);
  }
  for (const [level, features] of colors) {
    c.beginPath(); for (const f of features) path(f);
    c.fillStyle = levelColor(card.mode, level); c.fill();
    c.strokeStyle = css("--county-line"); c.lineWidth = 0.5; c.stroke();
  }
  c.beginPath(); path(stateLines); c.strokeStyle = css("--state-line"); c.lineWidth = 1.2; c.stroke();
  if (card.roads) {
    c.lineCap = c.lineJoin = "round";
    c.beginPath(); path(card.roads.all); c.strokeStyle = css("--road-off"); c.lineWidth = 2; c.stroke();
    c.beginPath(); path(card.roads.on); c.strokeStyle = css("--visited"); c.lineWidth = 5; c.stroke();
  }

  if (card.mode === "days") {
    let x = PAD;
    const label = (s: string, gap: number) => { text(s, x, 806, 24, "--ink-2"); x += c.measureText(s).width + gap; };
    label("Days in county", 28);
    LEVELS.forEach((_, i) => {
      c.fillStyle = levelColor("days", i + 1); c.beginPath(); c.roundRect(x, 785, 24, 24, 5); c.fill(); x += 34;
      label(levelLabel(i), 26);
    });
  }

  text(card.count, PAD, 944, 132, "--ink", 600);
  const x = PAD + c.measureText(card.count).width + 28;
  text(card.of, x, 894, 34, "--ink"); text(card.where, x, 940, 34, "--ink-2");
  text(location.host + location.pathname.replace(/\/$/, ""), PAD, 1020, 24, "--ink-2");
  return canvas;
}

/** "1", "2-4", ... "30+" */
export function levelLabel(i: number): string {
  const min = LEVELS[i]!, next = LEVELS[i + 1];
  return next === undefined ? `${min}+` : next - 1 === min ? `${min}` : `${min}-${next - 1}`;
}

export function download(canvas: HTMLCanvasElement, name: string): Promise<void> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (!blob) return reject(new Error("no image"));
    const a = document.createElement("a"), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    resolve();
  }, "image/png"));
}
