/**
 * Comparison-mark drafts for the four crabs spotters confuse with each other.
 *
 * Derived from live data on 8 Dec 2026: of the 31 crab clips the community has
 * settled, 6 are contested (`isContested` in src/lib/pebbles.ts), and every one
 * of those is a split between the shore, velvet, edible and harbour crab. The
 * pairs were shore vs velvet (2 clips), edible vs shore (2) and edible vs velvet
 * (2), and the harbour crab was named on all 6.
 *
 * Each species already carries marks for its own features. These add ONE mark
 * each for the feature that separates it from the crab it is mistaken for, and
 * say which crab that is. Every sentence is worded from a passage that was read
 * (MarLIN and the NI Marine Biodiversity Data Portal); the bindings live in
 * src/data/species-references.json under each new mark's id.
 *
 * Placed by `scripts/place-diagnostic-marks.ts --mode append`, which adds these
 * beside the existing marks and leaves those untouched. All are DRAFTS pending
 * marine-biologist sign-off in /admin/species.
 */
import type { Feature } from "./p2-mark-drafts";

export const CRAB_COMPARISON_DRAFTS: Record<string, Feature[]> = {
  // Velvet vs shore, and vs harbour: the front edge between the eyes.
  "Necora puber": [
    {
      label: "Toothed brow",
      description:
        "Between the eyes the shell edge carries up to ten narrow teeth, the middle two often larger. Shore and harbour crabs have three rounded lobes there instead.",
    },
  ],
  // Shore vs edible: a red or orange shore crab is still a shore crab. The ring
  // is on the shell's colour; the shell-edge contrast is the existing
  // "Five teeth each side" mark.
  "Carcinus maenas": [
    {
      label: "Green, orange or red",
      description:
        "Shore crabs range from dark green to orange or red, and edible crabs are reddish-brown, so colour alone does not tell the two apart.",
    },
  ],
  // Edible vs velvet and harbour: no swimming paddles.
  "Cancer pagurus": [
    {
      label: "Spine-tipped legs",
      description:
        "The walking legs end in spine-like tips. Velvet and harbour crabs have their last pair of legs flattened into swimming paddles.",
    },
  ],
  // Harbour vs velvet: the other side of the velvet's toothed brow.
  "Liocarcinus depurator": [
    {
      label: "Three-lobed brow",
      description:
        "Between the eyes are three rounded lobes, the middle one slightly more prominent. A velvet crab has up to ten narrow teeth there.",
    },
  ],
};
