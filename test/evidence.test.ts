import { describe, expect, it } from "vitest";
import { lastIndexAt, removeSpikes } from "../src/analysis/track.ts";
import { generate } from "../src/data/generate.ts";
import { distance } from "../src/data/geo.ts";
import { EVIDENCE } from "../src/quiz/evidence.ts";
import { QUESTIONS } from "../src/quiz/questions.ts";

const data = generate();

describe("evidence shown after an answer", () => {
  it("exists for every question", () => {
    expect(Object.keys(EVIDENCE).sort()).toEqual(QUESTIONS.map((q) => q.id).sort());
  });

  it.each(Object.entries(EVIDENCE))("%s: the person really is at the circled spot at that time", (_, e) => {
    const fixes = removeSpikes(data.traces[e.person]);
    const from = lastIndexAt(fixes, e.t - 180);
    const until = lastIndexAt(fixes, e.t);
    const closest = Math.min(...fixes.slice(from, until + 1).map((f) => distance(f, e.spot)));
    // The speed camera and the train go by between two fixes.
    expect(closest).toBeLessThan(["speed-camera", "lea-paris"].includes(_) ? 400 : 200);
  });
});
