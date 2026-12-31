import L from "leaflet";
import type { Poi } from "../analysis/staypoints.ts";
import type { Fix } from "../data/generate.ts";
import type { LatLon } from "../data/geo.ts";
import type { Evidence } from "../quiz/evidence.ts";
import { capitalise } from "./panel.ts";

export interface PersonView {
  id: string;
  name: string;
  // The whole day, and how much of it has happened at the time shown.
  day: Fix[];
  until: number;
  position: Fix | null;
  atStop: boolean;
  stale: boolean;
  focus: boolean;
}

export interface MapStop {
  poi: Poi;
  numbers: number[];
  label: string;
}

const GREEN = "#0b7a4b";
const INK = "#17201b";
const GREY = "#66706b";
const WHITE = "#ffffff";
// Longer than this without a fix is a gap in the log, drawn as a dashed line.
const BREAK_AFTER = 10 * 60;
const MARKER_GAP = 32;
// Markers with two numbers are wider than tall, so they need more room sideways.
const SIDEWAYS = 0.75;

const point = (f: LatLon): L.LatLngTuple => [f.lat, f.lon];

function split(fixes: Fix[]): { lines: L.LatLngTuple[][]; gaps: L.LatLngTuple[][] } {
  const lines: L.LatLngTuple[][] = [];
  const gaps: L.LatLngTuple[][] = [];
  let current: L.LatLngTuple[] = [];
  fixes.forEach((f, i) => {
    const prev = fixes[i - 1];
    if (prev && prev.lat === f.lat && prev.lon === f.lon) return;
    if (prev && f.t - prev.t > BREAK_AFTER) {
      gaps.push([point(prev), point(f)]);
      lines.push(current);
      current = [];
    }
    current.push(point(f));
  });
  lines.push(current);
  return { lines: lines.filter((line) => line.length > 1), gaps };
}

export class TraceMap {
  private readonly map: L.Map;
  private readonly traces = L.layerGroup();
  private readonly dots = L.layerGroup();
  private readonly stops = L.layerGroup();
  private readonly marks = L.layerGroup();
  private readonly onStop: (id: number) => void;
  private people: PersonView[] = [];
  private markers: { id: number; marker: L.Marker }[] = [];

