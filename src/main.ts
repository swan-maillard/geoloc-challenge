import "@fontsource-variable/figtree/wght.css";
import "leaflet/dist/leaflet.css";
import "./style.css";

import { DEFAULT_MIN_MINUTES, DEFAULT_RADIUS, findPois, visitsAt, type Poi } from "./analysis/staypoints.ts";
import { lastIndexAt, removeSpikes, speedKmh } from "./analysis/track.ts";
import { generate, type Fix } from "./data/generate.ts";
import { clock, DAY_SECONDS, dayAndClock, dayOf, DAYS } from "./data/time.ts";
import { EVIDENCE } from "./quiz/evidence.ts";
import { QUESTIONS } from "./quiz/questions.ts";
import { TraceMap, type PersonView } from "./ui/map.ts";
import { placeName, renderPlace } from "./ui/panel.ts";
import { Quiz } from "./ui/quiz.ts";
import { snapToStops, spread, stopsOfDay, type DayStop } from "./ui/stops.ts";

const data = generate();
const cleaned: Record<string, Fix[]> = {};
for (const p of data.people) cleaned[p.id] = removeSpikes(data.traces[p.id]);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// Below this width the page scrolls and the map is only a part of it. Same value as in the stylesheet.
const stacked = window.matchMedia("(max-width: 1023px)");
const touch = window.matchMedia("(pointer: coarse)");
// A fix older than this means the phone has gone quiet.
const STALE_AFTER = 10 * 60;
const PLAY_SPEED = 30 / 1000; // minutes of the day per millisecond: one day in 48 seconds.
// The person a question is about. The others ask who, so they leave the choice alone.
const ABOUT: Record<string, string> = {
  "camille-home": "camille",
  "hugo-sport": "hugo",
  "camille-friday": "camille",
  "lea-paris": "lea",
};

const state = {
  others: false,
  focus: "camille",
  day: 0,
  minute: 12 * 60,
  radius: DEFAULT_RADIUS,
  minMinutes: DEFAULT_MIN_MINUTES,
  selected: null as number | null,
  playing: false,
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const timeInput = $<HTMLInputElement>("time");
const playButton = $<HTMLButtonElement>("play");
const radiusInput = $<HTMLInputElement>("radius");
const minutesInput = $<HTMLInputElement>("minutes");
const othersInput = $<HTMLInputElement>("others");
const personSelect = $<HTMLSelectElement>("person");
const method = $("method");
const methodToggle = $("method-toggle");

const map = new TraceMap($("map"), reducedMotion, (id) => selectStop(id));

const poiCache = new Map<string, Poi[]>();
function placesOf(personId: string): Poi[] {
  const key = `${personId}:${state.radius}:${state.minMinutes}`;
  let pois = poiCache.get(key);
  if (!pois) poiCache.set(key, (pois = findPois(data.traces[personId], state.radius, state.minMinutes)));
  return pois;
}

const now = () => state.day * DAY_SECONDS + state.minute * 60;
const shown = () => data.people.filter((p) => state.others || p.id === state.focus);

function dayFixes(personId: string): Fix[] {
  const start = state.day * DAY_SECONDS;
  return cleaned[personId].filter((f) => f.t >= start && f.t < start + DAY_SECONDS);
}

// The drawn day only changes with the person, the day or the stop settings, not with every minute played.
const lineCache = new Map<string, Fix[]>();
function dayLine(personId: string): Fix[] {
  const key = `${personId}:${state.day}:${state.radius}:${state.minMinutes}`;
  let line = lineCache.get(key);
  if (!line) lineCache.set(key, (line = snapToStops(dayFixes(personId), placesOf(personId))));
  return line;
}

function status(personId: string): string {
  const t = now();
  const poi = visitsAt(placesOf(personId), t);
  if (poi) {
    const visit = poi.visits.find((v) => v.start <= t && t <= v.end)!;
    const where = poi.place?.kind === "home" ? "home" : placeName(poi);
    // The log starts on Monday at midnight, so there's no telling since when.
    if (visit.start < 15 * 60) return `At ${where}`;
    const since = dayOf(visit.start) === state.day ? clock(visit.start) : dayAndClock(visit.start);
    return `At ${where} since ${since}`;
  }
  const fixes = cleaned[personId];
  const i = lastIndexAt(fixes, t);
  if (i < 0) return "No position yet";
  if (t - fixes[i].t > STALE_AFTER) return `No signal since ${clock(fixes[i].t)}`;
  if (i > 0 && fixes[i].t - fixes[i - 1].t < 120) {
    return `Moving at about ${Math.round(speedKmh(fixes[i - 1], fixes[i]))} km/h`;
  }
  return "Moving";
}

function views(): PersonView[] {
  const t = now();
  return shown().map((p) => {
    const fixes = cleaned[p.id];
    const i = lastIndexAt(fixes, t);
    const poi = visitsAt(placesOf(p.id), t);
    const position = i < 0 ? null : poi ? { ...fixes[i], lat: poi.lat, lon: poi.lon } : fixes[i];
    return {
      id: p.id,
      name: p.name,
      day: dayLine(p.id),
      until: t,
      position,
      atStop: poi !== null,
      stale: !poi && (!position || t - position.t > STALE_AFTER),
      focus: p.id === state.focus,
    };
  });
}

let announceTimer = 0;
function announce(text: string): void {
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => ($("announcer").textContent = text), 600);
}

