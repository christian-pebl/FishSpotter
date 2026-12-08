"use client";

/**
 * The row of feed notices under the /feed header (8 Dec 2026).
 *
 * On /feed the header is a transparent overlay (Header.tsx) whose 44 px menu
 * button, logo and Pebble bag end 56 px below the safe area, and it sits at
 * z-40 over the clip. A notice drawn in that band shows the logo through it:
 * the "N new clips" banner and the "2 of 5 spotted" chip both did, which a
 * check of the live feed at 375 px found the day they shipped together.
 *
 * So the notices take the first row UNDER the header instead, and the clip's
 * own top overlays (the "New since last visit" marker on the left, the picture
 * controls on the right) step down below whichever notice holds their side.
 * A notice says how much of the row it holds through a custom property on the
 * document element, the same channel the split screen uses for --gate-left, so
 * a card reads it in pure CSS with no listener and no re-render.
 *
 * The banner spans the row and holds both sides. The chip sits on the left and
 * holds only that side, so the picture controls stay put beside it.
 */

import { useLayoutEffect } from "react";

/** Top of the first row under the header's buttons. */
export const FEED_NOTICE_TOP = "calc(env(safe-area-inset-top, 0px) + 3.75rem)";

/** How much of the left / right of the row a notice holds, on <html>. */
export const NOTICE_LEFT_VAR = "--fs-notice-left";
export const NOTICE_RIGHT_VAR = "--fs-notice-right";

export type NoticeSides = "left" | "both";

/** `top` for an overlay that belongs under the header and under any notice on its side. */
export function belowNotices(side: "left" | "right"): string {
  const held = side === "left" ? NOTICE_LEFT_VAR : NOTICE_RIGHT_VAR;
  return `calc(${FEED_NOTICE_TOP} + var(${held}, 0px))`;
}

/**
 * While `active`, hold `height` of the notice row (the notice's own height plus
 * the gap below it) on the given sides. Set before paint, so an overlay never
 * draws one frame under a notice that has just appeared.
 */
export function useHoldNoticeRow(active: boolean, height: string, sides: NoticeSides): void {
  useLayoutEffect(() => {
    if (!active) return;
    const style = document.documentElement.style;
    const vars = sides === "both" ? [NOTICE_LEFT_VAR, NOTICE_RIGHT_VAR] : [NOTICE_LEFT_VAR];
    for (const v of vars) style.setProperty(v, height);
    return () => {
      for (const v of vars) style.removeProperty(v);
    };
  }, [active, height, sides]);
}
