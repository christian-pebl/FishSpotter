/**
 * The geometry of the "How big it is" strip: where the animal's silhouette and
 * the adult hand (or person) sit, all in centimetres, so the two are drawn at
 * one true scale.
 *
 * The silhouettes are the same PhyloPic and PEBL outlines the Spot It gates
 * use. Each is a drawing of the whole animal, but a source measures one part
 * of it: a crab across its shell, a squid along its mantle, a jellyfish across
 * its bell. So every silhouette carries a calibration saying where that part
 * lies in the drawing (`span`, in fractions of the drawing's viewBox), and the
 * layout scales the drawing until that part is exactly the sourced size. The
 * legs, arms and tentacles then follow the artist's proportions.
 *
 * Calibration is a property of the DRAWING, not a claim about the animal: it
 * was read off each SVG on a 10% grid (Dec 2026), and `crop` is the outline's
 * tight bounding box, with the seabed line some of the PEBL fish stand on cut
 * away. Two are approximate and say so below (the hermit crab and the
 * cormorant), because their drawings do not show the measured part head on.
 */

/** Adult hand outline, 12 x 19 cm: wrist at the bottom, fingers up. */
export const HAND = {
  widthCm: 12,
  heightCm: 19,
  path: [
    "M2.2 19",
    "C1.6 16.6 0.9 14.4 0.6 12",
    "L0.25 6.3",
    "A0.95 0.95 0 0 1 2.15 6.15",
    "L2.35 9.2",
    "L2.45 2.9",
    "A1 1 0 0 1 4.45 2.85",
    "L4.5 8.7",
    "L4.6 1.75",
    "A1.02 1.02 0 0 1 6.64 1.8",
    "L6.6 8.7",
    "L6.75 2.9",
    "A0.98 0.98 0 0 1 8.7 3.05",
    "L8.55 10.8",
    "C9.2 9.9 9.9 8.6 10.3 7.9",
    "A1 1 0 0 1 12 8.9",
    "C11.2 10.9 10.2 12.9 9.4 14.6",
    "C8.9 16.2 8.6 17.6 8.4 19",
  ].join(" "),
} as const;

/** Adult person outline, 50 x 170 cm, arms by the sides. */
export const PERSON = {
  widthCm: 50,
  heightCm: 170,
  head: { cx: 25, cy: 12.5, r: 11.5 },
  path: [
    "M19 24.5 L31 24.5",
    "C40 26 45 29 46 36",
    "L48.5 88",
    "C48.6 91 45.4 91.3 45 88.5",
    "L41.5 45",
    "L40.5 92",
    "L37 167",
    "C37 169.5 29.5 169.5 29.5 167",
    "L26.5 100",
    "Q25 97.5 23.5 100",
    "L20.5 167",
    "C20.5 169.5 13 169.5 13 167",
    "L9.5 92",
    "L8.5 45",
    "L5 88.5",
    "C4.6 91.3 1.4 91 1.5 88",
    "L4 36",
    "C5 29 10 26 19 24.5 Z",
  ].join(" "),
} as const;

type Point = readonly [number, number];

export type SilhouetteCalibration = {
  /** The SVG's viewBox width and height. */
  viewBox: readonly [number, number];
  /** Tight box around the animal, as viewBox fractions [x0, y0, x1, y1]. */
  crop: readonly [number, number, number, number];
  /**
   * The measured part, from one end to the other, as viewBox fractions. The
   * drawing is scaled so the distance between these points is the figure.
   */
  span: readonly [Point, Point];
  /** True when the span is only part of the animal, so the strip marks it. */
  part: boolean;
  /**
   * Turn the drawing a quarter turn anticlockwise. For outlines drawn
   * standing on end (cuttlefish, squid) that swim lying flat: upright, a
   * cuttlefish with its tentacles out stands three hands tall and leaves the
   * hand a speck at the bottom of a narrow strip.
   */
  rotate?: boolean;
};

