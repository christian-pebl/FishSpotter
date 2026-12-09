/**
 * How big each species really is: a usual adult size and a maximum, in cm,
 * each read out of a published account. Drives the "How big it is" strip on
 * the species guide.
 *
 * The catalogue's own `size` trait (small / medium / large) is a Spot It
 * question, three bands a beginner can judge off a clip. It cannot say "most
 * dab reach only 25 cm", and drawing an animal at the size of a band would be
 * a number nobody published. These figures are what the sources say.
 *
 * How a figure was chosen, when a species' size passages offer several:
 *
 *   1. Usual size: the best-ranked passage that states a usual adult size
 *      ("common length", "usually", "typically", "commonly", "most", a mean or
 *      median). A statement about one sex, or about maturity, is not used, and
 *      neither is a "usual size limit", which is a usual maximum.
 *   2. Maximum: the best-ranked passage that states one, measured the same way
 *      as the usual size where the source says, and larger than it.
 *   3. Rank: MarLIN first (UK), then other UK and north-east Atlantic accounts
 *      (Habitas, Seasearch, IFCA, Cefas, MCS, Wildlife Trusts), then FishBase,
 *      FAO, ICES and other global sources. A record another source calls
 *      doubtful is skipped.
 *   4. No number, no figure. "Half that size" is not read as a number, and a
 *      species whose passages give none shows no strip.
 *
 * Every figure carries `stated`, the fragment of the passage it came from, and
 * is bound to that passage by its own claim (`size:typical`, `size:max`) in
 * species-references.json, written by `npm run refs:size`. `true-size.test.ts`
 * re-reads each fragment with `readSizes` and fails if it does not give back
 * the recorded number in the recorded role.
 */

import { z } from "zod";
import sizeData from "@/data/species-size.json";
import type { LengthType } from "./read-size";

export const SIZE_MEASURES = [
  "length", // body length; for fish, the kind of length is per figure
  "carapace-width", // crabs: across the shell
  "carapace-length", // spider crabs and hermit crabs: along the shell
  "bell-diameter", // jellyfish
  "mantle-length", // cuttlefish, squid, octopus: the body without the arms
  "shell-height", // top shells and whelks
  "shell-length", // limpets
  "test-diameter", // round urchins
  "test-length", // heart urchins
  "arm-span", // starfish: arm tip to arm tip
  "disc-diameter", // brittlestars: the central disc
  "body-height", // comb jellies
] as const;
export type SizeMeasure = (typeof SIZE_MEASURES)[number];

const LENGTH_TYPES = ["total", "standard", "fork"] as const satisfies readonly LengthType[];

const cm = z.number().positive().max(5000);
const provenance = {
  /** Source id (in species-references.json) of the passage the figure is from. */
  source: z.string().min(1),
  /** The fragment of that passage that states the figure, verbatim. */
  stated: z.string().min(3).max(240),
  /** For fish: which length the source gives (total, standard, fork). */
  lengthType: z.enum(LENGTH_TYPES).optional(),
};

const typicalSchema = z.discriminatedUnion("form", [
  z.object({ form: z.literal("about"), cm, ...provenance }).strict(),
  z.object({ form: z.literal("range"), fromCm: cm, toCm: cm, ...provenance }).strict(),
  z.object({ form: z.literal("up-to"), cm, ...provenance }).strict(),
]);
const maxSchema = z.object({ cm, ...provenance }).strict();

const entrySchema = z
  .object({
    measure: z.enum(SIZE_MEASURES),
    typical: typicalSchema.optional(),
    max: maxSchema.optional(),
    /**
     * For a group-level catalogue entry (Majoidea): the species whose figures
     * these are, which must be the group's `fetchName` in species-images.json.
     */
    representative: z
      .object({ scientificName: z.string().min(1), commonName: z.string().min(1) })
      .strict()
      .optional(),
    /** Why a figure is not the obvious one. For reviewers; never rendered. */
    note: z.string().optional(),
  })
  .strict()
  .refine((e) => e.typical || e.max, { message: "a size entry needs at least one figure" })
  .refine((e) => e.typical?.form !== "range" || e.typical.fromCm < e.typical.toCm, {
    message: "a range must run from smaller to larger",
  })
  .refine((e) => !e.typical || !e.max || typicalUpperCm(e.typical) < e.max.cm, {
    message: "the maximum must be larger than the usual size",
  });

