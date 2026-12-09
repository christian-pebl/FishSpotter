"use client";

/**
 * "2 of 5 spotted": a newcomer's progress toward a first goal (8 Dec 2026).
 *
 * Shown from the first card until the spotter's fifth ID, at the left of the
 * row under the header (src/lib/feed-notice-row.ts: the header's logo draws
 * over anything in its own band), and then for a few seconds as done. It holds
 * the left of that row, so a "New since last visit" marker steps down below
 * it; the picture controls on the right stay put. The feed page renders it only
 * for a signed-in spotter below the goal on an unfiltered feed, and the same
 * page leads that spotter's feed with the clearest settled clips
 * (src/lib/easy-start.ts), so the goal is one they can reach.
 *
 * The count is the server's at render plus every Pebble award since: an award
 * with `earned > 0` is a first ID on a clip (a re-guess earns nothing), and it
 * fires on submit, so the chip moves while the reveal is still up. The larger
 * of that sum and a newer server count wins, so a refresh can never count an
 * ID twice or drop one.
 *
 * Static on purpose: the dots fill and the chip appears and goes without
 * motion, so there is nothing for reduced motion to switch off.
 */

import { useEffect, useState } from "react";
import { onPebbles } from "@/lib/pebble-bus";
import { FEED_NOTICE_TOP, useHoldNoticeRow } from "@/lib/feed-notice-row";

/** How long the finished chip stays up before it goes. */
export const FIRST_GOAL_DONE_MS = 6000;

/** The chip's height (about 29 px) and the gap below it. */
const CHIP_ROW = "2.25rem";

export interface FirstGoalProgressProps {
  /** IDs the spotter had made when the server rendered the page. */
  initialCount: number;
  goal: number;
  /** Hidden while something else holds the top of the feed (the new-clips banner). */
  hidden?: boolean;
}

export function FirstGoalProgress({ initialCount, goal, hidden = false }: FirstGoalProgressProps) {
  const [base] = useState(initialCount);
  const [earned, setEarned] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(
    () =>
      onPebbles((detail) => {
        if (detail.earned > 0) setEarned((n) => n + 1);
      }),
    [],
  );

  const count = Math.max(initialCount, base + earned);
  const done = count >= goal;

  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setFinished(true), FIRST_GOAL_DONE_MS);
    return () => window.clearTimeout(t);
  }, [done]);

  // Reached before this page loaded: nothing to show.
  const visible = !(base >= goal || finished || hidden);
  useHoldNoticeRow(visible, CHIP_ROW, "left");
  if (!visible) return null;

  const shown = Math.min(count, goal);
  return (
    <div
      className="pointer-events-none absolute z-20"
      style={{
        // Inside the clip, also when a docked panel pushes the clip right.
        top: FEED_NOTICE_TOP,
        left: "calc(var(--gate-left, 0px) + 0.75rem)",
      }}
    >
      <div
        role="status"
        className={
          done
            ? "flex items-center gap-2 rounded-full bg-teal-600 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-eyebrow text-white shadow-menu"
            : "flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-eyebrow text-white backdrop-blur-sm"
        }
      >
        {done ? (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path
              d="M2.5 6.2l2.3 2.3 4.7-5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          // Filled against hollow, so progress reads without relying on colour.
          <span className="flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: goal }, (_, i) => (
              <span
                key={i}
                className={
                  i < shown
                    ? "h-2 w-2 rounded-full bg-white"
                    : "h-2 w-2 rounded-full border border-white/60"
                }
              />
            ))}
          </span>
        )}
        <span>{done ? `First ${goal} spotted` : `${shown} of ${goal} spotted`}</span>
      </div>
    </div>
  );
}