/** Span helpers: the whole width or height of the crop, through its middle. */
function across(crop: SilhouetteCalibration["crop"]): readonly [Point, Point] {
  const y = (crop[1] + crop[3]) / 2;
  return [
    [crop[0], y],
    [crop[2], y],
  ];
}
function tall(crop: SilhouetteCalibration["crop"]): readonly [Point, Point] {
  const x = (crop[0] + crop[2]) / 2;
  return [
    [x, crop[1]],
    [x, crop[3]],
  ];
}
function whole(
  viewBox: readonly [number, number],
  crop: SilhouetteCalibration["crop"],
  axis: "x" | "y",
): SilhouetteCalibration {
  return { viewBox, crop, span: axis === "x" ? across(crop) : tall(crop), part: false };
}
function part(
  viewBox: readonly [number, number],
  crop: SilhouetteCalibration["crop"],
  span: readonly [Point, Point],
): SilhouetteCalibration {
  return { viewBox, crop, span, part: true };
}

const FULL = [0, 0, 1, 1] as const;

/** Keyed by the silhouette's public path, as `silhouetteSrcFor` returns it. */
export const SILHOUETTE_CALIBRATION: Record<string, SilhouetteCalibration> = {
  // Fish, seals: nose to tail is the whole outline.
  "/silhouettes/forms/cod-like.svg": whole([64, 44], [0.11, 0.113, 0.984, 0.783], "x"),
  "/silhouettes/forms/wrasse.svg": whole([68, 44], [0.009, 0.082, 0.988, 0.841], "x"),
  "/silhouettes/forms/long-skinny.svg": whole([72, 40], [0.097, 0.338, 0.958, 0.694], "x"),
  "/silhouettes/forms/silver-shoaler.svg": whole([64, 40], [0.063, 0.229, 0.966, 0.771], "x"),
  "/silhouettes/forms/shark.svg": whole([64, 40], [0.047, 0.163, 0.984, 0.798], "x"),
  // These three stand on a seabed line; the crop stops above it.
  "/silhouettes/forms/bottom-sitter.svg": whole([64, 40], [0.124, 0.4, 0.879, 0.85], "x"),
  "/silhouettes/forms/bottom-other.svg": whole([64, 40], [0.102, 0.126, 0.898, 0.808], "x"),
  "/silhouettes/flatfish.svg": whole([64, 34], [0.078, 0.427, 0.949, 0.825], "x"),
  "/silhouettes/forms/seal.svg": whole([1536, 665], FULL, "x"),
  // Standing cormorant: body length is bill tip to tail tip, which in this
  // upright pose runs corner to corner. Approximate: the neck is curved.
  "/silhouettes/forms/bird.svg": {
    viewBox: [1346, 1536],
    crop: FULL,
    span: [
      [0, 0.07],
      [0.995, 0.93],
    ],
    part: false,
  },

  // Crabs: across or along the shell, legs extra.
  "/silhouettes/forms/broad-carapace.svg": part([1536, 1015], FULL, [
    [0.073, 0.32],
    [0.9, 0.32],
  ]),
  "/silhouettes/forms/swimming.svg": part([1536, 1121], FULL, [
    [0.25, 0.5],
    [0.83, 0.5],
  ]),
  // Long-legged spider crab, seen from the side: the shell is the hump.
  "/silhouettes/forms/spider.svg": part([1536, 1116], FULL, [
    [0.48, 0.2],
    [0.66, 0.2],
  ]),
  // Spider crab seen from above: the pear-shaped shell, rostrum to rear.
  "/silhouettes/crab.svg": part([1536, 900], [0, 0, 1, 0.998], [
    [0.5, 0.45],
    [0.5, 0.98],
  ]),
  // Hermit crab, head on, in a borrowed shell. The shell's length cannot be
  // seen from the front, so the span is the crab's front, claw to claw, which
  // in Pagurus is about as wide as the shell is long. Approximate.
  "/silhouettes/forms/hermit.svg": part([1536, 926], FULL, [
    [0.33, 0.8],
    [0.72, 0.8],
  ]),

  // Cephalopods: the mantle, arms and tentacles extra.
  "/silhouettes/forms/cuttlefish.svg": {
    ...part([560, 1536], [0.001, 0, 0.999, 1], [
      [0.5, 0.565],
      [0.5, 0.995],
    ]),
    rotate: true,
  },
  "/silhouettes/forms/squid.svg": {
    ...part([736, 1536], FULL, [
      [0.865, 0.005],
      [0.44, 0.41],
    ]),
    rotate: true,
  },
  "/silhouettes/forms/bobtail.svg": part([1536, 1356], FULL, [
    [0, 0.3],
    [0.45, 0.3],
  ]),
  "/silhouettes/forms/octopus.svg": part([2466, 2608], FULL, [
    [0.2, 0],
    [0.25, 0.32],
  ]),

  // Starfish: arm tip to arm tip is the whole width.
  "/silhouettes/forms/short-stubby.svg": whole([48, 46], [0.105, 0.088, 0.895, 0.874], "x"),
  "/silhouettes/forms/long-spiny.svg": whole([1401, 1536], FULL, "x"),
  "/silhouettes/forms/long-smooth.svg": whole([1536, 1474], FULL, "x"),
  // Brittlestar: the central disc.
  "/silhouettes/forms/thin-whippy.svg": part([1136, 1536], FULL, [
    [0.26, 0.48],
    [0.58, 0.48],
  ]),

  // Gastropods.
  "/silhouettes/forms/flat-cone.svg": whole([52, 34], [0.077, 0.235, 0.923, 0.898], "x"),
  "/silhouettes/forms/pointed-cone.svg": whole([44, 52], [0.182, 0.077, 0.818, 0.962], "y"),
  "/silhouettes/forms/rounded-squat.svg": whole([1536, 1304], FULL, "y"),

  // Jellyfish: across the bell, tentacles extra.
  "/silhouettes/forms/saucer.svg": part([44, 40], [0.091, 0.112, 0.909, 0.993], [
    [0.094, 0.3],
    [0.906, 0.3],
  ]),
  "/silhouettes/forms/trailing-mass.svg": part([48, 58], [0.146, 0.086, 0.854, 0.96], [
    [0.146, 0.25],
    [0.854, 0.25],
  ]),
  "/silhouettes/forms/frilly-arms.svg": part([767, 1536], FULL, [
    [0, 0.2],
    [0.92, 0.2],
  ]),
  // Comb jelly: the body, top to bottom, not the trailing tentacles.
  "/silhouettes/forms/comb-jelly.svg": part([376, 872], [0.017, 0.007, 0.994, 0.993], [
    [0.5, 0.007],
    [0.5, 0.225],
  ]),

  // Urchins. The round-urchin icon is a sun: its spines reach out to more
  // than twice the shell's width, where a real edible urchin's are short. So
  // the crop keeps the shell and only the bases of the spines, and the shell
  // is what is scaled to the figure.
  "/silhouettes/forms/round-spiny.svg": {
    viewBox: [48, 48],
    crop: [0.27, 0.27, 0.73, 0.73],
    span: [
      [0.3, 0.5],
      [0.7, 0.5],
    ],
    part: false,
  },
  "/silhouettes/forms/heart-shaped.svg": whole([1442, 1536], [0.001, 0.003, 0.998, 0.997], "y"),
};

