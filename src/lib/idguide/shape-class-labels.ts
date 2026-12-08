/**
 * The words the "Spot It" shape gate prints for each shape class, in one place.
 *
 * Lives in lib (not in ShapeGate.tsx) because two kinds of code need the same
 * strings: the gate and FeedCard print them, and the answer matcher has to
 * recognise them. FeedCard submits SHAPE_CLASS_COMMIT_NOUN VERBATIM as
 * Answer.chosenOption when a spotter taps "It's just a ___", so whatever the
 * tile says is what lands in the database. Keeping the matcher on the same
 * constant means a renamed tile cannot silently stop scoring as its class.
 */
import type { ShapeClass } from "@/lib/idguide/traits";

/** ShapeClass -> its gate tile label, also used for breadcrumbs in later rungs. */
export const SHAPE_CLASS_LABEL: Record<ShapeClass, string> = {
  fish: "Fish",
  flatfish: "Flatfish",
  crab: "Crab",
  jellyfish: "Jellyfish",
  starfish: "Starfish",
  gastropod: "Snail / slug",
  squid: "Squid, Cuttlefish, Octopus",
  urchin: "Sea Urchin",
  other: "Birds & seals",
};

/**
 * ShapeClass -> a singular noun for the "It's just a ___" coarse commit
 * (FeedCard's Rung-3 fallback, also submitted verbatim as the answer text).
 * Most tile labels already read as a singular noun; `squid` and `other` span
 * several animals in their tile label, so they get a dedicated noun here.
 */
export const SHAPE_CLASS_COMMIT_NOUN: Record<ShapeClass, string> = {
  ...SHAPE_CLASS_LABEL,
  squid: "cephalopod",
  other: "bird or seal",
};

/**
 * ShapeClass -> a plural noun for the "compare all N ___" escape hatch on
 * Rung 2. Kept separate from SHAPE_CLASS_COMMIT_NOUN because several of these
 * pluralise irregularly (fish, starfish) or read badly pluralised from the tile
 * label ("Snail / slugs").
 */
export const SHAPE_CLASS_PLURAL_NOUN: Record<ShapeClass, string> = {
  fish: "fish",
  flatfish: "flatfish",
  crab: "crabs",
  jellyfish: "jellyfish",
  starfish: "starfish",
  gastropod: "snails and slugs",
  squid: "cephalopods",
  urchin: "sea urchins",
  other: "birds and seals",
};
