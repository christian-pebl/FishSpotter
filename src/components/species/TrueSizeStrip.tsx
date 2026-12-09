/**
 * "How big it is": the animal's outline drawn at its real size beside an adult
 * hand (or, for anything over 60 cm, an adult person), at one scale, with the
 * sourced figures written underneath.
 *
 * A photo cannot do this. Every reference photo is cropped to fill its frame,
 * so a goby and a conger look the same size, and a beginner watching a clip has
 * nothing to judge a fish against. The strip is a drawing on purpose, and it
 * never touches the photos: a hand drawn onto a photograph would claim a scale
 * the photographer never measured.
 *
 * Every number here is one the payload handed over evidenced, so the strip
 * shows only what a read passage states. The geometry is pure
 * (`layoutStrip`); this component only places it.
 *
 * The scale bar sits in one place on every species: a band of its own under
 * the ground line, at the left, below a stage of fixed height. Nothing is
 * drawn across the animal, which a line over a crab's shell or a jellyfish's
 * bell used to hide.
 */

import { SourceCite } from "@/components/species/SourceCite";
import type { ClaimPayload, SourcePayload } from "@/lib/references/payload";
import type { TrueSizePayload } from "@/lib/species-size/true-size-payload";
import { HAND, PERSON, SILHOUETTE_CALIBRATION, layoutStrip, type StripLayout } from "@/lib/species-size/strip-layout";
import {
  describeDrawing,
  describeSize,
  drawnSize,
  formatLength,
  referenceFor,
  sizeClaimKey,
} from "@/lib/species-size/true-size";

/**
 * The height of the stage the drawing stands in, and so the tallest it gets.
 * Fixed, so the scale bar under it lands in the same place on every species.
 */
const MAX_HEIGHT_REM = 10;

const pct = (n: number) => `${n}%`;

/**
 * One citation for the sentence when both figures rest on the same sources,
 * so "about 25 cm long, up to 42 cm" carries one marker, not two identical
 * ones a comma apart.
 */
function sameSources(a: ClaimPayload, b: ClaimPayload): boolean {
  return a.sourceIds.length === b.sourceIds.length && a.sourceIds.every((id) => b.sourceIds.includes(id));
}

