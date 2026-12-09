/**
 * Which simple silhouette stands for a species.
 *
 * One rule for every surface that draws a species without a photo: the Rung-3
 * candidate grid (a tile with no cached photo) and the species guide's "How big
 * it is" strip. Kept in one place so the two can never show different animals
 * for the same species.
 */

import { speciesValuesFor, type TraitKey } from "@/lib/idguide/narrow";
import { SUB_SPLITS } from "@/lib/idflow/body-forms";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import type { ShapeClass } from "@/lib/idguide/traits";
import silhouetteCredits from "@/data/silhouette-credits.json";
import bodyformCredits from "@/data/bodyform-silhouette-credits.json";

const HAS_SILHOUETTE = new Set(Object.keys(silhouetteCredits));
const HAS_FORM_SILHOUETTE = new Set(Object.keys(bodyformCredits));

/** Which trait supplies a species' fallback silhouette. Normally the class's
 * Rung-2 sub-split trait, because that IS the shape the user just picked.
 *
 * Fish are the exception. Their Rung-2 cut moved to `fishZone` (seabed vs water
 * column) on 28 Aug 2026, and zone is a position, not a shape: keying off it
 * collapsed every photo-less fish onto one of two generic silhouettes, so a
 * catshark and a butterfish both drew the same bottom-fish blob. `fishGroup` is
 * the family gestalt and stays the authoritative source here, exactly as
 * CLAUDE.md records. */
function silhouetteTraitFor(shapeClass: ShapeClass): TraitKey | undefined {
  return shapeClass === "fish" ? "fishGroup" : SUB_SPLITS[shapeClass]?.key;
}

/**
 * The best simple silhouette for a species: its body-form silhouette, else its
 * shape-class silhouette, else none. `shapeClass` is the class to draw it as
 * (the one the user picked at Rung 1); null means none was picked.
 */
export function silhouetteSrcFor(shapeClass: ShapeClass | null, scientificName: string): string | null {
  if (!shapeClass) return null;
  const formKey = silhouetteTraitFor(shapeClass);
  const traits = CATALOGUE[scientificName];
  if (formKey && traits) {
    const v = speciesValuesFor(traits, formKey)[0];
    if (v && HAS_FORM_SILHOUETTE.has(v)) return `/silhouettes/forms/${v}.svg`;
  }
  if (HAS_SILHOUETTE.has(shapeClass)) return `/silhouettes/${shapeClass}.svg`;
  return null;
}

/** The silhouette for a species drawn as its own shape class. */
export function speciesSilhouetteSrc(scientificName: string): string | null {
  const traits = CATALOGUE[scientificName];
  return traits ? silhouetteSrcFor(traits.shapeClass, scientificName) : null;
}
