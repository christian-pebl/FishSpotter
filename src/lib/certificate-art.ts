/**
 * The certificate artwork and numbering (src/lib/certificates.ts awards them).
 *
 * Kept apart from certificates.ts so the seal can be drawn in client
 * components (the in-app award message) without pulling the award logic, the
 * consensus helpers or the species catalogue into the browser bundle.
 */

/**
 * Where the animal sits on the seal, in the seal's own 240 x 222 viewBox:
 * a box centred on (cx, cy), the silhouette fitted inside it.
 */
export interface CertificateArt {
  src: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/** The hand-drawn fish share one frame (214 x 124 at 0.42 scale). */
const FISH_FRAME = { cx: 120, cy: 96, w: 89.88, h: 52.08 } as const;

/**
 * Certificate No. n carries entry (n - 1) mod length. Ten species, chosen for
 * variety of shape: fish, crustaceans, a cephalopod pair, a jellyfish, a
 * starfish and a flatfish. Append to grow the run; never reorder, since the
 * cron reads this list for every new award.
 */
export const CERTIFICATE_SPECIES: readonly {
  scientificName: string;
  art: CertificateArt;
}[] = [
  { scientificName: "Labrus bergylta", art: { src: "/certificate/ballan-wrasse.svg", ...FISH_FRAME } },
  { scientificName: "Homarus gammarus", art: { src: "/silhouettes/forms/lobster.svg", cx: 120, cy: 96, w: 86, h: 45 } },
  { scientificName: "Scomber scombrus", art: { src: "/certificate/atlantic-mackerel.svg", ...FISH_FRAME } },
  { scientificName: "Cancer pagurus", art: { src: "/silhouettes/forms/broad-carapace.svg", cx: 120, cy: 96, w: 78, h: 52 } },
  { scientificName: "Gadus morhua", art: { src: "/certificate/atlantic-cod.svg", ...FISH_FRAME } },
  { scientificName: "Sepia officinalis", art: { src: "/certificate/common-cuttlefish.svg", ...FISH_FRAME } },
  { scientificName: "Aurelia aurita", art: { src: "/certificate/moon-jellyfish.svg", cx: 120, cy: 91, w: 72, h: 74 } },
  { scientificName: "Asterias rubens", art: { src: "/silhouettes/starfish.svg", cx: 120, cy: 96, w: 76, h: 76 } },
  { scientificName: "Octopus vulgaris", art: { src: "/silhouettes/forms/octopus.svg", cx: 120, cy: 97, w: 76, h: 76 } },
  { scientificName: "Pleuronectes platessa", art: { src: "/certificate/plaice.svg", ...FISH_FRAME } },
];

/** The species a new certificate with this number is drawn with. */
export function speciesForNumber(number: number): string {
  const i = (((number - 1) % CERTIFICATE_SPECIES.length) + CERTIFICATE_SPECIES.length) % CERTIFICATE_SPECIES.length;
  return CERTIFICATE_SPECIES[i].scientificName;
}

/**
 * The art for a stored certificate. Falls back to the first entry if a
 * species ever leaves the list, so an old certificate still draws.
 */
export function artFor(scientificName: string): CertificateArt {
  return (
    CERTIFICATE_SPECIES.find((s) => s.scientificName === scientificName)?.art ??
    CERTIFICATE_SPECIES[0].art
  );
}

/** "007". Three digits until the thousandth certificate. */
export function formatCertificateNumber(number: number): string {
  return String(number).padStart(3, "0");
}