  constructor(element: HTMLElement, reducedMotion: boolean, onStop: (id: number) => void) {
    this.onStop = onStop;
    this.map = L.map(element, {
      preferCanvas: true,
      zoomControl: false,
      zoomAnimation: !reducedMotion,
      fadeAnimation: !reducedMotion,
      markerZoomAnimation: !reducedMotion,
    }).setView([45.765, 4.86], 13);
    L.control.zoom({ position: "bottomright" }).addTo(this.map);
    this.map.attributionControl.setPrefix(false);
    // Softened in the stylesheet so the route stands out.
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      detectRetina: true,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.map);
    for (const layer of [this.traces, this.dots, this.stops, this.marks]) layer.addTo(this.map);
    this.map.on("zoomend", () => {
      this.separate();
      this.dots.clearLayers();
      this.drawPositions([...this.people].sort((a, b) => Number(a.focus) - Number(b.focus)));
    });
  }

  // When the map is one part of a scrolling page, one finger and the wheel belong to the page.
  setInPage(inPage: boolean, touch: boolean): void {
    this.map.scrollWheelZoom[inPage ? "disable" : "enable"]();
    this.map.dragging[inPage && touch ? "disable" : "enable"]();
  }

  draw(people: PersonView[]): void {
    this.people = people;
    this.traces.clearLayers();
    this.dots.clearLayers();
    // The person followed goes last, on top of the others.
    const ordered = [...people].sort((a, b) => Number(a.focus) - Number(b.focus));
    for (const person of ordered) {
      const line = (points: L.LatLngTuple[][], options: L.PolylineOptions) =>
        L.polyline(points, { interactive: false, lineJoin: "round", ...options }).addTo(this.traces);
      if (person.focus) {
        const day = split(person.day);
        const past = split(person.day.filter((f) => f.t <= person.until));
        line(day.lines, { color: WHITE, weight: 8, opacity: 0.9 });
        line(day.lines, { color: "#8fc4ab", weight: 4 });
        line(day.gaps, { color: GREY, weight: 2, dashArray: "2 7" });
        line(past.lines, { color: GREEN, weight: 4 });
      } else {
        line(split(person.day.filter((f) => f.t <= person.until)).lines, { color: GREY, weight: 2, opacity: 0.8 });
      }
    }
    this.drawPositions(ordered);
  }

  private drawPositions(people: PersonView[]): void {
    const labels: { at: L.Point; names: string[]; dot: L.CircleMarker; person: PersonView }[] = [];
    for (const person of people) {
      // At a stop, the numbered marker carries the name.
      if (!person.position || (person.focus && person.atStop)) continue;
      const dot = L.circleMarker(point(person.position), {
        radius: person.focus ? 9 : 6,
        color: WHITE,
        weight: person.focus ? 3 : 2,
        fillColor: person.focus && !person.stale ? INK : GREY,
        fillOpacity: 1,
        interactive: false,
      }).addTo(this.dots);
      const at = this.map.latLngToLayerPoint(dot.getLatLng());
      const name = person.stale ? `${person.name}, no signal` : person.name;
      // People at the same spot share one label.
      const same = labels.find((label) => !label.person.focus && !person.focus && label.at.distanceTo(at) < 24);
      if (same) same.names.push(name);
      else labels.push({ at, names: [name], dot, person });
    }
    const stops = this.markers.map(({ marker }) => this.map.latLngToLayerPoint(marker.getLatLng()));
    for (const { at, names, dot, person } of labels) {
      // To the left, unless a stop is in the way there.
      const blocked = stops.some((s) => at.x - s.x > 12 && at.x - s.x < 90 && Math.abs(at.y - s.y) < 28);
      const right = person.focus || blocked;
      const gap = !person.focus && person.atStop ? 16 : 10;
      dot.bindTooltip(names.join(" and "), {
        permanent: true,
        opacity: 1,
        direction: right ? "right" : "left",
        offset: [right ? gap : -gap, 0],
        className: person.focus ? "name focus" : "name",
      });
    }
  }

  showStops(stops: MapStop[]): void {
    this.stops.clearLayers();
    this.markers = stops.map(({ poi, numbers, label }) => {
      const marker = L.marker(point(poi), {
        icon: L.divIcon({ className: "stop", html: `<span>${numbers.join(", ")}</span>`, iconSize: [44, 44] }),
        keyboard: true,
        riseOnHover: true,
      });
      marker.addTo(this.stops);
      marker.on("click", () => this.onStop(poi.id));
      const element = marker.getElement()!;
      element.setAttribute("aria-label", label);
      element.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        this.onStop(poi.id);
      });
      return { id: poi.id, marker };
    });
    this.separate();
  }

  highlight(selected: number | null, current: number | null, name: string): void {
    for (const { id, marker } of this.markers) {
      const element = marker.getElement();
      element?.classList.toggle("selected", id === selected);
      element?.classList.toggle("current", id === current);
      element?.querySelector("span")?.setAttribute("data-name", name);
      element?.setAttribute("aria-expanded", String(id === selected));
      marker.setZIndexOffset(id === selected ? 1000 : 0);
    }
  }

  focusStop(id: number): void {
    this.markers.find((m) => m.id === id)?.marker.getElement()?.focus({ preventScroll: true });
  }

  // Zoomed out, stops can land on the same pixels. Push them apart so every number stays readable.
  private separate(): void {
    const places = this.markers.map(({ marker }) => this.map.latLngToLayerPoint(marker.getLatLng()));
    const moved = places.map((p) => p.clone());
    for (let round = 0; round < 30; round++) {
      let touching = false;
      for (let i = 0; i < moved.length; i++) {
        for (let j = i + 1; j < moved.length; j++) {
          const dx = (moved[j].x - moved[i].x) * SIDEWAYS;
          const dy = moved[j].y - moved[i].y;
          const d = Math.hypot(dx, dy);
          if (d >= MARKER_GAP) continue;
          touching = true;
          const push = (MARKER_GAP - d) / 2 + 0.5;
          const [ux, uy] = d > 10 ? [dx / d, dy / d] : [0, dy < 0 ? -1 : 1];
          moved[i] = L.point(moved[i].x - (ux * push) / SIDEWAYS, moved[i].y - uy * push);
          moved[j] = L.point(moved[j].x + (ux * push) / SIDEWAYS, moved[j].y + uy * push);
        }
      }
      if (!touching) break;
    }
    this.markers.forEach(({ marker }, i) => {
      const badge = marker.getElement()?.querySelector("span");
      const shift = moved[i].subtract(places[i]);
      if (badge) badge.style.translate = `${Math.round(shift.x)}px ${Math.round(shift.y)}px`;
    });
  }

  fit(points: LatLon[]): void {
    if (points.length === 0) return;
    this.map.fitBounds(L.latLngBounds(points.map(point)), {
      paddingTopLeft: [40, 36],
      paddingBottomRight: [72, 36],
      maxZoom: 15,
      animate: false,
    });
  }

  mark(evidence: Evidence): void {
    this.marks.clearLayers();
    this.map.setView(point(evidence.spot), evidence.zoom, { animate: false });
    const note = document.createElement("span");
    note.textContent = capitalise(evidence.note);
    L.marker(point(evidence.spot), {
      icon: L.divIcon({ className: "evidence", html: note, iconSize: [0, 0] }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 2000,
    }).addTo(this.marks);
  }

  clearMark(): void {
    this.marks.clearLayers();
  }

  resize(): void {
    this.map.invalidateSize({ animate: false });
  }
}
