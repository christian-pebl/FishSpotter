import { describe, expect, it } from "vitest";
import { liveConsensusClipCounts, ROUNDUP_CAVEATS } from "./roundup";

describe("liveConsensusClipCounts", () => {
  const live = new Set(["a", "b", "c"]);

  it("counts a clip with two ConsensusEvent rows once", () => {
    // Clip "a" had its leader change, so it carries two rows.
    const spotters = new Map([
      ["a", 5],
      ["b", 3],
    ]);
    const out = liveConsensusClipCounts(spotters, ["a", "a", "b"], live);
    expect(out).toEqual({ liveClipsEligibleForConsensus: 2, liveClipsWithConsensus: 2 });
  });

  it("leaves excluded clips out of both counts", () => {
    const spotters = new Map([
      ["a", 3],
      ["gone", 9],
    ]);
    const out = liveConsensusClipCounts(spotters, ["a", "gone"], live);
    expect(out).toEqual({ liveClipsEligibleForConsensus: 1, liveClipsWithConsensus: 1 });
  });

  it("does not call a clip eligible below the three-spotter threshold", () => {
    const out = liveConsensusClipCounts(new Map([["c", 2]]), [], live);
    expect(out.liveClipsEligibleForConsensus).toBe(0);
  });

  it("can never report more clips with consensus than eligible clips when rows are duplicated", () => {
    const spotters = new Map([["a", 4]]);
    const out = liveConsensusClipCounts(spotters, ["a", "a", "a"], live);
    expect(out.liveClipsWithConsensus).toBeLessThanOrEqual(out.liveClipsEligibleForConsensus);
  });
});

describe("ROUNDUP_CAVEATS", () => {
  it("says consensusAccuracy is agreement, not accuracy, and that consensusReached counts rows", () => {
    const text = ROUNDUP_CAVEATS.join(" ");
    expect(text).toMatch(/consensusAccuracy is agreement with the community leader/);
    expect(text).toMatch(/consensusReached counts ConsensusEvent rows/);
  });
});
