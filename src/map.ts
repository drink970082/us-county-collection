import { Map as GlMap, NavigationControl, Popup, setWorkerUrl, type MapLayerMouseEvent, type ExpressionSpecification, type GeoJSONSource, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { FeatureCollection, MultiLineString } from "geojson";
import { LEVELS, NO_COUNT } from "./core/collection";

setWorkerUrl(workerUrl);

const VIEWS: Record<string, LngLatBoundsLike> = { lower48: [-125, 24, -66.5, 49.8], alaska: [-179, 51, -129, 71.6], hawaii: [-160.6, 18.7, -154.6, 22.5] };
export const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export type Mode = "visited" | "days" | "interstates";
export interface Roads { all: FeatureCollection; on: FeatureCollection }
export const levelColor = (mode: Mode, level: number) =>
  css(level === 0 || mode === "interstates" ? "--unvisited" : mode === "visited" ? "--visited" : level === NO_COUNT ? "--no-count" : `--days-${level}`);
const level: ExpressionSpecification = ["number", ["feature-state", "level"], 0];
const fill = (mode: Mode): ExpressionSpecification => mode !== "days"
  ? ["case", [">", level, 0], levelColor(mode, 1), levelColor(mode, 0)]
  : ["match", level, ...[...LEVELS.keys(), LEVELS.length].flatMap((i) => [i + 1, levelColor(mode, i + 1)]), levelColor(mode, 0)] as unknown as ExpressionSpecification;

export function createMap(counties: FeatureCollection, stateLines: MultiLineString, describe: (id: string) => string, describeRoad: (name: string) => string) {
  const none: FeatureCollection = { type: "FeatureCollection", features: [] };
  let mode: Mode = "visited";
  const map = new GlMap({
    container: "map", bounds: VIEWS.lower48, fitBoundsOptions: { padding: 12 }, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, renderWorldCopies: false, maxZoom: 11,
    style: {
      version: 8,
      sources: {
        counties: { type: "geojson", data: counties, promoteId: "id", tolerance: 0.2 },
        states: { type: "geojson", data: { type: "Feature", properties: {}, geometry: stateLines }, tolerance: 0.2 },
        all: { type: "geojson", data: none }, on: { type: "geojson", data: none },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": css("--page") } },
        { id: "fill", type: "fill", source: "counties", paint: { "fill-color": fill(mode), "fill-antialias": false } },
        { id: "lines", type: "line", source: "counties", paint: { "line-color": css("--county-line"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.3, 8, 1.2] } },
        { id: "states", type: "line", source: "states", paint: { "line-color": css("--state-line"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 8, 2] } },
        { id: "all", type: "line", source: "all", layout: { visibility: "none" }, paint: { "line-color": css("--road-off"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1.2, 8, 3] } },
        { id: "on", type: "line", source: "on", layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": css("--visited"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 3, 8, 6] } },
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
    map.setPaintProperty("all", "line-color", css("--road-off"));
    map.setPaintProperty("on", "line-color", css("--visited"));
  });

  /** The Interstate under the pointer, if they are shown, else the county. */
  const textAt = (e: MapLayerMouseEvent) => {
    const { x, y } = e.point, id = e.features?.[0]?.properties.id as string | undefined;
    const road = mode === "interstates" ? map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]], { layers: ["on", "all"] })[0] : undefined;
    return road ? describeRoad(road.properties.name as string) : id && describe(id);
  };
  const tip = new Popup({ closeButton: false, closeOnClick: false, className: "tip" });
  const card = new Popup({ closeButton: true, className: "card" });
  map.on("mousemove", "fill", (e) => {
    const text = textAt(e);
    if (!text || card.isOpen() || !matchMedia("(hover: hover)").matches) return void tip.remove();
    map.getCanvas().style.cursor = "pointer";
    tip.setLngLat(e.lngLat).setText(text).addTo(map);
  });
  map.on("mouseleave", "fill", () => { tip.remove(); map.getCanvas().style.cursor = ""; });
  map.on("click", "fill", (e) => {
    const text = textAt(e);
    if (!text) return;
    tip.remove();
    card.setLngLat(e.lngLat).setText(text).addTo(map);
  });

  return {
    ready: new Promise<void>((r) => map.once("load", () => r())),
    paint(id: string, level: number) { map.setFeatureState({ source: "counties", id }, { level }); },
    color(by: Mode) {
      mode = by; map.setPaintProperty("fill", "fill-color", fill(mode));
      for (const id of ["all", "on"]) map.setLayoutProperty(id, "visibility", by === "interstates" ? "visible" : "none");
    },
    roads(r: Roads) { map.getSource<GeoJSONSource>("all")!.setData(r.all); map.getSource<GeoJSONSource>("on")!.setData(r.on); },
    show(view: string) { map.fitBounds(VIEWS[view]!, { padding: 12 }); },
  };
}