function renderTime(): void {
  const time = clock(state.minute * 60);
  timeInput.value = String(state.minute);
  timeInput.setAttribute("aria-valuetext", `${DAYS[state.day]} ${time}`);
  $("time-out").textContent = time;
  map.draw(views());
  highlight();
  $("status").textContent = status(state.focus);
  if (!state.playing) {
    const lines = shown().map((p) => `${p.name}: ${status(p.id)}.`);
    announce(`${DAYS[state.day]} ${time}. ${lines.join(" ")}`);
  }
}

function highlight(): void {
  const name = data.people.find((p) => p.id === state.focus)!.name;
  map.highlight(state.selected, visitsAt(placesOf(state.focus), now())?.id ?? null, name);
}

function renderStops(): void {
  const stops = stopsOfDay(placesOf(state.focus), state.day);
  const byPlace = new Map<Poi, DayStop[]>();
  for (const stop of stops) byPlace.set(stop.poi, [...(byPlace.get(stop.poi) ?? []), stop]);
  map.showStops(
    [...byPlace].map(([poi, visits]) => ({
      poi,
      numbers: visits.map((v) => v.number),
      label: `Stop ${visits.map((v) => v.number).join(" and ")}: ${placeName(poi)}, ${visits
        .map((v) => `${clock(v.from)} to ${v.to >= DAY_SECONDS ? "midnight" : clock(v.to)}`)
        .join(" and ")}`,
    })),
  );
  $("stays").replaceChildren(
    ...stops.map((stop) => {
      const block = document.createElement("span");
      block.style.left = `${(stop.from / DAY_SECONDS) * 100}%`;
      block.style.width = `${((stop.to - stop.from) / DAY_SECONDS) * 100}%`;
      return block;
    }),
  );
  $("stop-numbers").replaceChildren(
    ...stops.map((stop) => {
      const badge = document.createElement("span");
      badge.textContent = String(stop.number);
      badge.dataset.centre = String((stop.from + stop.to) / 2 / DAY_SECONDS);
      return badge;
    }),
  );
  placeNumbers();
  renderDetails();
  highlight();
}

function placeNumbers(): void {
  const row = $("stop-numbers");
  const badges = [...row.children] as HTMLElement[];
  const centres = badges.map((b) => Number(b.dataset.centre) * row.clientWidth);
  spread(centres, 26, row.clientWidth).forEach((x, i) => (badges[i].style.left = `${x}px`));
}

function renderDetails(): void {
  const card = $("place");
  const poi = placesOf(state.focus).find((p) => p.id === state.selected);
  card.hidden = !poi;
  if (poi) renderPlace(card, poi, closeStop);
}

function selectStop(id: number): void {
  if (state.selected === id) return closeStop();
  state.selected = id;
  renderDetails();
  highlight();
  $("place-name").focus({ preventScroll: true });
}

function closeStop(): void {
  const id = state.selected;
  state.selected = null;
  renderDetails();
  highlight();
  if (id !== null) map.focusStop(id);
}

function fitDay(): void {
  map.fit(shown().flatMap((p) => dayLine(p.id)));
}

function show(change: Partial<Pick<typeof state, "focus" | "day" | "minute" | "others">>): void {
  Object.assign(state, change);
  state.selected = null;
  map.clearMark();
  syncChoices();
  renderStops();
  fitDay();
  renderTime();
}

function syncChoices(): void {
  personSelect.value = state.focus;
  othersInput.checked = state.others;
  for (const input of document.querySelectorAll<HTMLInputElement>('input[name="day"]')) {
    input.checked = Number(input.value) === state.day;
  }
}

// Playback
let lastFrame = 0;
let frame = 0;
let mapVisible = true;

function tick(time: number): void {
  if (!state.playing || document.hidden || !mapVisible) {
    frame = 0;
    return;
  }
  const elapsed = lastFrame ? time - lastFrame : 0;
  lastFrame = time;
  state.minute = Math.min(1439, state.minute + elapsed * PLAY_SPEED);
  renderTimeRounded();
  if (state.minute >= 1439) {
    setPlaying(false);
    return;
  }
  frame = requestAnimationFrame(tick);
}

let lastDrawnMinute = -1;
function renderTimeRounded(): void {
  const minute = Math.floor(state.minute);
  if (minute === lastDrawnMinute) return;
  lastDrawnMinute = minute;
  const exact = state.minute;
  state.minute = minute;
  renderTime();
  state.minute = exact;
}

