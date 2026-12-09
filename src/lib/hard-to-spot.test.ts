import { describe, expect, it } from "vitest";
import {
  HARD_TO_SPOT_RULES,
  PRO_MIN_ANSWERS,
  hardToSpotIds,
  holdBackHardToSpot,
  isExperiencedSpotter,
} from "@/lib/hard-to-spot";

const clip = (id: string) => ({ id });
const ids = (order: { id: string }[]) => order.map((s) => s.id);

describe("hardToSpotIds", () => {
  it("picks clips many watch and few answer", () => {
    // The three the 8 Dec 2026 review named looked like this.
    const hard = hardToSpotIds([
      { snippetId: "norfolk", viewers: 28, answers: 2 },
      { snippetId: "algapelago", viewers: 31, answers: 3 },
      { snippetId: "goby", viewers: 20, answers: 2 },
      { snippetId: "typical", viewers: 30, answers: 14 },
    ]);
    expect([...hard].sort()).toEqual(["algapelago", "goby", "norfolk"]);
  });

  it("ignores clips too few people have watched to judge", () => {
    const few = HARD_TO_SPOT_RULES.minViewers - 1;
    expect(hardToSpotIds([{ snippetId: "new", viewers: few, answers: 0 }]).size).toBe(0);
  });

  it("holds a clip back at exactly the threshold rate, not above it", () => {
    const at = hardToSpotIds([{ snippetId: "at", viewers: 20, answers: 3 }]); // 0.15
    const above = hardToSpotIds([{ snippetId: "above", viewers: 20, answers: 4 }]); // 0.20
    expect(at.has("at")).toBe(true);
    expect(above.size).toBe(0);
  });

  it("takes other rules", () => {
    const hard = hardToSpotIds([{ snippetId: "a", viewers: 10, answers: 4 }], {
      minViewers: 5,
      maxAnswerRate: 0.5,
    });
    expect(hard.has("a")).toBe(true);
  });
});

describe("isExperiencedSpotter", () => {
  it("turns at PRO_MIN_ANSWERS IDs", () => {
    expect(isExperiencedSpotter(0)).toBe(false);
    expect(isExperiencedSpotter(PRO_MIN_ANSWERS - 1)).toBe(false);
    expect(isExperiencedSpotter(PRO_MIN_ANSWERS)).toBe(true);
  });
});

describe("holdBackHardToSpot", () => {
  it("moves unanswered hard clips behind the other unanswered ones", () => {
    const order = ["a", "hard1", "b", "hard2", "c", "done"].map(clip);
    const out = holdBackHardToSpot(order, new Set(["hard1", "hard2"]), new Set(["done"]));
    expect(ids(out)).toEqual(["a", "b", "c", "hard1", "hard2", "done"]);
  });

  it("never removes a clip", () => {
    const order = ["hard", "a", "done"].map(clip);
    const out = holdBackHardToSpot(order, new Set(["hard"]), new Set(["done"]));
    expect(out).toHaveLength(order.length);
    expect(new Set(ids(out))).toEqual(new Set(ids(order)));
  });

  it("does not move a hard clip the spotter has already answered", () => {
    const order = ["a", "b", "hard"].map(clip);
    const out = holdBackHardToSpot(order, new Set(["hard"]), new Set(["hard"]));
    expect(out).toBe(order);
  });

  it("returns the same array when there is nothing to hold back", () => {
    const order = ["a", "b"].map(clip);
    expect(holdBackHardToSpot(order, new Set(), new Set())).toBe(order);
    expect(holdBackHardToSpot(order, new Set(["elsewhere"]), new Set())).toBe(order);
  });
});
