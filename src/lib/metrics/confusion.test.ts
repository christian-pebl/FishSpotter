import { describe, expect, it } from "vitest";
import { CATALOGUE_ALIASES } from "@/lib/answer-matching";
import { anchorRollup, buildConfusion, type ClipAnswers } from "./confusion";

const aliases = CATALOGUE_ALIASES;

function clip(snippetId: string, staffAnswer: string | null, picks: string[]): ClipAnswers {
  return {
    snippetId,
    staffAnswer,
    answers: picks.map((chosenOption, i) => ({
      id: `${snippetId}-a${i}`,
      userId: `${snippetId}-u${i}`,
      chosenOption,
    })),
  };
}

describe("buildConfusion, leader view", () => {
  it("pairs every answer that lost to the clip's community leader", () => {
    const r = buildConfusion(
      [clip("c1", "Fish", ["Pollack", "Pollack", "pollack", "Saithe", "Bass"])],
      "leader",
      aliases,
    );
    expect(r.clipsCounted).toBe(1);
    expect(r.answersAgreeing).toBe(3);
    expect(r.answersDisagreeing).toBe(2);
    expect(r.pairs.map((p) => [p.anchorLabel, p.guessLabel, p.count])).toEqual([
      ["Pollack", "Bass", 1],
      ["Pollack", "Saithe", 1],
    ]);
  });

  it("counts clips with a blank reference, which the old isCorrect query skipped", () => {
    const r = buildConfusion(
      [clip("c1", null, ["Moon jellyfish", "Moon jellyfish", "Moon jellyfish", "Jellyfish"])],
      "leader",
      aliases,
    );
    expect(r.clipsCounted).toBe(1);
    expect(r.clipsCountedWithBlankReference).toBe(1);
    expect(r.pairs).toHaveLength(1);
    expect(r.pairs[0]).toMatchObject({ anchorLabel: "Moon jellyfish", guessLabel: "Jellyfish", count: 1 });
  });

  it("skips a clip with no leader yet (fewer than three spotters agree)", () => {
    const r = buildConfusion([clip("c1", "Fish", ["Pollack", "Pollack", "Saithe"])], "leader", aliases);
    expect(r.clipsCounted).toBe(0);
    expect(r.clipsSkipped.noLeader).toBe(1);
    expect(r.pairs).toEqual([]);
  });

  it("ignores the reference entirely: the anchor is the crowd's pick even when the reference disagrees", () => {
    const r = buildConfusion(
      [clip("c1", "Pollachius pollachius", ["Saithe", "Saithe", "Saithe", "Pollack"])],
      "leader",
      aliases,
    );
    expect(r.pairs[0]).toMatchObject({ anchorLabel: "Saithe", guessLabel: "Pollack" });
  });

  it("counts the distinct clips a pair appears on", () => {
    const r = buildConfusion(
      [
        clip("c1", null, ["Pollack", "Pollack", "Pollack", "Saithe"]),
        clip("c2", null, ["Pollack", "Pollack", "Pollack", "Saithe", "Saithe"]),
      ],
      "leader",
      aliases,
    );
    expect(r.pairs).toHaveLength(1);
    expect(r.pairs[0]).toMatchObject({ count: 3, clips: 2 });
  });
});

describe("buildConfusion, reference view", () => {
  it("pairs answers that miss a species-level reference, alias-aware", () => {
    const r = buildConfusion(
      [clip("c1", "Pollachius pollachius", ["Pollack", "pollock", "Saithe"])],
      "reference",
      [...aliases, { canonical: "Pollachius pollachius", aliases: ["pollock"] }],
    );
    expect(r.clipsCounted).toBe(1);
    expect(r.answersAgreeing).toBe(2);
    expect(r.pairs.map((p) => [p.anchorLabel, p.guessLabel])).toEqual([["Pollachius pollachius", "Saithe"]]);
  });

  it("skips blank and coarse references and says how many", () => {
    const r = buildConfusion(
      [
        clip("c1", null, ["Pollack"]),
        clip("c2", "  ", ["Pollack"]),
        clip("c3", "Fish", ["Pollack"]),
        clip("c4", "Scooter", ["Common dragonet"]),
      ],
      "reference",
      aliases,
    );
    expect(r.clipsCounted).toBe(0);
    expect(r.clipsSkipped).toEqual({ noLeader: 0, blankReference: 2, coarseReference: 2 });
    expect(r.pairs).toEqual([]);
  });
});

describe("anchorRollup", () => {
  it("totals the lost answers per anchor, largest first", () => {
    const r = buildConfusion(
      [
        clip("c1", null, ["Pollack", "Pollack", "Pollack", "Saithe", "Bass"]),
        clip("c2", null, ["Edible crab", "Edible crab", "Edible crab", "Shore crab"]),
      ],
      "leader",
      aliases,
    );
    expect(anchorRollup(r.pairs).map((x) => [x.label, x.total])).toEqual([
      ["Pollack", 2],
      ["Edible crab", 1],
    ]);
  });
});