export type TypicalSize = z.infer<typeof typicalSchema>;
export type MaxSize = z.infer<typeof maxSchema>;
export type SpeciesSize = z.infer<typeof entrySchema>;

export const SPECIES_SIZES = z.record(z.string(), entrySchema).parse(sizeData);

export function getSpeciesSize(scientificName: string): SpeciesSize | null {
  return SPECIES_SIZES[scientificName] ?? null;
}

/** Claim keys binding each figure to its passage. */
export const sizeClaimKey = {
  typical: () => "size:typical",
  max: () => "size:max",
} as const;

function typicalUpperCm(t: TypicalSize): number {
  return t.form === "range" ? t.toCm : t.cm;
}

/**
 * The figures as the page shows them: numbers and measure only. The source
 * fragments stay on the server with the rest of the provenance.
 */
export type TrueSizeFigures = {
  measure: SizeMeasure;
  typical?:
    | { form: "about"; cm: number; lengthType?: LengthType }
    | { form: "range"; fromCm: number; toCm: number; lengthType?: LengthType }
    | { form: "up-to"; cm: number; lengthType?: LengthType };
  max?: { cm: number; lengthType?: LengthType };
  representative?: { scientificName: string; commonName: string };
};

export function toFigures(size: SpeciesSize): TrueSizeFigures {
  const lt = (f: { lengthType?: LengthType }) => (f.lengthType ? { lengthType: f.lengthType } : {});
  const t = size.typical;
  const typical: TrueSizeFigures["typical"] =
    t?.form === "about"
      ? { form: "about", cm: t.cm, ...lt(t) }
      : t?.form === "range"
        ? { form: "range", fromCm: t.fromCm, toCm: t.toCm, ...lt(t) }
        : t?.form === "up-to"
          ? { form: "up-to", cm: t.cm, ...lt(t) }
          : undefined;
  return {
    measure: size.measure,
    ...(typical ? { typical } : {}),
    ...(size.max ? { max: { cm: size.max.cm, ...lt(size.max) } } : {}),
    ...(size.representative ? { representative: size.representative } : {}),
  };
}

/**
 * The size the animal is drawn at: its usual size when the source gives one
 * (the middle of a usual range), otherwise its maximum.
 */
export function drawnSize(f: Pick<TrueSizeFigures, "typical" | "max">): {
  cm: number;
  basis: "typical" | "typical-range" | "typical-up-to" | "max";
} | null {
  const t = f.typical;
  if (t?.form === "about") return { cm: t.cm, basis: "typical" };
  if (t?.form === "range") return { cm: (t.fromCm + t.toCm) / 2, basis: "typical-range" };
  if (t?.form === "up-to") return { cm: t.cm, basis: "typical-up-to" };
  if (f.max) return { cm: f.max.cm, basis: "max" };
  return null;
}

/** Above this usual size an adult hand is too small to compare against. */
export const PERSON_SCALE_ABOVE_CM = 60;

export function referenceFor(drawnCm: number): "hand" | "person" {
  return drawnCm > PERSON_SCALE_ABOVE_CM ? "person" : "hand";
}

// ---------------------------------------------------------------- wording

/** "25 cm", "91.5 cm", "1.3 m", "2.75 m". Never rounds a stated figure. */
export function formatLength(cmValue: number): string {
  if (cmValue >= 100) return `${trim(cmValue / 100)} m`;
  return `${trim(cmValue)} cm`;
}

/** A range in one unit: "20 to 30 cm", "1.2 to 2 m", "80 to 100 cm". */
export function formatRange(fromCm: number, toCm: number): string {
  if (fromCm >= 100) return `${trim(fromCm / 100)} to ${trim(toCm / 100)} m`;
  return `${trim(fromCm)} to ${trim(toCm)} cm`;
}

function trim(n: number): string {
  // Two decimals at most (2.75 m, 15.31 cm), trailing zeros dropped.
  return String(Math.round(n * 100) / 100);
}