function mergeClaims(a: ClaimPayload, b: ClaimPayload): ClaimPayload {
  const seen = new Set<string>();
  const support = [...a.support, ...b.support].filter((sp) => {
    const k = `${sp.sourceId} :: ${sp.locator} :: ${sp.quote ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return {
    sourceIds: a.sourceIds,
    support,
    evidenced: a.evidenced && b.evidenced,
    conflict: a.conflict ?? b.conflict,
  };
}

function ScaleBar({ lengthCm, widthPct }: StripLayout["scaleBar"]) {
  const label = formatLength(lengthCm);
  return (
    <div className="mt-2 flex items-center gap-2" role="img" aria-label={`Scale bar: ${label}`}>
      <div
        aria-hidden="true"
        className="relative h-2.5 shrink-0 border-x-2 border-navy-900"
        style={{ width: pct(widthPct) }}
      >
        <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-navy-900" />
      </div>
      <span aria-hidden="true" className="text-xs leading-none text-navy-900/70">
        {label}
      </span>
    </div>
  );
}

function Drawing({ layout, src, label }: { layout: StripLayout; src: string; label: string }) {
  const { widthCm: W, heightCm: H, animal, crop, mask, reference, scaleBar } = layout;
  const maskUrl = `url(${src})`;

  return (
    <div style={{ width: `min(100%, ${((MAX_HEIGHT_REM * W) / H).toFixed(2)}rem)` }}>
      {/* The drawing stands on the floor of a stage of fixed height. */}
      <div className="flex items-end" style={{ height: `${MAX_HEIGHT_REM}rem` }}>
        <div role="img" aria-label={label} className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
          <div
            className="absolute text-teal-500"
            style={{
              left: pct((animal.leftCm / W) * 100),
              top: pct((animal.topCm / H) * 100),
              width: pct((animal.widthCm / W) * 100),
              height: pct((animal.heightCm / H) * 100),
            }}
          >
            <div
              className="absolute overflow-hidden"
              style={{
                left: pct(crop.leftPct),
                top: pct(crop.topPct),
                width: pct(crop.widthPct),
                height: pct(crop.heightPct),
                transform: crop.rotate ? "rotate(-90deg)" : undefined,
              }}
            >
              <div
                className="absolute bg-current"
                style={{
                  left: pct(mask.leftPct),
                  top: pct(mask.topPct),
                  width: pct(mask.widthPct),
                  height: pct(mask.heightPct),
                  WebkitMaskImage: maskUrl,
                  maskImage: maskUrl,
                  WebkitMaskSize: "100% 100%",
                  maskSize: "100% 100%",
                  WebkitMaskRepeat: "no-repeat",
                  maskRepeat: "no-repeat",
                }}
              />
            </div>
          </div>

          <svg
            className="absolute inset-0 h-full w-full overflow-visible"
            viewBox={`0 0 ${W} ${H}`}
            aria-hidden="true"
            focusable="false"
          >
            <line
              x1={0}
              x2={W}
              y1={layout.baselineCm}
              y2={layout.baselineCm}
              className="text-navy-900/20"
              stroke="currentColor"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <g
              className="text-teal-600"
              transform={`translate(${reference.leftCm} ${reference.topCm})`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              {reference.kind === "person" ? (
                <>
                  <circle cx={PERSON.head.cx} cy={PERSON.head.cy} r={PERSON.head.r} vectorEffect="non-scaling-stroke" />
                  <path d={PERSON.path} vectorEffect="non-scaling-stroke" />
                </>
              ) : (
                <path d={HAND.path} vectorEffect="non-scaling-stroke" />
              )}
            </g>
          </svg>
        </div>
      </div>
      <ScaleBar {...scaleBar} />
    </div>
  );
}

export function TrueSizeStrip({
  commonName,
  trueSize,
  claims,
  order,
  allSources,
}: {
  commonName: string;
  trueSize: TrueSizePayload;
  claims: Record<string, ClaimPayload>;
  order: string[];
  allSources: SourcePayload[];
}) {
  const { figures, silhouette } = trueSize;
  const drawn = drawnSize(figures);
  const calibration = SILHOUETTE_CALIBRATION[silhouette.src];
  if (!drawn || !calibration) return null;

  const layout = layoutStrip(calibration, drawn.cm, referenceFor(drawn.cm));
  const words = describeSize(figures);
  const drawing = describeDrawing(figures, commonName) ?? "";

  const typicalClaim = figures.typical ? claims[sizeClaimKey.typical()] : undefined;
  const maxClaim = figures.max ? claims[sizeClaimKey.max()] : undefined;
  const merged = typicalClaim && maxClaim && sameSources(typicalClaim, maxClaim);
  const cite = (claim: ClaimPayload | undefined) =>
    claim ? <SourceCite claim={claim} order={order} allSources={allSources} /> : null;

  return (
    <section className="pebl-surface rounded-card p-4">
      <h2 className="mb-3 font-brand-heading text-h3 text-navy-900">How big it is</h2>
      <figure>
        <Drawing layout={layout} src={silhouette.src} label={drawing} />
        <figcaption className="mt-3">
          <p className="text-sm leading-snug text-navy-900">
            {words.typical}
            {!merged && cite(typicalClaim)}
            {words.max}
            {merged ? cite(mergeClaims(typicalClaim, maxClaim)) : cite(maxClaim)}
          </p>
          {words.measureNote && <p className="mt-1 text-xs leading-snug text-navy-900/70">{words.measureNote}</p>}
          {figures.representative && (
            <p className="mt-1 text-xs leading-snug text-navy-900/70">
              These figures are for the {figures.representative.commonName} (
              <i>{figures.representative.scientificName}</i>), which stands in for the group here.
            </p>
          )}
          <p className="mt-2 text-[11px] leading-snug text-navy-900/55">{drawing}</p>
          {silhouette.credit && (
            <p className="mt-1 text-[11px] leading-snug text-navy-900/45">
              Outline by {silhouette.credit.author}, {silhouette.credit.licence}, via{" "}
              <a
                href={silhouette.credit.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-navy-900/30 underline-offset-2 hover:text-navy-900"
              >
                PhyloPic
              </a>
              .
            </p>
          )}
        </figcaption>
      </figure>
    </section>
  );
}
