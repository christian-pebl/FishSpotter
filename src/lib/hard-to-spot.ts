/**
 * Hard-to-spot clips wait for experienced spotters (9 Dec 2026).
 *
 * Christian, 9 Dec 2026: the clips people watch but rarely answer "are a bit
 * harder to spot", so they belong at the back of the queue, for experienced
 * spotters, and should not be shown very early. The 8 Dec analytics review
 * found them (implementation/2026-12-08/analytics-review.md, section 4): a
 * typical clip is answered by about half the people who watch it, these by
 * one in ten.
 *
 * "Hard to spot" is measured, never a hand-kept list of ids: a clip watched by
 * at least `minViewers` distinct viewers, of whom at most `maxAnswerRate`
 * answered. Viewers come from clip_view events, which only consenting visitors
 * send, while answers count every spotter. So the rate reads HIGH, and the test
 * errs towards leaving a clip in the normal mix. On production on 9 Dec 2026
 * the rule picked 4 of 165 live clips (median rate 0.47 across the 138 clips
 * with 15 or more viewers). A clip leaves the set by itself once enough people
 * answer it.
 *
 * Until a spotter has made `PRO_MIN_ANSWERS` IDs (31 of 248 spotters on
 * 9 Dec 2026), these clips go to the back of their unanswered clips. They are
 * never removed: someone who answers everything else still reaches them, so the
 * end-of-feed card ("that is all N clips") stays true. From that point on the
 * feed orders them like any other clip.
 *
 * Anti-herding is untouched: where a clip sits in the queue says nothing about
 * what is in it.
 *
 * Pure (no Prisma, no Next). The database half is src/lib/hard-to-spot-pool.ts.
 */

export const HARD_TO_SPOT_RULES = {
  /** Distinct viewers a clip needs before its answer rate means anything. */
  minViewers: 15,
  /** At or below this share of viewers answering, a clip counts as hard to spot. */
  maxAnswerRate: 0.15,
} as const;

export type HardToSpotRules = { minViewers: number; maxAnswerRate: number };

/** IDs a spotter makes before the feed stops holding hard-to-spot clips back. */
export const PRO_MIN_ANSWERS = 20;

/** One clip's viewing tally. */
export interface ClipViewTally {
  snippetId: string;
  /** Distinct viewers who opened the clip (consented clip_view events). */
  viewers: number;
  /** Answers on the clip, from every spotter. */
  answers: number;
}

/** The clips that count as hard to spot under `rules`. */
export function hardToSpotIds(
  tallies: readonly ClipViewTally[],
  rules: HardToSpotRules = HARD_TO_SPOT_RULES,
): Set<string> {
  const ids = new Set<string>();
  for (const t of tallies) {
    if (t.viewers < rules.minViewers) continue;
    if (t.answers / t.viewers <= rules.maxAnswerRate) ids.add(t.snippetId);
  }
  return ids;
}

/** Whether the feed should stop holding hard-to-spot clips back. */
export function isExperiencedSpotter(answeredCount: number): boolean {
  return answeredCount >= PRO_MIN_ANSWERS;
}

/**
 * The feed with its unanswered hard-to-spot clips moved behind every other
 * unanswered clip, and ahead of the answered ones. Everything else keeps the
 * order it had. Returns `order` itself when there is nothing to move.
 */
export function holdBackHardToSpot<T extends { id: string }>(
  order: T[],
  hardIds: ReadonlySet<string>,
  answeredIds: ReadonlySet<string>,
): T[] {
  if (hardIds.size === 0) return order;
  const open: T[] = [];
  const held: T[] = [];
  const answered: T[] = [];
  for (const s of order) {
    if (answeredIds.has(s.id)) answered.push(s);
    else if (hardIds.has(s.id)) held.push(s);
    else open.push(s);
  }
  return held.length === 0 ? order : [...open, ...held, ...answered];
}
