/**
 * Does a recorded size figure say what its source fragment says?
 *
 * Shared by `npm run refs:size` (which may only mark a figure as supported when
 * this holds) and the test suite (which fails when it does not), so the gate
 * that writes the trust flag and the gate that checks it are the same code.
 */

import { readSizes, type SizeReading } from "./read-size";
import type { MaxSize, TypicalSize } from "./true-size";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

export function figureMatchesReading(role: "typical" | "max", figure: TypicalSize | MaxSize): boolean {
  return readSizes(figure.stated).some((r) => matches(role, figure, r));
}

function matches(role: "typical" | "max", figure: TypicalSize | MaxSize, r: SizeReading): boolean {
  if (r.role !== role) return false;
  if ((r.lengthType ?? null) !== (figure.lengthType ?? null)) return false;
  if (r.role === "max") return close(r.cm, (figure as MaxSize).cm);
  const t = figure as TypicalSize;
  if (r.role !== "typical" || r.form !== t.form) return false;
  if (r.form === "range" && t.form === "range") return close(r.fromCm, t.fromCm) && close(r.toCm, t.toCm);
  if (r.form !== "range" && t.form !== "range") return close(r.cm, t.cm);
  return false;
}
