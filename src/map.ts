import { Map as GlMap, NavigationControl, Popup, setWorkerUrl, type ExpressionSpecification, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { FeatureCollection, MultiLineString } from "geojson";

setWorkerUrl(workerUrl);

const VIEWS: Record<string, LngLatBoundsLike> = { lower48: [-125, 24, -66.5, 49.8], alaska: [-179, 51, -129, 71.6], hawaii: [-160.6, 18.7, -154.6, 22.5] };
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const fill = (): ExpressionSpecification => ["case", ["boolean", ["feature-state", "on"], false], css("--visited"), css("--unvisited")];

export interface MapHooks { describe(id: string): string; isOn(id: string): boolean; toggle(id: string): void }

export function createMap(counties: FeatureCollection, stateLines: MultiLineString, hooks: MapHooks) {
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
        { id: "fill", type: "fill", source: "counties", paint: { "fill-color": fill(), "fill-antialias": false } },
        { id: "lines", type: "line", source: "counties", paint: { "line-color": css("--county-line"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.3, 8, 1.2] } },
        { id: "states", type: "line", source: "states", paint: { "line-color": css("--state-line"), "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 8, 2] } },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new NavigationControl({ showCompass: false }), "top-right");

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    map.setPaintProperty("bg", "background-color", css("--page"));
    map.setPaintProperty("fill", "fill-color", fill());
    map.setPaintProperty("lines", "line-color", css("--county-line"));
    map.setPaintProperty("states", "line-color", css("--state-line"));
  });

  const tip = new Popup({ closeButton: false, closeOnClick: false, className: "tip" });
  const card = new Popup({ closeButton: true, className: "card" });
  map.on("mousemove", "fill", (e) => {
    const id = e.features?.[0]?.properties.id as string | undefined;
    if (!id || card.isOpen() || !matchMedia("(hover: hover)").matches) return void tip.remove();
    map.getCanvas().style.cursor = "pointer";
    tip.setLngLat(e.lngLat).setText(hooks.describe(id)).addTo(map);
  });
  map.on("mouseleave", "fill", () => { tip.remove(); map.getCanvas().style.cursor = ""; });
  map.on("click", "fill", (e) => {
    const id = e.features?.[0]?.properties.id as string | undefined;
    if (!id) return;
    tip.remove();
    const box = document.createElement("div"), text = document.createElement("p"), btn = document.createElement("button");
    text.textContent = hooks.describe(id);
    btn.textContent = hooks.isOn(id) ? "Mark as not visited" : "Mark as visited";
    btn.onclick = () => { hooks.toggle(id); card.remove(); };
    box.append(text, btn);
    card.setLngLat(e.lngLat).setDOMContent(box).addTo(map);
  });

  return {
    ready: new Promise<void>((r) => map.once("load", () => r())),
    paint(id: string, on: boolean) { map.setFeatureState({ source: "counties", id }, { on }); },
    show(view: string) { map.fitBounds(VIEWS[view]!, { padding: 12 }); },
  };
}