function resume(): void {
  if (state.playing && !frame && !document.hidden && mapVisible) {
    lastFrame = 0;
    frame = requestAnimationFrame(tick);
  }
}

function renderPlayButton(): void {
  const icon = state.playing ? "M6 4h3v12H6zM11 4h3v12h-3z" : "M6.5 4v12l9-6z";
  playButton.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${icon}" /></svg>${state.playing ? "Pause" : "Play"}`;
}

function setPlaying(playing: boolean): void {
  state.playing = playing;
  renderPlayButton();
  if (playing) {
    if (state.minute >= 1439) state.minute = 0;
    map.clearMark();
    resume();
  } else {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    state.minute = Math.floor(state.minute);
    renderTime();
  }
}

document.addEventListener("visibilitychange", resume);
new IntersectionObserver((entries) => {
  mapVisible = entries[0].isIntersecting;
  resume();
}).observe($("map"));

// Wiring
for (const person of data.people) personSelect.add(new Option(person.name, person.id));
personSelect.addEventListener("change", () => show({ focus: personSelect.value }));

DAYS.forEach((day, i) => {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "day";
  input.value = String(i);
  input.setAttribute("aria-label", day);
  input.addEventListener("change", () => show({ day: i }));
  const text = document.createElement("span");
  text.textContent = day.slice(0, 3);
  label.append(input, text);
  $("days").append(label);
});

for (let h = 0; h <= 24; h += 3) {
  const mark = document.createElement("span");
  mark.style.left = `${(h / 24) * 100}%`;
  mark.textContent = `${String(h).padStart(2, "0")}:00`;
  $("hours").append(mark);
}

timeInput.addEventListener("input", () => {
  state.minute = Number(timeInput.value);
  renderTime();
});
playButton.addEventListener("click", () => setPlaying(!state.playing));
const step = (direction: 1 | -1) => {
  if (state.playing) setPlaying(false);
  const fives = state.minute / 5;
  const next = direction > 0 ? Math.floor(fives) + 1 : Math.ceil(fives) - 1;
  state.minute = Math.max(0, Math.min(1439, next * 5));
  renderTime();
};
$("back").addEventListener("click", () => step(-1));
$("forward").addEventListener("click", () => step(1));

othersInput.addEventListener("change", () => {
  state.others = othersInput.checked;
  fitDay();
  renderTime();
});

function showMethod(open: boolean): void {
  method.hidden = !open;
  methodToggle.setAttribute("aria-expanded", String(open));
}
methodToggle.addEventListener("click", () => showMethod(Boolean(method.hidden)));
document.addEventListener("pointerdown", (event) => {
  // On a small screen the settings open inside the page and stay until they're closed.
  if (!stacked.matches && !(event.target as Element).closest(".method")) showMethod(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!method.hidden) {
    showMethod(false);
    methodToggle.focus();
  } else if (state.selected !== null) {
    closeStop();
  }
});

function readSettings(): void {
  state.radius = Number(radiusInput.value);
  state.minMinutes = Number(minutesInput.value);
  $("radius-out").textContent = `${state.radius} m`;
  $("minutes-out").textContent = `${state.minMinutes} min`;
}
for (const input of [radiusInput, minutesInput]) {
  input.addEventListener("input", () => {
    readSettings();
    state.selected = null;
    renderStops();
    renderTime();
  });
}

function onLayout(): void {
  map.setInPage(stacked.matches, touch.matches);
  map.resize();
  fitDay();
}
stacked.addEventListener("change", onLayout);
touch.addEventListener("change", onLayout);
new ResizeObserver(() => {
  map.resize();
  placeNumbers();
}).observe($("map"));

// One finger scrolls the page. Someone dragging sideways wants to move the map, so say how.
const touchHint = $("touch-hint");
let touchStart = { x: 0, y: 0 };
let hintTimer = 0;
$("map").addEventListener(
  "touchstart",
  (event) => (touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY }),
  { passive: true },
);
$("map").addEventListener(
  "touchmove",
  (event) => {
    if (!stacked.matches || event.touches.length > 1) return;
    const dx = Math.abs(event.touches[0].clientX - touchStart.x);
    const dy = Math.abs(event.touches[0].clientY - touchStart.y);
    if (dx < 24 || dx < dy * 1.5) return;
    touchHint.hidden = false;
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => (touchHint.hidden = true), 1600);
  },
  { passive: true },
);

new Quiz($("quiz"), QUESTIONS, {
  onQuestion: (id) => {
    setPlaying(false);
    show({ others: false, minute: 12 * 60, day: 0, focus: ABOUT[id] ?? state.focus });
  },
  onAnswer: (id) => {
    const evidence = EVIDENCE[id];
    setPlaying(false);
    show({
      focus: evidence.person,
      others: Boolean(evidence.others),
      day: dayOf(evidence.t),
      minute: (evidence.t % DAY_SECONDS) / 60,
    });
    map.mark(evidence);
  },
});

readSettings();
renderPlayButton();
syncChoices();
onLayout();
renderStops();
renderTime();