/**
 * Drawing choices that differ from the Spot It rule, with the reason.
 *
 * Majoidea stands in for the UK spider crabs and is measured as its
 * representative, the great spider crab. The gates' spider silhouette is the
 * Japanese spider crab, whose legs are several times its shell; drawn at the
 * great spider crab's 10 cm shell it would sprawl across most of a metre.
 */
export const SILHOUETTE_OVERRIDES: Record<string, string> = {
  Majoidea: "/silhouettes/crab.svg",
};

/**
 * The lengths a scale bar may take. A round number reads at a glance; "10 cm"
 * is a ruler, "13.7 cm" is a puzzle.
 */
export const SCALE_STEPS_CM = [1, 2, 5, 10, 20, 50, 100, 200, 500] as const;

/** The longest share of the strip a scale bar may cover. */
export const SCALE_BAR_MAX_SHARE = 0.4;

/**
 * The longest round length that fits within `SCALE_BAR_MAX_SHARE` of the
 * strip. The bar is drawn in a band of its own under the ground line, never
 * across the animal, so it sits in the same place on every species.
 */
export function scaleBarCm(stripWidthCm: number): number {
  const limit = stripWidthCm * SCALE_BAR_MAX_SHARE;
  let best: number = SCALE_STEPS_CM[0];
  for (const step of SCALE_STEPS_CM) if (step <= limit) best = step;
  return best;
}

