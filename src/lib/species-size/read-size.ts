/**
 * Reads the size figures out of a sentence from a published species account.
 *
 * This is the check behind every number on the "how big it is" strip. A figure
 * in `species-size.json` carries the fragment of the source passage it was read
 * from; this reader parses that fragment on its own, and the test suite insists
 * it gives back the same number, in the same role, as the data file claims. So a
 * typed-in figure that the passage does not actually state cannot pass, and
 * neither can a typical size recorded as a maximum, or millimetres read as
 * centimetres.
 *
 * It is deliberately a reader of the phrasings these sources use, not a general
 * parser of English:
 *
 *   FishBase   "Max length : 130 cm TL", "common length : 75.0 cm TL"
 *   MarLIN     "Most dab reach only 25 cm long but individuals up to 42 cm"
 *   field keys "Carapace length up to 16 (28) mm" (usually to 16, at most 28)
 *   statistics "Length: 72-80cm"
 *
 * Words for numbers ("one metre", "half that size") are not read. A figure the
 * reader cannot see is a figure the strip does not show.
 */

export type LengthType = "total" | "standard" | "fork";

export type SizeReading =
  /** A usual adult size: "usually about 25 cm", "common length : 40 cm". */
  | { role: "typical"; form: "about"; cm: number; lengthType?: LengthType }
  /** A usual adult range: "usually 12 to 16 cm", "Length: 72-80cm". */
  | { role: "typical"; form: "range"; fromCm: number; toCm: number; lengthType?: LengthType }
  /** A usual upper bound: "typically up to 15 cm", "usually less than 15 cm". */
  | { role: "typical"; form: "up-to"; cm: number; lengthType?: LengthType }
  /** The largest the source records: "up to 42 cm", "Max length : 130 cm". */
  | { role: "max"; cm: number; lengthType?: LengthType }
  /** A size with no word saying which kind it is ("by 2 cm broad"). */
  | { role: "unclassified"; cm: number; lengthType?: LengthType };

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const UNIT = String.raw`(mm|cm|metres?|meters?|m)\b`;
/** FishBase writes the kind of length after the unit: "40.0 cm TL". */
const LENGTH_TYPE = String.raw`(?:\s+(TL|SL|FL)\b)?`;

const PATTERNS: { kind: "paren" | "range" | "single"; re: RegExp }[] = [
  // "16 (28) mm": the key convention, usually up to the first, at most the second.
  { kind: "paren", re: new RegExp(String.raw`${NUM}\s*\(\s*${NUM}\s*\)\s*${UNIT}${LENGTH_TYPE}`, "iy") },
  // "20-30 cm", "4 - 8 cm", "12 to 16 cm", "1.2 to 2 metres".
  { kind: "range", re: new RegExp(String.raw`${NUM}\s*(?:-|to)\s*${NUM}\s*${UNIT}${LENGTH_TYPE}`, "iy") },
  // "25 cm", "64 mm", "2.3 m", and "4.5 (± 1.2) cm" (the spread is dropped).
  { kind: "single", re: new RegExp(String.raw`${NUM}\s*(?:\(\s*±\s*\d+(?:\.\d+)?\s*\)\s*)?${UNIT}${LENGTH_TYPE}`, "iy") },
];

/** Words that make the next figure a usual adult size. Checked first. */
const TYPICAL_CUE =
  /\b(common(ly)?|usual(ly)?|typical(ly)?|most|more commonly|generally|normally|mean|median|average)\b/i;
/** Words that make the next figure a maximum. */
const MAX_CUE =
  /\b(max(imum)?|up to|reach(es|ing)?|grows? (up )?to|grow to|can grow|largest|exceptional|record(ed)?|rarely)\b|\bto\s*$/i;
/** A plain description of size: "about 51 mm wide", "at around 2 m". */
const ABOUT_CUE = /\b(about|approximately|around|ca\.?)\s*$|\(\s*ca\.?\s*$/i;
/** Inside a typical cue, these make it an upper bound rather than a size. */
const UP_TO = /(\bup to|\bless than|\bmore than|\bto)\s*$/i;

const TO_CM: Record<string, number> = { mm: 0.1, cm: 1, m: 100, metre: 100, metres: 100, meter: 100, meters: 100 };

/** En dash, figure dash and minus sign, as sources print ranges. Built from
 * char codes so this file carries none of those characters itself. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2012, 0x2212)}]`, "g");

function toCm(value: string, unit: string): number {
  const cm = Number(value) * TO_CM[unit.toLowerCase()];
  // Round away float noise (64 mm is 6.4 cm, not 6.4000000000000004).
  return Math.round(cm * 1000) / 1000;
}

function lengthTypeOf(code: string | undefined): LengthType | undefined {
  if (!code) return undefined;
  return ({ TL: "total", SL: "standard", FL: "fork" } as const)[code.toUpperCase() as "TL" | "SL" | "FL"];
}

/**
 * Every size the fragment states, in order, each with the role its own clause
 * gives it. A clause is the text since the previous figure, so in "Maximum
 * length 50 cm but usually about 30 cm" the 50 is a maximum and the 30 typical.
 */
export function readSizes(fragment: string): SizeReading[] {
  const text = fragment.replace(DASHES, "-");
  const out: SizeReading[] = [];
  let cueStart = 0;
  let i = 0;
  while (i < text.length) {
    // A figure starts at a digit that does not continue an earlier number.
    if (!/\d/.test(text[i]) || (i > 0 && /[\d.]/.test(text[i - 1]))) {
      i++;
      continue;
    }
    let matched = false;
    for (const { kind, re } of PATTERNS) {
      re.lastIndex = i;
      const m = re.exec(text);
      if (!m) continue;
      const cue = text.slice(cueStart, i);
      if (kind === "paren") {
        const lengthType = lengthTypeOf(m[4]);
        out.push({ role: "typical", form: "up-to", cm: toCm(m[1], m[3]), lengthType });
        out.push({ role: "max", cm: toCm(m[2], m[3]), lengthType });
      } else if (kind === "range") {
        // A stated span of adult sizes is a usual range whatever the clause
        // says: "grow up to 1.2 to 2 metres" describes adults, not one record.
        out.push({
          role: "typical",
          form: "range",
          fromCm: toCm(m[1], m[3]),
          toCm: toCm(m[2], m[3]),
          lengthType: lengthTypeOf(m[4]),
        });
      } else {
        out.push(classifySingle(cue, toCm(m[1], m[2]), lengthTypeOf(m[3])));
      }
      i += m[0].length;
      cueStart = i;
      matched = true;
      break;
    }
    if (!matched) {
      // A number with no length unit (a year, a reference number): skip it
      // whole, so "1966" is not re-read from its "966".
      while (i < text.length && /[\d.]/.test(text[i])) i++;
    }
  }
  return out;
}

function classifySingle(cue: string, cm: number, lengthType?: LengthType): SizeReading {
  if (TYPICAL_CUE.test(cue)) {
    return UP_TO.test(cue)
      ? { role: "typical", form: "up-to", cm, lengthType }
      : { role: "typical", form: "about", cm, lengthType };
  }
  if (MAX_CUE.test(cue)) return { role: "max", cm, lengthType };
  if (ABOUT_CUE.test(cue)) return { role: "typical", form: "about", cm, lengthType };
  return { role: "unclassified", cm, lengthType };
}
