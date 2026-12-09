import Link from "next/link";
import type { CSSProperties } from "react";
import { MarinePattern } from "@/components/MarinePattern";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import { artFor, formatCertificateNumber } from "@/lib/certificates";
import { speciesSlug } from "@/lib/species-slug";

/**
 * The numbered Certified Fish Spotter certificate (src/lib/certificates.ts).
 *
 * `CertificateSeal` is the round seal: navy disc, white rim, gold
 * "CERTIFIED FISH SPOTTER" around the top, the certificate's species as a
 * plain silhouette in the middle, and a ribbon with the number. Everything is
 * drawn in one 240 x 222 viewBox; the ribbon's band, stitching, number and
 * diamonds all sit on one parabola so they curve together. The animal is a
 * CSS mask laid over the SVG (the technique MarinePattern and ShapeGate use),
 * so every silhouette, hand-drawn or catalogue, takes the same teal.
 *
 * `CertificateCard` is the profile section around it. Server components: no
 * client JavaScript.
 */

const VIEW_W = 240;
const VIEW_H = 222;

/** The ribbon's centre line runs from x 40 to 200, sagging 40 below y 150. */
const RIBBON = {
  band: "M40 150 Q120 170 200 150 L200 186 Q120 206 40 186 Z",
  highlight: "M40 150 Q120 170 200 150 L200 154.5 Q120 174.5 40 154.5 Z",
  stitchTop: "M45 158.71 Q120 176.29 195 158.71",
  stitchBottom: "M45 181.96 Q120 199.54 195 181.96",
  // The number's baseline, placed so the digits' optical centre lands on the
  // band's centre line.
  baseline: "M40 173.95 Q120 193.95 200 173.95",
};

function SealSilhouette({ scientificName }: { scientificName: string }) {
  const art = artFor(scientificName);
  const mask = `url(${art.src})`;
  const style: CSSProperties = {
    left: `${((art.cx - art.w / 2) / VIEW_W) * 100}%`,
    top: `${((art.cy - art.h / 2) / VIEW_H) * 100}%`,
    width: `${(art.w / VIEW_W) * 100}%`,
    height: `${(art.h / VIEW_H) * 100}%`,
    WebkitMaskImage: mask,
    maskImage: mask,
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
    WebkitMaskSize: "contain",
    maskSize: "contain",
  };
  return <span aria-hidden="true" className="absolute bg-teal-500" style={style} />;
}

