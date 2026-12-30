import "@fontsource/courier-prime/latin-400.css";
import "@fontsource/courier-prime/latin-700.css";
import "@fontsource/reenie-beanie/latin-400.css";
import "leaflet/dist/leaflet.css";
import "./style.css";

import {
  DEFAULT_MIN_MINUTES,
  DEFAULT_RADIUS,
  findPois,
  visitsAt,
  type Poi,
} from "./analysis/staypoints.ts";
import { lastIndexAt, removeSpikes, speedKmh } from "./analysis/track.ts";
import { generate, type Fix } from "./data/generate.ts";
import { clock, DAY_SECONDS, dayAndClock, dayOf, DAYS } from "./data/time.ts";
import { EVIDENCE } from "./quiz/evidence.ts";
import { QUESTIONS } from "./quiz/questions.ts";
import { drawWeek } from "./ui/contact.ts";
import { TraceMap, type PersonView } from "./ui/map.ts";
import { capitalise, placeName, renderPoiDetails } from "./ui/panel.ts";
import { loopSvg } from "./ui/pencil.ts";
import { Quiz } from "./ui/quiz.ts";

const data = generate();
const cleaned: Record<string, Fix[]> = {};
for (const p of data.people) cleaned[p.id] = removeSpikes(data.traces[p.id]);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// A fix older than this means the phone has gone quiet.
const STALE_AFTER = 10 * 60;
const PLAY_SPEED = 30 / 1000; // minutes of the day per millisecond: one day in 48 seconds.