/** What the figure measures, as the start and end of a sentence about it. */
const MEASURE_WORDS: Record<SizeMeasure, { subject: string | null; adjective: string }> = {
  length: { subject: null, adjective: "long" },
  "carapace-width": { subject: "Shell", adjective: "across" },
  "carapace-length": { subject: "Shell", adjective: "long" },
  "bell-diameter": { subject: "Bell", adjective: "across" },
  "mantle-length": { subject: "Body", adjective: "long" },
  "shell-height": { subject: "Shell", adjective: "tall" },
  "shell-length": { subject: "Shell", adjective: "long" },
  "test-diameter": { subject: "Shell", adjective: "across" },
  "test-length": { subject: "Shell", adjective: "long" },
  "arm-span": { subject: null, adjective: "across" },
  "disc-diameter": { subject: "Central disc", adjective: "across" },
  "body-height": { subject: "Body", adjective: "tall" },
};

/** One line explaining the measure, where the word alone would mislead. */
const MEASURE_NOTES: Partial<Record<SizeMeasure, string>> = {
  "carapace-width": "Measured across the shell (carapace), not counting the legs.",
  "carapace-length": "Measured along the shell (carapace), not counting the legs.",
  "mantle-length": "Mantle length: the body, not counting the arms.",
  "arm-span": "Measured from arm tip to arm tip.",
  "disc-diameter": "The central disc only, not counting the arms.",
  "test-diameter": "The shell (test), not counting the spines.",
};

const LENGTH_TYPE_WORDS: Record<LengthType, string> = {
  total: "total length, snout to the tip of the tail",
  standard: "standard length, snout to the base of the tail fin",
  fork: "fork length, snout to the fork of the tail",
};

/**
 * The sentence under the strip, in two halves so a citation marker can follow
 * each. Each half carries its own punctuation, so a marker after the first
 * lands after its comma. `typical` and `max` are null when that figure is not
 * shown.
 *
 *   "Usually about 25 cm long," + " up to 42 cm."
 *   "Shell usually up to 15 cm across;" + " the biggest reach 25 cm."
 *   "Up to 6 cm long."
 */
export function describeSize(f: TrueSizeFigures): {
  typical: string | null;
  max: string | null;
  measureNote: string | null;
} {
  const { subject, adjective } = MEASURE_WORDS[f.measure];
  const usually = subject ? `${subject} usually` : "Usually";
  const t = f.typical;
  let typical: string | null = null;
  if (t?.form === "about") typical = `${usually} about ${formatLength(t.cm)} ${adjective}`;
  else if (t?.form === "range") typical = `${usually} ${formatRange(t.fromCm, t.toCm)} ${adjective}`;
  else if (t?.form === "up-to") typical = `${usually} up to ${formatLength(t.cm)} ${adjective}`;

  let max: string | null = null;
  if (f.max) {
    if (!typical) max = `${subject ? `${subject} up` : "Up"} to ${formatLength(f.max.cm)} ${adjective}.`;
    else if (t?.form === "up-to") {
      typical += ";";
      max = ` the biggest reach ${formatLength(f.max.cm)}.`;
    } else {
      typical += ",";
      max = ` up to ${formatLength(f.max.cm)}.`;
    }
  }
  if (typical && !max) typical += ".";

  return { typical, max, measureNote: measureNote(f) };
}

function measureNote(f: TrueSizeFigures): string | null {
  const notes: string[] = [];
  const base = MEASURE_NOTES[f.measure];
  if (base) notes.push(base);
  const tType = f.typical?.lengthType;
  const mType = f.max?.lengthType;
  if (tType && mType && tType === mType) {
    notes.push(`Measured as ${LENGTH_TYPE_WORDS[tType]}.`);
  } else {
    if (tType) notes.push(`The usual size is ${LENGTH_TYPE_WORDS[tType]}.`);
    if (mType) notes.push(`The maximum is ${LENGTH_TYPE_WORDS[mType]}.`);
  }
  return notes.length ? notes.join(" ") : null;
}

/** The line saying what the drawing shows and against what. */
export function describeDrawing(f: TrueSizeFigures, commonName: string): string | null {
  const drawn = drawnSize(f);
  if (!drawn) return null;
  const reference =
    referenceFor(drawn.cm) === "person"
      ? "an adult person, about 1.7 m tall"
      : "an adult hand, about 19 cm long";
  const at =
    drawn.basis === "max"
      ? `at its maximum size (${formatLength(drawn.cm)})`
      : drawn.basis === "typical-range"
        ? `at ${formatLength(drawn.cm)}, the middle of its usual range`
        : `at its usual size (${formatLength(drawn.cm)})`;
  return `${capitalise(commonName)} drawn ${at}, to scale with ${reference}.`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
