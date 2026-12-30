import type { LatLon } from "../data/geo.ts";
import { placeById, SPEED_CAMERA } from "../data/places.ts";
import { at } from "../data/time.ts";

// Where the map goes once a question is answered: who to follow, when, and what gets circled.
export interface Evidence {
  person: string;
  t: number;
  spot: LatLon;
  note: string;
  zoom: number;
  others?: boolean;
}

export const EVIDENCE: Record<string, Evidence> = {
  "camille-home": { person: "camille", t: at(1, 3), spot: placeById("home-camille"), note: "here every night", zoom: 15 },
  "hugo-sport": { person: "hugo", t: at(2, 20), spot: placeById("climbing-gym"), note: "Wednesday and Sunday", zoom: 15 },
  "camille-friday": { person: "camille", t: at(4, 21), spot: placeById("theatre"), note: "Friday, 21:00", zoom: 15 },
  "same-building": {
    person: "hugo",
    t: at(1, 3),
    spot: placeById("home-villeurbanne"),
    note: "both asleep here",
    zoom: 15,
    others: true,
  },
  "bike-commute": { person: "ines", t: at(0, 8, 4), spot: { lat: 45.7776, lon: 4.8547 }, note: "no cars here", zoom: 14 },
  "lea-paris": { person: "lea", t: at(3, 7, 40), spot: { lat: 46.9535, lon: 4.3594 }, note: "300 km/h", zoom: 7 },
  "saint-jean-photo": { person: "lea", t: at(5, 15, 10), spot: placeById("saint-jean"), note: "Saturday, 15:10", zoom: 16 },
  "speed-camera": { person: "malik", t: at(1, 8, 6), spot: SPEED_CAMERA, note: "over 90, limit 70", zoom: 14 },
};
