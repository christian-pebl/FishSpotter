import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HAND, PERSON, SCALE_BAR_MAX_SHARE, SCALE_STEPS_CM, SILHOUETTE_CALIBRATION, layoutStrip, scaleBarCm } from "./strip-layout";
import { SPECIES_SIZES, drawnSize, referenceFor } from "./true-size";
import { trueSizeSilhouetteSrc } from "./true-size-payload";

const viewBoxOf = (src: string): [number, number] => {
  const svg = readFileSync(path.join(process.cwd(), "public", src), "utf8");
  const m = /viewBox="\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  if (!m) throw new Error(`no viewBox in ${src}`);
  return [Number(m[1]), Number(m[2])];
};

const close = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) < tol;

describe("silhouette calibration", () => {
  it("has a calibration for the outline of every species with a size", () => {
    const uncalibrated = Object.keys(SPECIES_SIZES)
      .map((sci) => [sci, trueSizeSilhouetteSrc(sci)] as const)
      .filter(([, src]) => !src || !SILHOUETTE_CALIBRATION[src]);
    expect(uncalibrated).toEqual([]);
  });

  it("matches each calibration to the drawing it was read from", () => {
    // The fractions mean nothing against a different viewBox, so a redrawn
    // outline fails here until it is calibrated again.
    for (const [src, cal] of Object.entries(SILHOUETTE_CALIBRATION)) {
      expect(viewBoxOf(src), src).toEqual([...cal.viewBox]);
    }
  });

  it("keeps every crop inside the drawing and every span inside its crop", () => {
    for (const [src, { crop, span }] of Object.entries(SILHOUETTE_CALIBRATION)) {
      const [x0, y0, x1, y1] = crop;
      expect(0 <= x0 && x0 < x1 && x1 <= 1 && 0 <= y0 && y0 < y1 && y1 <= 1, src).toBe(true);
      for (const [x, y] of span) {
        expect(x >= x0 - 1e-9 && x <= x1 + 1e-9 && y >= y0 - 1e-9 && y <= y1 + 1e-9, `${src} span`).toBe(true);
      }
    }
  });
});

describe("strip layout", () => {
  it("scales every outline so the measured part is exactly the figure, turned or not", () => {
    for (const [src, cal] of Object.entries(SILHOUETTE_CALIBRATION)) {
      for (const cm of [1.5, 25, 230]) {
        const { measured } = layoutStrip({ ...cal, part: true }, cm, cm > 60 ? "person" : "hand");
        expect(measured, src).not.toBeNull();
        const length = Math.hypot(measured!.x2 - measured!.x1, measured!.y2 - measured!.y1);
        expect(close(length, cm, 1e-6 * cm), `${src} at ${cm} cm drew ${length}`).toBe(true);
      }
    }
  });

  it("stands the animal and the hand or person on one baseline, side by side", () => {
    for (const [src, cal] of Object.entries(SILHOUETTE_CALIBRATION)) {
      for (const ref of ["hand", "person"] as const) {
        const l = layoutStrip(cal, 30, ref);
        expect(close(l.animal.topCm + l.animal.heightCm, l.baselineCm), src).toBe(true);
        expect(close(l.reference.topCm + l.reference.heightCm, l.baselineCm), src).toBe(true);
        expect(l.animal.topCm >= 0 && l.reference.topCm >= 0, src).toBe(true);
        expect(l.animal.leftCm + l.animal.widthCm < l.reference.leftCm, src).toBe(true);
        expect(close(l.reference.leftCm + l.reference.widthCm, l.widthCm), src).toBe(true);
        expect(l.baselineCm < l.heightCm, src).toBe(true);
      }
    }
  });

  it("draws the hand 19 cm long and the person 1.7 m tall", () => {
    const cal = SILHOUETTE_CALIBRATION["/silhouettes/forms/cod-like.svg"];
    expect(layoutStrip(cal, 25, "hand").reference.heightCm).toBe(19);
    expect(HAND.heightCm).toBe(19);
    expect(layoutStrip(cal, 100, "person").reference.heightCm).toBe(170);
    expect(PERSON.heightCm).toBe(170);
  });

  it("only marks the measured part when it is not the whole animal", () => {
    const fish = layoutStrip(SILHOUETTE_CALIBRATION["/silhouettes/forms/cod-like.svg"], 25, "hand");
    expect(fish.measured).toBeNull();
    const crab = layoutStrip(SILHOUETTE_CALIBRATION["/silhouettes/forms/broad-carapace.svg"], 15, "hand");
    expect(crab.measured).not.toBeNull();
  });

  it("gives every species a round scale bar that fits under its drawing", () => {
    for (const [sci, entry] of Object.entries(SPECIES_SIZES)) {
      const drawn = drawnSize(entry);
      const cal = SILHOUETTE_CALIBRATION[trueSizeSilhouetteSrc(sci) ?? ""];
      if (!drawn || !cal) continue;
      const { scaleBar, widthCm } = layoutStrip(cal, drawn.cm, referenceFor(drawn.cm));
      expect(SCALE_STEPS_CM, sci).toContain(scaleBar.lengthCm);
      expect(scaleBar.lengthCm, sci).toBeLessThanOrEqual(widthCm * SCALE_BAR_MAX_SHARE);
      expect(close(scaleBar.widthPct, (scaleBar.lengthCm / widthCm) * 100), sci).toBe(true);
    }
  });

  it("picks the longest round length within the share", () => {
    expect(scaleBarCm(20.7)).toBe(5);
    expect(scaleBarCm(54.7)).toBe(20);
    expect(scaleBarCm(303.8)).toBe(100);
    expect(scaleBarCm(1)).toBe(1);
  });

  it("lays a cuttlefish flat: its mantle, upright in the drawing, runs across the strip", () => {
    const l = layoutStrip(SILHOUETTE_CALIBRATION["/silhouettes/forms/cuttlefish.svg"], 27.5, "hand");
    expect(l.crop.rotate).toBe(true);
    expect(close(l.measured!.y1, l.measured!.y2)).toBe(true);
    expect(l.animal.widthCm).toBeGreaterThan(l.animal.heightCm);
    // The turned crop is the unturned drawing's shape, centred in its box.
    const cw = (l.crop.widthPct / 100) * l.animal.widthCm;
    const ch = (l.crop.heightPct / 100) * l.animal.heightCm;
    expect(close(cw, l.animal.heightCm, 1e-9) && close(ch, l.animal.widthCm, 1e-9)).toBe(true);
  });

  it("sizes the mask so the crop shows exactly the cropped part of the drawing", () => {
    const cal = SILHOUETTE_CALIBRATION["/silhouettes/forms/bottom-sitter.svg"];
    const { mask } = layoutStrip(cal, 6, "hand");
    const [x0, y0, x1, y1] = cal.crop;
    expect(close(mask.widthPct, 100 / (x1 - x0))).toBe(true);
    expect(close(-mask.leftPct / mask.widthPct, x0)).toBe(true);
    expect(close(-mask.topPct / mask.heightPct, y0)).toBe(true);
    expect(close((100 - mask.topPct) / mask.heightPct, y1)).toBe(true);
  });
});
