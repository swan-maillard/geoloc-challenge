import { visitsAt, type Poi, type Stay } from "../analysis/staypoints.ts";
import type { Fix } from "../data/generate.ts";
import { DAY_SECONDS } from "../data/time.ts";

export interface DayStop {
  number: number;
  poi: Poi;
  visit: Stay;
  // Seconds since the start of the day, cut at midnight on both sides.
  from: number;
  to: number;
}

// The stops of one day in the order they happened, numbered from 1.
export function stopsOfDay(pois: Poi[], day: number): DayStop[] {
  const start = day * DAY_SECONDS;
  return pois
    .flatMap((poi) => poi.visits.map((visit) => ({ poi, visit })))
    .filter(({ visit }) => visit.end > start && visit.start < start + DAY_SECONDS)
    .sort((a, b) => a.visit.start - b.visit.start)
    .map(({ poi, visit }, i) => ({
      number: i + 1,
      poi,
      visit,
      from: Math.max(0, visit.start - start),
      to: Math.min(DAY_SECONDS, visit.end - start),
    }));
}

// While someone is at a stop their fixes jitter around it. For drawing, those fixes all go to the stop itself.
export function snapToStops(fixes: Fix[], pois: Poi[]): Fix[] {
  return fixes.map((f) => {
    const poi = visitsAt(pois, f.t);
    return poi ? { t: f.t, lat: poi.lat, lon: poi.lon } : f;
  });
}

// Spreads labels along a line so that they stay `gap` apart, close to where they belong.
export function spread(centres: number[], gap: number, width: number): number[] {
  const xs = [...centres];
  const half = gap / 2;
  for (let i = 0; i < xs.length; i++) xs[i] = Math.max(xs[i], i ? xs[i - 1] + gap : half);
  for (let i = xs.length - 1; i >= 0; i--) xs[i] = Math.min(xs[i], i < xs.length - 1 ? xs[i + 1] - gap : width - half);
  return xs;
}
