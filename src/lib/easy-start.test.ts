import { describe, it, expect } from "vitest";
import {
  EASY_START_GOAL,
  EASY_START_POOL,
  easyClips,
  leadWithEasyStart,
  pickEasyStart,
  wilsonLowerBound,
  type EasyClip,
} from "@/lib/easy-start";
import type { SpeciesTallyRow } from "@/lib/snippet-species";

// Real catalogue binomials and common names, as in snippet-species.test.ts.
const ALIASES = [
  { canonical: "Aurelia aurita", aliases: ["Moon Jellyfish"] },
  { canonical: "Necora puber", aliases: ["Velvet Swimming Crab"] },
  { canonical: "Pagurus bernhardus", aliases: ["Hermit Crab"] },
  { canonical: "Echinus esculentus", aliases: ["Edible Sea Urchin"] },
  { canonical: "Labrus bergylta", aliases: ["Ballan Wrasse"] },
  { canonical: "Spinachia spinachia", aliases: ["Fifteen-spined Stickleback"] },
  { canonical: "Callionymus lyra", aliases: ["Dragonet"] },
  { canonical: "Pollachius pollachius", aliases: ["Pollack"] },
];

function row(snippetId: string, chosenOption: string, spotters: number): SpeciesTallyRow {
  return { snippetId, chosenOption, spotters };
}

function clip(snippetId: string, scientificName: string, confidence: number): EasyClip {
  return { snippetId, scientificName, leaderSpotters: 5, spotters: 5, confidence };
}

describe("wilsonLowerBound", () => {
  it("ranks a large unanimous clip above a small unanimous one", () => {
    expect(wilsonLowerBound(25, 25)).toBeGreaterThan(wilsonLowerBound(3, 3));
    expect(wilsonLowerBound(25, 25)).toBeCloseTo(0.867, 2);
    expect(wilsonLowerBound(3, 3)).toBeCloseTo(0.438, 2);
  });

  it("is zero with no spotters", () => {
    expect(wilsonLowerBound(0, 0)).toBe(0);
  });
});

describe("easyClips", () => {
  it("keeps a settled clip with strong agreement, clearest first", () => {
    const clips = easyClips(
      [
        row("moon", "Moon Jellyfish", 25),
        row("velvet", "Velvet Swimming Crab", 6),
        row("velvet", "Hermit Crab", 1),
      ],
      ALIASES,
    );
    expect(clips.map((c) => c.snippetId)).toEqual(["moon", "velvet"]);
    expect(clips[0]).toMatchObject({
      scientificName: "Aurelia aurita",
      leaderSpotters: 25,
      spotters: 25,
    });
    expect(clips[1]).toMatchObject({ leaderSpotters: 6, spotters: 7 });
  });

  it("leaves out a clip the crowd is split on", () => {
    // 5 of 8 is a settled leader (over the threshold) but only 62% agreement.
    const clips = easyClips(
      [row("split", "Pollack", 5), row("split", "Ballan Wrasse", 3)],
      ALIASES,
    );
    expect(clips).toEqual([]);
  });

  it("leaves out a clip that has not settled", () => {
    expect(easyClips([row("s1", "Hermit Crab", 2)], ALIASES)).toEqual([]);
  });

  it("leaves out a clip settled on a shape word or a name outside the catalogue", () => {
    const clips = easyClips(
      [row("shape", "Flatfish", 9), row("unknown", "Mermaid", 9)],
      ALIASES,
    );
    expect(clips).toEqual([]);
  });

  it("counts surface forms of one name as one camp", () => {
    const clips = easyClips(
      [row("s1", "hermit crab", 2), row("s1", "Hermit Crabs", 2)],
      ALIASES,
    );
    expect(clips.map((c) => c.snippetId)).toEqual(["s1"]);
    expect(clips[0].leaderSpotters).toBe(4);
  });
});

describe("pickEasyStart", () => {
  const species = [
    "Aurelia aurita",
    "Necora puber",
    "Pagurus bernhardus",
    "Echinus esculentus",
    "Labrus bergylta",
    "Spinachia spinachia",
    "Callionymus lyra",
    "Pollachius pollachius",
  ];
  // Two clips per species, clearest first overall.
  const clips: EasyClip[] = species
    .flatMap((name, i) => [clip(`a${i}`, name, 0.9 - i * 0.05), clip(`b${i}`, name, 0.3 - i * 0.01)])
    .sort((x, y) => y.confidence - x.confidence);

  it("leads with one clip per species", () => {
    const picks = pickEasyStart(clips, "seed-1");
    const lead = picks.slice(0, EASY_START_GOAL);
    expect(lead.every((id) => id.startsWith("a"))).toBe(true);
    expect(new Set(lead).size).toBe(EASY_START_GOAL);
  });

  it("puts the chosen five clearest first, then the spares", () => {
    const picks = pickEasyStart(clips, "seed-1");
    const confidence = new Map(clips.map((c) => [c.snippetId, c.confidence]));
    const lead = picks.slice(0, EASY_START_GOAL).map((id) => confidence.get(id) as number);
    expect([...lead].sort((x, y) => y - x)).toEqual(lead);
    expect(picks).toHaveLength(Math.min(EASY_START_POOL, species.length));
  });

  it("is stable for a seed and varies across seeds", () => {
    expect(pickEasyStart(clips, "seed-1")).toEqual(pickEasyStart(clips, "seed-1"));
    const leads = new Set(
      ["a", "b", "c", "d", "e", "f", "g", "h"].map((s) =>
        pickEasyStart(clips, s).slice(0, EASY_START_GOAL).sort().join(","),
      ),
    );
    expect(leads.size).toBeGreaterThan(1);
  });

  it("returns nothing when no clip qualifies", () => {
    expect(pickEasyStart([], "seed")).toEqual([]);
  });
});

describe("leadWithEasyStart", () => {
  const order = ["x1", "x2", "e1", "x3", "e2", "e3"].map((id) => ({ id }));

  it("moves the picks to the front for a brand-new spotter", () => {
    const out = leadWithEasyStart(order, ["e2", "e1"], new Set());
    expect(out.map((s) => s.id)).toEqual(["e2", "e1", "x1", "x2", "x3", "e3"]);
  });

  it("skips picks already answered and leads only with what is left of the goal", () => {
    const answered = new Set(["e1", "x1", "x2"]);
    const out = leadWithEasyStart(order, ["e1", "e2", "e3"], answered);
    // Three IDs made, so two easy clips still to lead with.
    expect(out.map((s) => s.id).slice(0, 2)).toEqual(["e2", "e3"]);
  });

  it("leaves the order alone once the goal is met", () => {
    const answered = new Set(["a", "b", "c", "d", "e"]);
    expect(leadWithEasyStart(order, ["e1"], answered)).toBe(order);
  });

  it("ignores picks that are not in this feed", () => {
    expect(leadWithEasyStart(order, ["gone"], new Set())).toBe(order);
  });
});
