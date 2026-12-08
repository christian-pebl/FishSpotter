import { describe, expect, it } from "vitest";
import {
  CERTIFIED_RULES,
  certifiedStatus,
  independentCalls,
  type CallRow,
} from "@/lib/certified-spotter";
import { CONSENSUS_THRESHOLD_USERS } from "@/lib/pebbles";

let n = 0;
const row = (userId: string, snippetId: string, chosenOption: string): CallRow => ({
  id: `a${++n}`,
  userId,
  snippetId,
  chosenOption,
});

function bySnippet(rows: CallRow[]): Map<string, CallRow[]> {
  const m = new Map<string, CallRow[]>();
  for (const r of rows) m.set(r.snippetId, [...(m.get(r.snippetId) ?? []), r]);
  return m;
}

describe("independentCalls", () => {
  it("counts a clip the crowd settles without the spotter, agreed or not", () => {
    const calls = independentCalls(
      bySnippet([
        row("me", "c1", "Pollack"),
        row("u1", "c1", "pollack"),
        row("u2", "c1", "Pollack"),
        row("u3", "c1", "Pollack "),
        row("me", "c2", "Saithe"),
        row("u1", "c2", "Pollack"),
        row("u2", "c2", "Pollack"),
        row("u3", "c2", "Pollack"),
      ]),
      "me",
    );
    expect(calls).toEqual({ settled: 2, agreed: 1 });
  });

  it("does not count a clip that only settles with the spotter's own answer", () => {
    // Exactly the threshold, the spotter included: their answer made the leader.
    expect(CONSENSUS_THRESHOLD_USERS).toBe(3);
    const calls = independentCalls(
      bySnippet([row("me", "c1", "Pollack"), row("u1", "c1", "Pollack"), row("u2", "c1", "Pollack")]),
      "me",
    );
    expect(calls).toEqual({ settled: 0, agreed: 0 });
  });

  it("stops three accounts certifying one another", () => {
    const rows: CallRow[] = [];
    for (let i = 0; i < 30; i++) {
      for (const u of ["ring1", "ring2", "ring3"]) rows.push(row(u, `c${i}`, "Basking shark"));
    }
    for (const u of ["ring1", "ring2", "ring3"]) {
      expect(independentCalls(bySnippet(rows), u)).toEqual({ settled: 0, agreed: 0 });
    }
  });

  it("re-settles on the rest of the crowd, so the spotter's vote cannot tip a tie", () => {
    // Without "me", Pollack leads 3 to 2; with "me" on Saithe it would be 3 to 3.
    const calls = independentCalls(
      bySnippet([
        row("me", "c1", "Saithe"),
        row("u1", "c1", "Pollack"),
        row("u2", "c1", "Pollack"),
        row("u3", "c1", "Pollack"),
        row("u4", "c1", "Saithe"),
        row("u5", "c1", "Saithe"),
      ]),
      "me",
    );
    expect(calls).toEqual({ settled: 1, agreed: 0 });
  });

  it("ignores clips the spotter never called", () => {
    const calls = independentCalls(
      bySnippet([row("u1", "c1", "Pollack"), row("u2", "c1", "Pollack"), row("u3", "c1", "Pollack")]),
      "me",
    );
    expect(calls).toEqual({ settled: 0, agreed: 0 });
  });
});

describe("certifiedStatus", () => {
  const rules = CERTIFIED_RULES;
  const at = (speciesLearned: number, settled: number, agreed: number) =>
    certifiedStatus({ speciesLearned, calls: { settled, agreed } });

  it("certifies a spotter at every threshold exactly", () => {
    const agreed = Math.ceil(rules.minSettledCalls * rules.minAgreement);
    const s = at(rules.minSpecies, rules.minSettledCalls, agreed);
    expect(s.certified).toBe(true);
    expect(s.steps.every((x) => x.met)).toBe(true);
  });

  it("holds the badge back when any one rule is short", () => {
    const agreed = Math.ceil(rules.minSettledCalls * rules.minAgreement);
    expect(at(rules.minSpecies - 1, rules.minSettledCalls, agreed).certified).toBe(false);
    expect(at(rules.minSpecies, rules.minSettledCalls - 1, agreed - 1).certified).toBe(false);
    expect(at(rules.minSpecies, rules.minSettledCalls, agreed - 1).certified).toBe(false);
  });

  it("does not grade the rate before there are enough calls for it to mean anything", () => {
    const s = at(3, 2, 0);
    const rate = s.steps.find((x) => x.id === "agreement");
    expect(rate?.met).toBe(false);
    expect(rate?.progress).toBe(`After ${rules.minSettledCalls} calls`);
    expect(rate?.progress).not.toMatch(/%/);
  });

  it("caps progress at the target and reads as a count", () => {
    const s = at(25, 110, 60);
    expect(s.steps.find((x) => x.id === "species")?.progress).toBe(
      `${rules.minSpecies} of ${rules.minSpecies}`,
    );
    expect(s.steps.find((x) => x.id === "calls")?.progress).toBe(
      `${rules.minSettledCalls} of ${rules.minSettledCalls}`,
    );
    expect(s.steps.find((x) => x.id === "agreement")?.progress).toBe("55%");
    expect(s.certified).toBe(false);
  });

  it("reports no rate before a single settled call", () => {
    expect(at(0, 0, 0).agreementRate).toBeNull();
  });
});
