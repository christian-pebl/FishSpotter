import { describe, expect, it } from "vitest";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import { REFERENCES } from "@/lib/references/catalogue";
import { fetchNameFor } from "@/lib/biodiversity/fetch-name";
import { figureMatchesReading } from "./figure-check";
import {
  PERSON_SCALE_ABOVE_CM,
  SPECIES_SIZES,
  describeDrawing,
  describeSize,
  drawnSize,
  formatLength,
  formatRange,
  referenceFor,
  sizeClaimKey,
  toFigures,
  type TrueSizeFigures,
} from "./true-size";

/**
 * Catalogue species with no published size the strip could draw. Adding a
 * species to the catalogue without a figure, or losing one, fails here, so the
 * list is a decision rather than an accident.
 */
const NO_FIGURE = [
  // The European lobster's guide has no size passage yet (trait:size unbound).
  "Homarus gammarus",
];

const figuresOf = (sci: string) => {
  const e = SPECIES_SIZES[sci];
  return [
    ...(e.typical ? [{ role: "typical" as const, figure: e.typical }] : []),
    ...(e.max ? [{ role: "max" as const, figure: e.max }] : []),
  ];
};

describe("species size data", () => {
  it("covers only catalogue species", () => {
    expect(Object.keys(SPECIES_SIZES).filter((sci) => !(sci in CATALOGUE))).toEqual([]);
  });

  it("leaves exactly the agreed species without a figure", () => {
    const missing = Object.keys(CATALOGUE).filter((sci) => !(sci in SPECIES_SIZES));
    expect(missing.sort()).toEqual([...NO_FIGURE].sort());
  });

  it("states every figure in the fragment it records, in the role it records", () => {
    // The external check: the number is re-read from the source's own words.
    const wrong: string[] = [];
    for (const sci of Object.keys(SPECIES_SIZES)) {
      for (const { role, figure } of figuresOf(sci)) {
        if (!figureMatchesReading(role, figure)) wrong.push(`${sci} ${role}: "${figure.stated}"`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("takes every fragment from a size passage that somebody read", () => {
    const unread: string[] = [];
    for (const sci of Object.keys(SPECIES_SIZES)) {
      const passages = REFERENCES.species[sci]?.claims["trait:size"]?.support ?? [];
      for (const { role, figure } of figuresOf(sci)) {
        const hit = passages.filter((p) => p.sourceId === figure.source && p.quote?.includes(figure.stated));
        if (hit.length !== 1) unread.push(`${sci} ${role}: ${hit.length} passages from ${figure.source}`);
      }
    }
    expect(unread).toEqual([]);
  });

  it("binds every figure to its passage with a supported claim of its own", () => {
    const unbound: string[] = [];
    for (const sci of Object.keys(SPECIES_SIZES)) {
      for (const { role, figure } of figuresOf(sci)) {
        const claim = REFERENCES.species[sci]?.claims[sizeClaimKey[role]()];
        const ok =
          claim?.claimSupported === true &&
          claim.sourceIds.length === 1 &&
          claim.sourceIds[0] === figure.source &&
          claim.support.length === 1 &&
          claim.support[0].sourceId === figure.source &&
          claim.support[0].quote?.includes(figure.stated) === true;
        if (!ok) unbound.push(`${sci} ${role}`);
      }
    }
    expect(unbound).toEqual([]);
  });

  it("leaves no size claim behind for a figure that no longer exists", () => {
    const orphans: string[] = [];
    for (const [sci, entry] of Object.entries(REFERENCES.species)) {
      for (const key of Object.keys(entry.claims)) {
        if (!key.startsWith("size:")) continue;
        const role = key === sizeClaimKey.typical() ? "typical" : key === sizeClaimKey.max() ? "max" : null;
        if (!role || !SPECIES_SIZES[sci]?.[role]) orphans.push(`${sci} ${key}`);
      }
    }
    expect(orphans).toEqual([]);
  });

  it("measures group entries by their representative species, and only those", () => {
    for (const [sci, entry] of Object.entries(SPECIES_SIZES)) {
      const fetchName = fetchNameFor(sci);
      if (fetchName === sci) expect(entry.representative, sci).toBeUndefined();
      else expect(entry.representative?.scientificName, sci).toBe(fetchName);
    }
  });

  it("writes no long dashes into the data", () => {
    for (const [sci, entry] of Object.entries(SPECIES_SIZES)) {
      expect(JSON.stringify(entry), sci).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`));
    }
  });
});

describe("formatting", () => {
  it("prints lengths in cm below a metre and m above, never rounding a stated figure", () => {
    expect(formatLength(6)).toBe("6 cm");
    expect(formatLength(91.5)).toBe("91.5 cm");
    expect(formatLength(15.31)).toBe("15.31 cm");
    expect(formatLength(100)).toBe("1 m");
    expect(formatLength(130)).toBe("1.3 m");
    expect(formatLength(275)).toBe("2.75 m");
  });

  it("prints a range in one unit", () => {
    expect(formatRange(20, 30)).toBe("20 to 30 cm");
    expect(formatRange(80, 100)).toBe("80 to 100 cm");
    expect(formatRange(120, 200)).toBe("1.2 to 2 m");
  });
});

describe("what the strip says", () => {
  const dab: TrueSizeFigures = { measure: "length", typical: { form: "about", cm: 25 }, max: { cm: 42 } };

  it("writes the usual size and the maximum as one sentence in two halves", () => {
    expect(describeSize(dab)).toEqual({ typical: "Usually about 25 cm long,", max: " up to 42 cm.", measureNote: null });
  });

  it("names the measured part for animals not measured nose to tail", () => {
    const crab: TrueSizeFigures = {
      measure: "carapace-width",
      typical: { form: "up-to", cm: 15 },
      max: { cm: 25 },
    };
    expect(describeSize(crab)).toEqual({
      typical: "Shell usually up to 15 cm across;",
      max: " the biggest reach 25 cm.",
      measureNote: "Measured across the shell (carapace), not counting the legs.",
    });
    expect(describeSize({ measure: "bell-diameter", max: { cm: 90 } }).max).toBe("Bell up to 90 cm across.");
    expect(describeSize({ measure: "length", max: { cm: 6 } })).toEqual({
      typical: null,
      max: "Up to 6 cm long.",
      measureNote: null,
    });
    expect(describeSize({ measure: "length", typical: { form: "range", fromCm: 72, toCm: 80 } }).typical).toBe(
      "Usually 72 to 80 cm long.",
    );
  });

  it("says which fish length a figure is", () => {
    expect(
      describeSize({ measure: "length", typical: { form: "about", cm: 75, lengthType: "total" }, max: { cm: 130, lengthType: "total" } })
        .measureNote,
    ).toBe("Measured as total length, snout to the tip of the tail.");
    expect(
      describeSize({ measure: "length", typical: { form: "about", cm: 40, lengthType: "total" }, max: { cm: 90 } }).measureNote,
    ).toBe("The usual size is total length, snout to the tip of the tail.");
  });

  it("draws the usual size, the middle of a usual range, or else the maximum", () => {
    expect(drawnSize(dab)).toEqual({ cm: 25, basis: "typical" });
    expect(drawnSize({ typical: { form: "range", fromCm: 50, toCm: 60 } })).toEqual({ cm: 55, basis: "typical-range" });
    expect(drawnSize({ typical: { form: "up-to", cm: 15 }, max: { cm: 25 } })).toEqual({ cm: 15, basis: "typical-up-to" });
    expect(drawnSize({ max: { cm: 230 } })).toEqual({ cm: 230, basis: "max" });
    expect(drawnSize({})).toBeNull();
  });

  it("switches from a hand to a person above 60 cm", () => {
    expect(referenceFor(PERSON_SCALE_ABOVE_CM)).toBe("hand");
    expect(referenceFor(PERSON_SCALE_ABOVE_CM + 0.5)).toBe("person");
    expect(describeDrawing(dab, "dab")).toBe(
      "Dab drawn at its usual size (25 cm), to scale with an adult hand, about 19 cm long.",
    );
    expect(describeDrawing({ measure: "length", max: { cm: 230 } }, "Grey seal")).toBe(
      "Grey seal drawn at its maximum size (2.3 m), to scale with an adult person, about 1.7 m tall.",
    );
  });

  it("hands the page no source fragments", () => {
    for (const entry of Object.values(SPECIES_SIZES)) {
      expect(JSON.stringify(toFigures(entry))).not.toMatch(/"(source|stated|note)"/);
    }
  });
});
