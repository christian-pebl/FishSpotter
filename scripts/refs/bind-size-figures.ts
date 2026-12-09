/**
 * Binds each true-size figure to the passage it was read from.
 *
 * `src/data/species-size.json` holds the numbers (a usual adult size and a
 * maximum per species), each with the source id and the verbatim fragment it
 * came from. This writes one claim per figure into species-references.json,
 * `size:typical` and `size:max`, carrying that one passage, so the species
 * guide cites the strip the same way it cites every other fact.
 *
 * The passage is never invented here: it must be one already read for the
 * species' `trait:size` claim, and the fragment must occur in it. A figure is
 * marked `claimSupported` only when `readSizes` reads the fragment back to the
 * recorded number in the recorded role, i.e. when the passage actually states
 * the number. Anything else is reported and left unsupported, which keeps it
 * off the page.
 *
 *   npm run refs:size              write the claims
 *   npm run refs:size -- --dry-run report only
 *
 * Idempotent: an unchanged figure keeps its claim, including its readOn date.
 */

import fs from "fs";
import path from "path";
import { referenceFileSchema, type Claim, type Support } from "../../src/lib/references/schema";
import { SPECIES_SIZES, sizeClaimKey, type MaxSize, type TypicalSize } from "../../src/lib/species-size/true-size";
import { figureMatchesReading } from "../../src/lib/species-size/figure-check";

const REFS = path.join(process.cwd(), "src", "data", "species-references.json");
const DRY = process.argv.includes("--dry-run");
const TODAY = new Date().toISOString().slice(0, 10);
const READ_BY = "true-size-extraction";

const raw = JSON.parse(fs.readFileSync(REFS, "utf8"));
const refs = referenceFileSchema.parse(raw);

let written = 0;
let unchanged = 0;
let removed = 0;
const problems: string[] = [];

for (const [species, entry] of Object.entries(refs.species)) {
  const size = SPECIES_SIZES[species];
  const figures: [string, TypicalSize | MaxSize | undefined, "typical" | "max"][] = [
    [sizeClaimKey.typical(), size?.typical, "typical"],
    [sizeClaimKey.max(), size?.max, "max"],
  ];
  for (const [key, figure, role] of figures) {
    const rawClaims = raw.species[species].claims ?? (raw.species[species].claims = {});
    if (!figure) {
      if (rawClaims[key]) {
        delete rawClaims[key];
        removed++;
      }
      continue;
    }
    const passages = (entry.claims["trait:size"]?.support ?? []).filter(
      (sp) => sp.sourceId === figure.source && sp.quote?.includes(figure.stated),
    );
    if (passages.length !== 1) {
      problems.push(
        `${species} ${key}: ${passages.length} trait:size passages from ${figure.source} contain "${figure.stated}" (need exactly 1)`,
      );
      continue;
    }
    const passage = passages[0];
    const supported = figureMatchesReading(role, figure);
    if (!supported) problems.push(`${species} ${key}: "${figure.stated}" does not read back as the recorded figure`);

    const previous: Claim | undefined = entry.claims[key];
    const samePassage =
      previous?.support.length === 1 &&
      previous.support[0].sourceId === passage.sourceId &&
      previous.support[0].locator === passage.locator &&
      previous.support[0].quote === passage.quote;
    const support: Support = {
      sourceId: passage.sourceId,
      locator: passage.locator,
      quote: passage.quote,
      readBy: READ_BY,
      readOn: samePassage ? previous.support[0].readOn : TODAY,
    };
    const claim: Claim = { sourceIds: [passage.sourceId], support: [support], claimSupported: supported };
    if (JSON.stringify(previous) === JSON.stringify(claim)) {
      unchanged++;
      continue;
    }
    rawClaims[key] = claim;
    written++;
  }
}

for (const species of Object.keys(SPECIES_SIZES)) {
  if (!refs.species[species]) problems.push(`${species}: in species-size.json but has no reference entry`);
}

console.log(`size claims: ${written} written, ${unchanged} unchanged, ${removed} removed`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const p of problems) console.log(`  ${p}`);
}
if (!DRY && (written || removed)) {
  // Validate what is about to be written, so a bad edit never lands.
  referenceFileSchema.parse(raw);
  fs.writeFileSync(REFS, JSON.stringify(raw, null, 2) + "\n");
  console.log(`wrote ${path.relative(process.cwd(), REFS)}`);
}
if (problems.length) process.exit(1);