export type StripLayout = {
  /** The whole strip, in cm. */
  widthCm: number;
  heightCm: number;
  /** Where everything stands. */
  baselineCm: number;
  /** The box the animal occupies in the strip, in cm, after any turn. */
  animal: { leftCm: number; topCm: number; widthCm: number; heightCm: number };
  /**
   * The cropped drawing inside that box, in percent of the box. Equal to the
   * box unless the drawing is turned, when it is the unturned crop, centred,
   * to be rotated a quarter turn anticlockwise about its centre.
   */
  crop: { leftPct: number; topPct: number; widthPct: number; heightPct: number; rotate: boolean };
  /**
   * The silhouette's whole viewBox relative to the crop, in percent, so a CSS
   * mask sized and offset by these shows exactly the cropped animal.
   */
  mask: { widthPct: number; heightPct: number; leftPct: number; topPct: number };
  /**
   * The measured part, in strip cm, when it is only part of the animal. Not
   * drawn (a line across the animal hides it); kept so the tests can prove
   * each calibration puts the measured part at exactly the sourced figure.
   */
  measured: { x1: number; y1: number; x2: number; y2: number } | null;
  /** A round-length scale bar, as a share of the strip's width. */
  scaleBar: { lengthCm: number; widthPct: number };
  reference: { kind: "hand" | "person"; leftCm: number; topCm: number; widthCm: number; heightCm: number };
};

export function layoutStrip(
  calibration: SilhouetteCalibration,
  drawnCm: number,
  reference: "hand" | "person",
): StripLayout {
  const [vbW, vbH] = calibration.viewBox;
  const [[sx1, sy1], [sx2, sy2]] = calibration.span;
  const spanVb = Math.hypot((sx2 - sx1) * vbW, (sy2 - sy1) * vbH);
  const cmPerVb = drawnCm / spanVb;

  const [cx0, cy0, cx1, cy1] = calibration.crop;
  // The crop as drawn, then as it sits in the strip.
  const cw = (cx1 - cx0) * vbW * cmPerVb;
  const ch = (cy1 - cy0) * vbH * cmPerVb;
  const rotate = calibration.rotate === true;
  const boxW = rotate ? ch : cw;
  const boxH = rotate ? cw : ch;

  const ref = reference === "person" ? PERSON : HAND;
  const tallest = Math.max(boxH, ref.heightCm);
  const gap = ref.heightCm * 0.14;
  const headroom = tallest * 0.04;
  const footroom = tallest * 0.04;
  const heightCm = headroom + tallest + footroom;
  const baselineCm = headroom + tallest;
  const widthCm = boxW + gap + ref.widthCm;

  const animal = { leftCm: 0, topCm: baselineCm - boxH, widthCm: boxW, heightCm: boxH };

  // A point of the drawing (viewBox fractions) in strip cm. A quarter turn
  // anticlockwise takes the crop's (u, v) to (v, cw - u).
  const toStrip = (fx: number, fy: number) => {
    const u = (fx - cx0) * vbW * cmPerVb;
    const v = (fy - cy0) * vbH * cmPerVb;
    const [x, y] = rotate ? [v, cw - u] : [u, v];
    return { x: animal.leftCm + x, y: animal.topCm + y };
  };
  const a = toStrip(sx1, sy1);
  const b = toStrip(sx2, sy2);

  return {
    widthCm,
    heightCm,
    baselineCm,
    animal,
    crop: rotate
      ? {
          leftPct: ((boxW - cw) / 2 / boxW) * 100,
          topPct: ((boxH - ch) / 2 / boxH) * 100,
          widthPct: (cw / boxW) * 100,
          heightPct: (ch / boxH) * 100,
          rotate: true,
        }
      : { leftPct: 0, topPct: 0, widthPct: 100, heightPct: 100, rotate: false },
    mask: {
      widthPct: 100 / (cx1 - cx0),
      heightPct: 100 / (cy1 - cy0),
      leftPct: (-cx0 / (cx1 - cx0)) * 100,
      topPct: (-cy0 / (cy1 - cy0)) * 100,
    },
    measured: calibration.part ? { x1: a.x, y1: a.y, x2: b.x, y2: b.y } : null,
    scaleBar: { lengthCm: scaleBarCm(widthCm), widthPct: (scaleBarCm(widthCm) / widthCm) * 100 },
    reference: {
      kind: reference,
      leftCm: boxW + gap,
      topCm: baselineCm - ref.heightCm,
      widthCm: ref.widthCm,
      heightCm: ref.heightCm,
    },
  };
}
