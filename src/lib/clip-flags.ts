/**
 * Private flags to PEBL, for spotters who cannot comment.
 *
 * Public comments are closed to guests, under-13s and accounts not yet asked
 * their age (`canPost` in src/lib/comments.ts, unchanged). Those spotters still
 * notice the same things: the animal is not in the list, the clip is too murky
 * to call, the trail sits on the wrong animal. A flag lets them say so to PEBL
 * and nobody else.
 *
 * What makes it safe for a child to send:
 *
 *   - A fixed reason code is the whole message. There is no free text, so
 *     nothing personal can be typed into it.
 *   - The stored row has no userId. A flag says "someone thinks this clip's
 *     trail is wrong", never who. The route reads the session only to check
 *     the sender may flag and has answered the clip, then forgets it.
 *   - It is never shown to another spotter. It lands in /admin/comments.
 *
 * The reasons are the comment reasons that route to a PEBL tool and need no
 * words to act on, so a flag and a comment carrying the same reason are
 * triaged the same way.
 *
 * Pure leaf (no Prisma, no React), unit tested in clip-flags.test.ts.
 */

import { canPostComments } from "@/lib/age";
import { REASON_LABELS, type ReasonCode } from "@/lib/comments";

export const FLAG_REASONS = [
  "not-listed",
  "unclear",
  "wrong-track",
  "life-stage",
] as const satisfies readonly ReasonCode[];
export type FlagReason = (typeof FLAG_REASONS)[number];

/** The same labels the comment composer uses, so the vocabulary is shared. */
export const FLAG_LABELS: Record<FlagReason, string> = {
  "not-listed": REASON_LABELS["not-listed"],
  unclear: REASON_LABELS.unclear,
  "wrong-track": REASON_LABELS["wrong-track"],
  "life-stage": REASON_LABELS["life-stage"],
};

export const FLAG_STATUSES = ["new", "resolved", "dismissed"] as const;
export type FlagStatus = (typeof FLAG_STATUSES)[number];

/**
 * Whether a spotter is offered the private flag: exactly those `canPost`
 * turns away for who they are (no age yet, under 13, or a guest), never those
 * it turns away for what they did (not answered yet, at the per-clip cap).
 * Anyone who may comment says it in a comment instead.
 */
export function offersPrivateFlag(state: {
  isGuest: boolean;
  ageBand: string | null | undefined;
}): boolean {
  return state.isGuest || !canPostComments(state.ageBand);
}

/** Triage: a new flag is resolved or dismissed once, and that is final. */
export function canTransitionFlag(from: FlagStatus, to: FlagStatus): boolean {
  return from === "new" && (to === "resolved" || to === "dismissed");
}

export interface FlagGroup {
  snippetId: string;
  reason: FlagReason;
  count: number;
  latest: Date;
}

/**
 * Open flags grouped by clip and reason, busiest first: five spotters saying a
 * clip's trail is wrong is one job, not five.
 */
export function groupFlags(
  rows: ReadonlyArray<{ snippetId: string; reason: string; createdAt: Date }>,
): FlagGroup[] {
  const groups = new Map<string, FlagGroup>();
  for (const r of rows) {
    if (!(FLAG_REASONS as readonly string[]).includes(r.reason)) continue;
    const key = `${r.snippetId}:${r.reason}`;
    const g = groups.get(key);
    if (g) {
      g.count++;
      if (r.createdAt > g.latest) g.latest = r.createdAt;
    } else {
      groups.set(key, {
        snippetId: r.snippetId,
        reason: r.reason as FlagReason,
        count: 1,
        latest: r.createdAt,
      });
    }
  }
  return [...groups.values()].sort(
    (a, b) => b.count - a.count || b.latest.getTime() - a.latest.getTime(),
  );
}
