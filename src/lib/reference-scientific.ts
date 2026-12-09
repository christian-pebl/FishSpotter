import { prisma } from "@/lib/prisma";
import { normaliseCommonName } from "@/lib/biodiversity/gbif-match";
import {
  CATALOGUE_ALIASES,
  loadAliases,
  scientificFromLocalName,
} from "@/lib/answer-matching";

/**
 * The scientific name behind a clip's reference label (`Snippet.staffAnswer`),
 * or null when there is no single species to show.
 *
 * SpeciesNameMap is asked first. It holds the names a GBIF backfill has
 * resolved, including a few outside the catalogue. It is not complete: on
 * 8 Dec 2026 it had no row for Dragonet, Goldsinny wrasse, Pollack or Spider
 * Crab, nor for binomials such as "Callionymus lyra". A clip referenced by one
 * of those showed the name on the reveal but no photos.
 *
 * So a miss falls back to the catalogue's own scientific/common name pairs plus
 * the alias table, which resolve every species the guide covers. Coarse shape
 * words ("Crab", "Jellyfish") still return null, which is right: there is no
 * one species to picture.
 */
export async function resolveReferenceScientific(
  label: string | null | undefined,
): Promise<string | null> {
  if (!label || !label.trim()) return null;

  const row = await prisma.speciesNameMap.findUnique({
    where: { commonName: normaliseCommonName(label) },
    select: { scientificName: true },
  });
  if (row?.scientificName) return row.scientificName;

  const aliases = [...CATALOGUE_ALIASES, ...(await loadAliases())];
  return scientificFromLocalName(label, aliases);
}
