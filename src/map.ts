import { Map as GlMap, NavigationControl, Popup, setWorkerUrl, type ExpressionSpecification, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { FeatureCollection, MultiLineString } from "geojson";
import { LEVELS, NO_COUNT } from "./core/collection";

setWorkerUrl(workerUrl);

const VIEWS: Record<string, LngLatBoundsLike> = { lower48: [-125, 24, -66.5, 49.8], alaska: [-179, 51, -129, 71.6], hawaii: [-160.6, 18.7, -154.6, 22.5] };
export const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export type Mode = "visited" | "days";
export const levelColor = (mode: Mode, level: number) =>
  css(level === 0 ? "--unvisited" : mode === "visited" ? "--visited" : level === NO_COUNT ? "--no-count" : `--days-${level}`);
const level: ExpressionSpecification = ["number", ["feature-state", "level"], 0];
const fill = (mode: Mode): ExpressionSpecification => mode === "visited"
  ? ["case", [">", level, 0], levelColor(mode, 1), levelColor(mode, 0)]
  : ["match", level, ...[...LEVELS.keys(), LEVELS.length].flatMap((i) => [i + 1, levelColor(mode, i + 1)]), levelColor(mode, 0)] as unknown as ExpressionSpecification;

export function createMap(counties: FeatureCollection, stateLines: MultiLineString, describe: (id: string) => string) {
  let mode: Mode = "visited";
  const map = new GlMap({
    container: "map", bounds: VIEWS.lower48, fitBoundsOptions: { padding: 12 }, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, renderWorldCopies: false, maxZoom: 11,
    style: {
      version: 8,
      sources: {
        counties: { type: "geojson", data: counties, promoteId: "id", tolerance: 0.2 },
        states: { type: "geojson", data: { type: "Feature", properties: {}, geometry: stateLines }, tolerance: 0.2 },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": css("--page") } },
        { id: "fill", type: "fill", source: "counties", paint: { "fill-color": fill(mode), "fill-antialias": false } },
        { id: "lines", type: "line", source: "counties", paint: { "line-color": css("--county-line"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.3, 8, 1.2] } },
        { id: "states", type: "line", source: "states", paint: { "line-color": css("--state-line"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 8, 2] } },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new NavigationControl({ showCompass: false }), "top-right");

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    map.setPaintProperty("bg", "background-color", css("--page"));
    map.setPaintProperty("fill", "fill-color", fill(mode));
    map.setPaintProperty("lines", "line-color", css("--county-line"));
    map.setPaintProperty("states", "line-color", css("--state-line"));
  });

  const tip = new Popup({ closeButton: false, closeOnClick: false, className: "tip" });
  const card = new Popup({ closeButton: true, className: "card" });
  map.on("mousemove", "fill", (e) => {
    const id = e.features?.[0]?.properties.id as string | undefined;
    if (!id || card.isOpen() || !matchMedia("(hover: hover)").matches) return void tip.remove();
    map.getCanvas().style.cursor = "pointer";
    tip.setLngLat(e.lngLat).setText(describe(id)).addTo(map);
  });
  map.on("mouseleave", "fill", () => { tip.remove(); map.getCanvas().style.cursor = ""; });
  map.on("click", "fill", (e) => {
    const id = e.features?.[0]?.properties.id as string | undefined;
    if (!id) return;
    tip.remove();
    card.setLngLat(e.lngLat).setText(describe(id)).addTo(map);
  });

  return {
    ready: new Promise<void>((r) => map.once("load", () => r())),
    paint(id: string, level: number) { map.setFeatureState({ source: "counties", id }, { level }); },
    color(by: Mode) { mode = by; map.setPaintProperty("fill", "fill-color", fill(mode)); },
    show(view: string) { map.fitBounds(VIEWS[view]!, { padding: 12 }); },
  };
}