const state = {
  others: false,
  focus: "camille",
  day: 0,
  minute: 14 * 60 + 30,
  radius: DEFAULT_RADIUS,
  minMinutes: DEFAULT_MIN_MINUTES,
  selectedPoi: null as number | null,
  playing: false,
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const timeInput = $<HTMLInputElement>("time");
const playButton = $<HTMLButtonElement>("play");
const radiusInput = $<HTMLInputElement>("radius");
const minutesInput = $<HTMLInputElement>("minutes");
const othersInput = $<HTMLInputElement>("others");

const map = new TraceMap($("map"), reducedMotion, (id) => selectPoi(id));

const poiCache = new Map<string, Poi[]>();
function placesOf(personId: string): Poi[] {
  const key = `${personId}:${state.radius}:${state.minMinutes}`;
  let pois = poiCache.get(key);
  if (!pois) poiCache.set(key, (pois = findPois(data.traces[personId], state.radius, state.minMinutes)));
  return pois;
}

const nameOf = (id: string) => data.people.find((p) => p.id === id)!.name;
const now = () => state.day * DAY_SECONDS + state.minute * 60;
const shown = () => data.people.filter((p) => state.others || p.id === state.focus);

function dayFixes(fixes: Fix[]): Fix[] {
  const start = state.day * DAY_SECONDS;
  return fixes.filter((f) => f.t >= start && f.t < start + DAY_SECONDS);
}

function status(personId: string): string {
  const t = now();
  const name = nameOf(personId);
  const visit = visitsAt(placesOf(personId), t);
  if (visit) {
    const current = visit.visits.find((v) => v.start <= t && t <= v.end)!;
    const since = dayOf(current.start) === state.day ? clock(current.start) : dayAndClock(current.start);
    return `${name} is at ${placeName(visit)}, since ${since}.`;
  }
  const fixes = cleaned[personId];
  const i = lastIndexAt(fixes, t);
  if (i < 0) return `${name} has no fix yet.`;
  if (t - fixes[i].t > STALE_AFTER) return `${name} has had no signal since ${clock(fixes[i].t)}.`;
  if (i > 0 && fixes[i].t - fixes[i - 1].t < 120) {
    return `${name} is on the move at about ${Math.round(speedKmh(fixes[i - 1], fixes[i]))} km/h.`;
  }
  return `${name} is on the move.`;
}

function views(): PersonView[] {
  const t = now();
  return shown().map((p) => {
    const fixes = cleaned[p.id];
    const i = lastIndexAt(fixes, t);
    const position = i >= 0 ? fixes[i] : null;
    return {
      id: p.id,
      name: p.name,
      trace: dayFixes(data.traces[p.id]).filter((f) => f.t <= t),
      position,
      stale: position ? t - position.t > STALE_AFTER : true,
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
  const when = `${DAYS[state.day]} ${time}.`;
  $("caption").textContent = `${when} ${status(state.focus)}`;
  const summary = `${when} ${shown().map((p) => status(p.id)).join(" ")}`;
  $("map-summary").textContent = summary;
  if (!state.playing) announce(summary);
}

function renderPlaces(): void {
  const pois = placesOf(state.focus);
  map.showPois(pois, state.selectedPoi);

  const details = $("poi-details");
  const poi = pois.find((p) => p.id === state.selectedPoi);
  details.hidden = !poi;
  if (poi) {
    renderPoiDetails(details, poi);
    const close = document.createElement("button");
    close.type = "button";
    close.className = "close";
    close.setAttribute("aria-label", "Close");
    close.textContent = "×";
    close.addEventListener("click", () => {
      state.selectedPoi = null;
      renderPlaces();
    });
    details.prepend(close);
  }

  const start = state.day * DAY_SECONDS;
  $("stays").replaceChildren(
    ...pois
      .flatMap((p) => p.visits)
      .map((v) => [Math.max(v.start, start), Math.min(v.end, start + DAY_SECONDS)])
      .filter(([from, to]) => to > from)
      .map(([from, to]) => {
        const block = document.createElement("span");
        block.style.left = `${((from - start) / DAY_SECONDS) * 100}%`;
        block.style.width = `${((to - from) / DAY_SECONDS) * 100}%`;
        return block;
      }),
  );
}

function selectPoi(id: number): void {
  state.selectedPoi = state.selectedPoi === id ? null : id;
  renderPlaces();
  const poi = placesOf(state.focus).find((p) => p.id === state.selectedPoi);
  if (poi) announce(`${capitalise(placeName(poi))}: ${poi.visits.length} visits.`);
}

function fitDay(): void {
  map.fit(shown().flatMap((p) => dayFixes(cleaned[p.id])));
}

function renderPeople(): void {
  const container = $("people");
  data.people.forEach((person, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "frame";
    button.dataset.person = person.id;
    const picture = document.createElement("canvas");
    drawWeek(picture, cleaned[person.id]);
    const name = document.createElement("span");
    name.textContent = person.name;
    button.append(picture, name);
    button.insertAdjacentHTML("beforeend", loopSvg(150, 104, i + 3, "loop"));
    button.addEventListener("click", () => follow(person.id));
    container.append(button);
  });
}

function follow(id: string): void {
  state.focus = id;
  state.selectedPoi = null;
  map.clearMark();
  syncChoices();
  renderPlaces();
  fitDay();
  renderTime();
}

function pickDay(day: number): void {
  state.day = day;
  map.clearMark();
  syncChoices();
  renderPlaces();
  fitDay();
  renderTime();
}

function syncChoices(): void {
  for (const frame of document.querySelectorAll<HTMLElement>(".frame")) {
    frame.setAttribute("aria-pressed", String(frame.dataset.person === state.focus));
  }
  for (const input of document.querySelectorAll<HTMLInputElement>('input[name="day"]')) {
    input.checked = Number(input.value) === state.day;
  }
  othersInput.checked = state.others;
  // On a phone the film is wider than the screen: bring the chosen frame into view, without moving the page.
  const film = $("people");
  const chosen = film.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (chosen) film.scrollLeft = chosen.offsetLeft - film.offsetLeft - (film.clientWidth - chosen.offsetWidth) / 2;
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

function setPlaying(playing: boolean): void {
  state.playing = playing;
  playButton.textContent = playing ? "Pause" : "Play";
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
DAYS.forEach((day, i) => {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "day";
  input.value = String(i);
  input.setAttribute("aria-label", day);
  input.addEventListener("change", () => pickDay(i));
  const text = document.createElement("span");
  text.textContent = day.slice(0, 3);
  label.append(input, text);
  $("days").append(label);
});
for (let h = 0; h <= 24; h += 3) {
  const mark = document.createElement("span");
  mark.style.left = `${(h / 24) * 100}%`;
  mark.textContent = `${h}h`;
  $("hours").append(mark);
}
timeInput.addEventListener("input", () => {
  state.minute = Number(timeInput.value);
  renderTime();
});
playButton.addEventListener("click", () => setPlaying(!state.playing));
const step = (minutes: number) => {
  setPlaying(false);
  state.minute = Math.max(0, Math.min(1439, Math.floor(state.minute) + minutes));
  renderTime();
};
$("back").addEventListener("click", () => step(-15));
$("forward").addEventListener("click", () => step(15));
othersInput.addEventListener("change", () => {
  state.others = othersInput.checked;
  fitDay();
  renderTime();
});
$("streets").addEventListener("change", (event) => map.showStreets((event.target as HTMLInputElement).checked));

function onDetectionChange(): void {
  state.radius = Number(radiusInput.value);
  state.minMinutes = Number(minutesInput.value);
  state.selectedPoi = null;
  $("radius-out").textContent = `${state.radius} m`;
  $("minutes-out").textContent = `${state.minMinutes} min`;
  renderPlaces();
  renderTime();
}
radiusInput.addEventListener("input", onDetectionChange);
minutesInput.addEventListener("input", onDetectionChange);

window.addEventListener("resize", () => map.resize());

new Quiz($("quiz"), QUESTIONS, {
  onQuestion: () => {
    state.others = false;
    state.minute = 12 * 60;
    pickDay(state.day);
  },
  onAnswer: (id) => {
    const evidence = EVIDENCE[id];
    setPlaying(false);
    state.focus = evidence.person;
    state.others = Boolean(evidence.others);
    state.day = dayOf(evidence.t);
    state.minute = (evidence.t % DAY_SECONDS) / 60;
    state.selectedPoi = null;
    syncChoices();
    renderPlaces();
    renderTime();
    map.mark(evidence);
  },
});

renderPeople();
syncChoices();
onDetectionChange();
map.resize();
fitDay();