export function CertificateSeal({
  number,
  scientificName,
  className = "",
}: {
  number: number;
  scientificName: string;
  className?: string;
}) {
  const no = formatCertificateNumber(number);
  const id = `certificate-${no}`;
  const common = CATALOGUE[scientificName]?.commonName ?? scientificName;
  const tail = (side: "left" | "right") => {
    const flip = side === "right" ? `matrix(-1 0 0 1 ${VIEW_W} 0)` : undefined;
    return (
      <g transform={flip}>
        <polygon points="52,162 12,162 25,180 12,198 52,198" className="fill-navy-900" />
        <path
          d="M48 166.5 H19.5 L29.5 180 L19.5 193.5 H48"
          fill="none"
          className="stroke-certificate-gold"
          strokeWidth="1"
          strokeDasharray="3 2.4"
          opacity="0.75"
        />
        <polygon points="40,186 52,198 52,184" className="fill-navy-800" />
      </g>
    );
  };
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }}>
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="block h-full w-full"
        role="img"
        aria-label={`Certified fish spotter seal, certificate number ${number}, ${common}`}
      >
        <defs>
          <path id={`${id}-arc`} d="M61 96 A59 59 0 0 1 179 96" />
          <path id={`${id}-baseline`} d={RIBBON.baseline} />
          <clipPath id={`${id}-disc`}>
            <circle cx="120" cy="96" r="78" />
          </clipPath>
        </defs>

        {/* Seal: a darker lip below, white rim, navy disc, seabed band. */}
        <circle cx="120" cy="104" r="86" className="fill-teal-700" />
        <circle cx="120" cy="96" r="86" className="fill-white" />
        <circle cx="120" cy="96" r="78" className="fill-navy-900" />
        <g clipPath={`url(#${id}-disc)`}>
          <path d="M40 142 Q80 134 120 142 T200 142 V186 H40 Z" className="fill-certificate-seabed" />
        </g>
        <circle cx="120" cy="96" r="72" fill="none" className="stroke-certificate-gold" strokeWidth="1.6" />
        <circle cx="120" cy="96" r="49" fill="none" className="stroke-teal-500" strokeWidth="1.6" />
        <text fontSize="13" textAnchor="middle" className="fill-certificate-gold font-brand font-bold">
          <textPath href={`#${id}-arc`} startOffset="50%" textLength="168" lengthAdjust="spacing">
            CERTIFIED FISH SPOTTER
          </textPath>
        </text>
        <circle cx="57" cy="100" r="3" className="fill-certificate-gold" />
        <circle cx="183" cy="100" r="3" className="fill-certificate-gold" />

        {/* Ribbon: tails tucked behind, then the band. */}
        {tail("left")}
        {tail("right")}
        <path d={RIBBON.band} className="fill-navy-900" />
        <path d={RIBBON.highlight} className="fill-certificate-seabed" />
        {[RIBBON.stitchTop, RIBBON.stitchBottom].map((d) => (
          <path
            key={d}
            d={d}
            fill="none"
            className="stroke-certificate-gold"
            strokeWidth="1"
            strokeDasharray="3 2.4"
            opacity="0.8"
          />
        ))}
        <text fontSize="17" textAnchor="middle" className="fill-certificate-gold font-brand font-bold">
          <textPath href={`#${id}-baseline`} startOffset="50%" textLength="80" lengthAdjust="spacing">
            {`No. ${no}`}
          </textPath>
        </text>
        {/* Diamonds 58 either side of centre, tilted to the ribbon's slope there. */}
        <path d="M0 -4.2 L4.2 0 L0 4.2 L-4.2 0 Z" transform="translate(62 172.74) rotate(10.27)" className="fill-certificate-gold" />
        <path d="M0 -4.2 L4.2 0 L0 4.2 L-4.2 0 Z" transform="translate(178 172.74) rotate(-10.27)" className="fill-certificate-gold" />
      </svg>
      <SealSilhouette scientificName={scientificName} />
    </div>
  );
}

export function CertificateCard({
  number,
  scientificName,
  awardedAt,
}: {
  number: number;
  scientificName: string;
  awardedAt: Date;
}) {
  const no = formatCertificateNumber(number);
  const species = CATALOGUE[scientificName];
  const common = species?.commonName ?? scientificName;
  const awarded = awardedAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return (
    <section
      className="pebl-surface shrink-0 overflow-hidden rounded-card"
      aria-labelledby="certificate-heading"
    >
      <div className="flex flex-col sm:flex-row">
        <div className="relative overflow-hidden bg-teal-500 px-6 py-5 sm:w-72 sm:shrink-0">
          <MarinePattern className="text-teal-600/30" />
          <CertificateSeal
            number={number}
            scientificName={scientificName}
            className="relative mx-auto w-56 max-w-full"
          />
        </div>
        <div className="flex flex-col justify-center p-6">
          <h2 id="certificate-heading" className="pebl-eyebrow">
            Certificate No. {no}
          </h2>
          <p className="mt-2 font-brand text-h3 text-navy-900">
            {species ? (
              <Link href={`/species/${speciesSlug(scientificName)}`} className="hover:text-teal-700">
                {common}
              </Link>
            ) : (
              common
            )}
          </p>
          <p className="text-sm italic text-navy-600">{scientificName}</p>
          <p className="mt-3 text-sm leading-6 text-navy-900/70">
            Certified fish spotter number {number}. Every certificate carries its own species.
          </p>
          <p className="mt-1 text-xs text-navy-900/55">Awarded {awarded}</p>
        </div>
      </div>
    </section>
  );
}
