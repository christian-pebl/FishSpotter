import { describe, expect, it } from "vitest";
import {
  FLAG_REASONS,
  canTransitionFlag,
  groupFlags,
  offersPrivateFlag,
} from "@/lib/clip-flags";
import { REASON_CODES, canPost } from "@/lib/comments";

describe("offersPrivateFlag", () => {
  const cases: Array<{ isGuest: boolean; ageBand: string | null }> = [];
  for (const isGuest of [true, false]) {
    for (const ageBand of ["under_13", "13_17", "18_plus", null]) cases.push({ isGuest, ageBand });
  }

  it("is offered exactly when canPost turns a spotter away for who they are", () => {
    for (const c of cases) {
      // A spotter who has answered and is under the cap: canPost only blocks on age or guest.
      const gate = canPost({
        ageBand: c.ageBand,
        isGuest: c.isGuest,
        hasAnsweredClip: true,
        isReply: false,
        existingOnClip: 0,
      });
      expect(offersPrivateFlag(c), JSON.stringify(c)).toBe(!gate.ok);
    }
  });

  it("is not offered to someone who can comment", () => {
    expect(offersPrivateFlag({ isGuest: false, ageBand: "18_plus" })).toBe(false);
    expect(offersPrivateFlag({ isGuest: false, ageBand: "13_17" })).toBe(false);
  });
});

describe("FLAG_REASONS", () => {
  it("are comment reasons that need no words, so triage is shared", () => {
    for (const r of FLAG_REASONS) expect(REASON_CODES).toContain(r);
    expect(FLAG_REASONS).not.toContain("note");
    expect(FLAG_REASONS).not.toContain("disagree");
  });
});

describe("canTransitionFlag", () => {
  it("lets a new flag be resolved or dismissed once", () => {
    expect(canTransitionFlag("new", "resolved")).toBe(true);
    expect(canTransitionFlag("new", "dismissed")).toBe(true);
    expect(canTransitionFlag("resolved", "new")).toBe(false);
    expect(canTransitionFlag("dismissed", "resolved")).toBe(false);
    expect(canTransitionFlag("new", "new")).toBe(false);
  });
});

describe("groupFlags", () => {
  const t = (m: number) => new Date(Date.UTC(2026, 11, 8, 12, m));

  it("groups by clip and reason, busiest first, then most recent", () => {
    const groups = groupFlags([
      { snippetId: "a", reason: "unclear", createdAt: t(1) },
      { snippetId: "b", reason: "wrong-track", createdAt: t(2) },
      { snippetId: "b", reason: "wrong-track", createdAt: t(5) },
      { snippetId: "c", reason: "not-listed", createdAt: t(9) },
      { snippetId: "a", reason: "not-listed", createdAt: t(3) },
    ]);
    expect(groups.map((g) => [g.snippetId, g.reason, g.count])).toEqual([
      ["b", "wrong-track", 2],
      ["c", "not-listed", 1],
      ["a", "not-listed", 1],
      ["a", "unclear", 1],
    ]);
    expect(groups[0].latest).toEqual(t(5));
  });

  it("drops a reason it does not know rather than inventing a group", () => {
    expect(groupFlags([{ snippetId: "a", reason: "note", createdAt: t(1) }])).toEqual([]);
  });
});
