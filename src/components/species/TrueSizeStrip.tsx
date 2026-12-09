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
 */

import { SourceCite } from "@/components/species/SourceCite";
import type { ClaimPayload, SourcePayload } from "@/lib/references/payload";
import type { TrueSizePayload } from "@/lib/species-size/true-size-payload";
import { HAND, PERSON, SILHOUETTE_CALIBRATION, layoutStrip, type StripLayout } from "@/lib/species-size/strip-layout";
import { describeDrawing, describeSize, drawnSize, referenceFor, sizeClaimKey } from "@/lib/species-size/true-size";

/** The tallest the drawing gets, so a long animal does not fill the screen. */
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

function Drawing({ layout, src, label }: { layout: StripLayout; src: string; label: string }) {
  const { widthCm: W, heightCm: H, animal, crop, mask, measured, reference } = layout;
  const maskUrl = `url(${src})`;
  // End ticks on the measured line, square to it, a fixed share of the strip.
  const tick = (() => {
    if (!measured) return null;
    const dx = measured.x2 - measured.x1;
    const dy = measured.y2 - measured.y1;
    const len = Math.hypot(dx, dy) || 1;
    const half = H * 0.035;
    return { nx: (-dy / len) * half, ny: (dx / len) * half };
  })();

  return (
    <div
      role="img"
      aria-label={label}
      className="relative mx-auto"
      style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, ${((MAX_HEIGHT_REM * W) / H).toFixed(2)}rem)` }}
    >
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
        {measured && tick && (
          <g
            className="text-navy-900"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          >
            <line x1={measured.x1} y1={measured.y1} x2={measured.x2} y2={measured.y2} vectorEffect="non-scaling-stroke" />
            {[
              [measured.x1, measured.y1],
              [measured.x2, measured.y2],
            ].map(([x, y]) => (
              <line
                key={`${x},${y}`}
                x1={x - tick.nx}
                y1={y - tick.ny}
                x2={x + tick.nx}
                y2={y + tick.ny}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        )}
      </svg>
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
          <p className="mt-2 text-[11px] leading-snug text-navy-900/55">
            {drawing}
            {layout.measured ? " The dark line marks the part measured." : ""}
          </p>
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
