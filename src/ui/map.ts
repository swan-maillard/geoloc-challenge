import L from "leaflet";
import type { Poi } from "../analysis/staypoints.ts";
import type { Fix } from "../data/generate.ts";
import type { LatLon } from "../data/geo.ts";
import type { Evidence } from "../quiz/evidence.ts";
import { placeName } from "./panel.ts";
import { loopSvg } from "./pencil.ts";

export interface PersonView {
  id: string;
  name: string;
  trace: Fix[];
  position: Fix | null;
  stale: boolean;
  focus: boolean;
}

const RED = "#FF4B38";
const WHITE = "#FFFFFF";
const BLACK = "#191816";
// Longer than this without a fix and the trace is cut, so a gap reads as a gap and not as a straight line.
const BREAK_AFTER = 10 * 60;

function segments(trace: Fix[]): L.LatLngTuple[][] {
  const parts: L.LatLngTuple[][] = [];
  let current: L.LatLngTuple[] = [];
  trace.forEach((f, i) => {
    if (i > 0 && f.t - trace[i - 1].t > BREAK_AFTER) {
      parts.push(current);
      current = [];
    }
    current.push([f.lat, f.lon]);
  });
  parts.push(current);
  return parts.filter((part) => part.length > 1);
}

export class TraceMap {
  private readonly map: L.Map;
  private readonly traces = L.layerGroup();
  private readonly dots = L.layerGroup();
  private readonly pois = L.layerGroup();
  private readonly marks = L.layerGroup();
  private readonly photo: L.TileLayer;
  private readonly streets: L.TileLayer;
  private readonly element: HTMLElement;
  private readonly onPoi: (id: number) => void;
  private readonly animate: boolean;

  constructor(element: HTMLElement, reducedMotion: boolean, onPoi: (id: number) => void) {
    this.element = element;
    this.onPoi = onPoi;
    this.animate = !reducedMotion;
    this.map = L.map(element, {
      preferCanvas: true,
      zoomControl: false,
      zoomSnap: 0.5,
      zoomAnimation: !reducedMotion,
      fadeAnimation: !reducedMotion,
      markerZoomAnimation: !reducedMotion,
    }).setView([45.765, 4.86], 13);
    L.control.zoom({ position: "topright" }).addTo(this.map);
    this.map.attributionControl.setPrefix(false);
    // Aerial photos from the French mapping agency, turned black and white in the stylesheet.
    this.photo = L.tileLayer(
      "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
      { maxZoom: 19, attribution: 'Photo &copy; <a href="https://geoservices.ign.fr/">IGN</a>' },
    );
    this.streets = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    });
    this.photo.addTo(this.map);
    this.traces.addTo(this.map);
    this.pois.addTo(this.map);
    this.dots.addTo(this.map);
    this.marks.addTo(this.map);
  }

  showStreets(on: boolean): void {
    this.element.classList.toggle("streets", on);
    this.map.removeLayer(on ? this.photo : this.streets);
    (on ? this.streets : this.photo).addTo(this.map);
  }

  draw(people: PersonView[]): void {
    this.traces.clearLayers();
    this.dots.clearLayers();
    // The person followed goes last, so the red trace sits on top of the white ones.
    const ordered = [...people].sort((a, b) => Number(a.focus) - Number(b.focus));
    for (const person of ordered) {
      if (person.trace.length > 1) {
        const parts = segments(person.trace);
        if (person.focus) {
          L.polyline(parts, { color: BLACK, weight: 8, opacity: 0.45, interactive: false }).addTo(this.traces);
          L.polyline(parts, { color: RED, weight: 4, opacity: 1, interactive: false }).addTo(this.traces);
        } else {
          L.polyline(parts, { color: WHITE, weight: 1.5, opacity: 0.7, interactive: false }).addTo(this.traces);
        }
      }
      if (person.position) {
        const p = person.position;
        L.circleMarker([p.lat, p.lon], {
          radius: person.focus ? 8 : 5,
          color: person.focus ? WHITE : BLACK,
          weight: person.focus ? 3 : 1.5,
          fillColor: person.focus ? RED : WHITE,
          fillOpacity: person.stale ? 0.4 : 1,
          interactive: false,
        })
          .bindTooltip(person.stale ? `${person.name}, no signal` : person.name, {
            permanent: true,
            direction: person.focus ? "right" : "left",
            offset: person.focus ? [12, 0] : [-9, 0],
            className: `name-tag${person.focus ? " focus" : ""}`,
          })
          .addTo(this.dots);
      }
    }
  }

  showPois(pois: Poi[], selected: number | null): void {
    this.pois.clearLayers();
    for (const poi of pois) {
      const label = placeName(poi);
      const marker = L.marker([poi.lat, poi.lon], {
        icon: L.divIcon({
          className: `poi${poi.id === selected ? " selected" : ""}`,
          html: loopSvg(58, 50, poi.id + 1, "loop"),
          iconSize: [58, 50],
        }),
        title: label,
        keyboard: true,
        riseOnHover: true,
        zIndexOffset: poi.id === selected ? 1000 : 0,
      });
      marker.on("click", () => this.onPoi(poi.id));
      marker.addTo(this.pois);
    }
  }

  // The part of the photo the question card leaves free, on wide screens.
  private get padding(): { left: number; right: number } {
    const wide = window.matchMedia("(min-width: 1000px)").matches;
    return wide ? { left: 500, right: 70 } : { left: 30, right: 30 };
  }

  fit(points: LatLon[]): void {
    if (points.length === 0) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lon] as L.LatLngTuple));
    const { left, right } = this.padding;
    this.map.fitBounds(bounds, {
      paddingTopLeft: [left, 50],
      paddingBottomRight: [right, 60],
      maxZoom: 15,
      animate: false,
    });
  }

  panTo(p: LatLon): void {
    this.map.panTo([p.lat, p.lon], { animate: false });
  }

  mark(evidence: Evidence): void {
    this.marks.clearLayers();
    const { left, right } = this.padding;
    const zoom = evidence.zoom;
    const target = this.map.project([evidence.spot.lat, evidence.spot.lon], zoom).subtract([(left - right) / 2, 0]);
    this.map.setView(this.map.unproject(target, zoom), zoom, { animate: false });
    const note = document.createElement("span");
    note.textContent = evidence.note;
    L.marker([evidence.spot.lat, evidence.spot.lon], {
      icon: L.divIcon({
        className: `evidence${this.animate ? " draws" : ""}`,
        html: loopSvg(190, 160, 4, "loop") + note.outerHTML,
        iconSize: [190, 160],
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 2000,
    }).addTo(this.marks);
  }

  clearMark(): void {
    this.marks.clearLayers();
  }

  resize(): void {
    this.map.invalidateSize();
  }
}
