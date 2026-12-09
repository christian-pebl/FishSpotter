/**
 * What the species guide is handed for its "How big it is" strip.
 *
 * Built on the server beside the rest of the provenance, because choosing the
 * silhouette needs the trait catalogue and the figures need the claims: the
 * browser gets numbers, a picture path and a credit, nothing else.
 *
 * A figure is handed over only when its claim reached the page evidenced (a
 * read passage that states the number, from a source that passed the live
 * check). A species with no such figure gets no strip.
 */

import { speciesSilhouetteSrc } from "@/lib/idflow/silhouette";
import silhouetteCredits from "@/data/silhouette-credits.json";
import bodyformCredits from "@/data/bodyform-silhouette-credits.json";
import { getSpeciesSize, sizeClaimKey, toFigures, type TrueSizeFigures } from "./true-size";
import { SILHOUETTE_CALIBRATION, SILHOUETTE_OVERRIDES } from "./strip-layout";

export type SilhouetteCredit = {
  /** Who drew the outline. */
  author: string;
  /** "CC0 1.0", "Public Domain Mark 1.0", "CC BY-SA 3.0". */
  licence: string;
  /** The outline's page on PhyloPic. */
  url: string;
};

export type TrueSizePayload = {
  figures: TrueSizeFigures;
  silhouette: { src: string; credit: SilhouetteCredit | null };
};

type CreditRow = { attribution: string; license: string; source: string };

const LICENCE_NAMES: Record<string, string> = {
  "https://creativecommons.org/publicdomain/mark/1.0/": "Public Domain Mark 1.0",
  "https://creativecommons.org/publicdomain/zero/1.0/": "CC0 1.0",
  "CC-BY-SA 3.0": "CC BY-SA 3.0",
};

/**
 * The credit line for a silhouette, or null for PEBL's own outlines. The
 * CC BY-SA outlines (seal, heart urchin, limpet, spider crab) must be credited;
 * the public-domain ones are credited anyway, because the artist did the work.
 */
export function silhouetteCredit(src: string): SilhouetteCredit | null {
  const form = /^\/silhouettes\/forms\/([\w-]+)\.svg$/.exec(src);
  const cls = /^\/silhouettes\/([\w-]+)\.svg$/.exec(src);
  const row = (
    form
      ? (bodyformCredits as Record<string, CreditRow>)[form[1]]
      : cls
        ? (silhouetteCredits as Record<string, CreditRow>)[cls[1]]
        : undefined
  ) as CreditRow | undefined;
  if (!row || row.attribution.startsWith("PEBL CIC")) return null;
  const named = row.attribution.replace(/,\s*via PhyloPic$/, "").trim();
  const author = /^Public Domain\b/.test(named) ? "an anonymous artist" : named;
  return { author, licence: LICENCE_NAMES[row.license] ?? row.license, url: row.source };
}

/** The silhouette the strip draws a species as. */
export function trueSizeSilhouetteSrc(scientificName: string): string | null {
  return SILHOUETTE_OVERRIDES[scientificName] ?? speciesSilhouetteSrc(scientificName);
}

export function buildTrueSize(
  scientificName: string,
  claims: Record<string, { evidenced: boolean }>,
): TrueSizePayload | null {
  const size = getSpeciesSize(scientificName);
  if (!size) return null;
  const all = toFigures(size);
  const figures: TrueSizeFigures = {
    measure: all.measure,
    ...(all.typical && claims[sizeClaimKey.typical()]?.evidenced ? { typical: all.typical } : {}),
    ...(all.max && claims[sizeClaimKey.max()]?.evidenced ? { max: all.max } : {}),
    ...(all.representative ? { representative: all.representative } : {}),
  };
  if (!figures.typical && !figures.max) return null;

  const src = trueSizeSilhouetteSrc(scientificName);
  if (!src || !SILHOUETTE_CALIBRATION[src]) return null;
  return { figures, silhouette: { src, credit: silhouetteCredit(src) } };
}
