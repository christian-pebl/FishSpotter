/**
 * When to ask a spotter for the new-clip alert (8 Dec 2026).
 *
 * The analytics review that day found 1 account opted in, and the only places
 * to opt in were account settings and the end-of-feed card, which almost
 * nobody reaches. So the feed now asks once, at a win: a First Sighting (the
 * spotter was first on a clip, which is exactly what the alert helps them do
 * again), or their fifth ID. Who may be asked at all is decided on the server
 * (feed/page.tsx): a real account with a verified address, aged 13 or over,
 * not already on the list. This module only says WHEN.
 *
 * Asked once per account per device, whatever the answer, so it never nags.
 * Account settings and the end-of-feed card keep their own switch.
 *
 * Pure apart from the two storage helpers, which swallow storage errors.
 */

/** Fired by the quiz hook after every saved ID, for anyone listening. */
export const ID_SAVED_EVENT = "fishspotter:id-saved";

export interface IdSavedDetail {
  /** The spotter's total IDs, this one included (from POST /api/answers). */
  answerCount: number;
  /** True when this ID was the clip's first. */
  firstSighting: boolean;
}

/** The ID count that counts as a win on its own. */
export const NEW_CLIPS_PROMPT_AT_IDS = 5;

/** Wait this long after the ID before opening, so the reveal and Pebbles land first. */
export const NEW_CLIPS_PROMPT_DELAY_MS = 1800;

export type PromptMoment = "first-sighting" | "milestone";

/** Which win this ID is, or null if it is not one worth asking at. */
export function promptMoment(detail: IdSavedDetail): PromptMoment | null {
  if (detail.firstSighting) return "first-sighting";
  if (detail.answerCount >= NEW_CLIPS_PROMPT_AT_IDS) return "milestone";
  return null;
}

export function promptStorageKey(userId: string): string {
  return `fishspotter:newClipsPromptShown:${userId}`;
}

export function promptAlreadyShown(userId: string): boolean {
  try {
    return localStorage.getItem(promptStorageKey(userId)) !== null;
  } catch {
    // No storage (private mode, blocked): treat as shown, so a spotter we
    // cannot remember asking is never asked on every ID.
    return true;
  }
}

export function markPromptShown(userId: string, now: Date = new Date()): void {
  try {
    localStorage.setItem(promptStorageKey(userId), now.toISOString());
  } catch {
    /* ignore */
  }
}
