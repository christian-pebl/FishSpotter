/**
 * New-clip notifications (2026-08-13).
 *
 * Built after the app's top spotter (73 of 73 clips answered) emailed to say
 * voting had "stopped working". Nothing was broken: they had cleared the feed,
 * and because FeedCard only renders the quiz when the viewer has no answer for
 * that clip, every card showed a reveal with no vote affordance and no
 * explanation. Two gaps, one root cause. The app had nothing to say to a
 * spotter who finishes, and no way to tell them when more footage lands.
 *
 * This module is the single definition of "a new clip" shared by all three
 * consumers (the in-app banner, the end-of-feed card, and the outbound cron),
 * so they can never disagree about the count.
 *
 * The load-bearing detail is `excludeBlockedSnippetsWhere()`. A clip can exist
 * in the DB but be hidden from every user-facing surface (TRDesk4's exclude
 * toggle, or the static blocklist). 24 of the 97 rows are hidden today. Counting
 * raw `Snippet.createdAt` without that filter promises footage the spotter will
 * never be shown, which is exactly the "you lied to me" bug an engagement email
 * can least afford.
 */

import type { PrismaClient } from "@prisma/client";
import { excludeBlockedSnippetsWhere } from "@/lib/snippet-blocklist";
import { shortSiteLabel } from "@/lib/site-label";

/** Sites named individually in the email before collapsing to "and N more". */
export const MAX_SITES_LISTED = 3;

export interface NewClipSummary {
  /** How many feed-visible clips landed since the watermark. */
  count: number;
  /** Distinct place names those clips came from, newest first, deduped. */
  sites: string[];
}

/**
 * Reduce a stored site to just its place name.
 *
 * `Snippet.site` holds a full location string ("Bideford Bay, North Devon, UK"),
 * which is right for the clip metadata panel and wrong for a comma-separated
 * list: joining three of them raw produced
 * "Freshwater West, Pembrokeshire, Wales, UK, Bideford Bay, North Devon, UK, ..."
 * where no reader can tell which commas separate sites and which separate
 * counties. The leading segment is the recognisable bit, so that is what the
 * email says.
 */
export function shortSiteName(site: string): string {
  // Farm first, then the place ("Câr-y-Môr · Ramsey Sound"), the same way every
  // other surface prints a location. See @/lib/site-label.
  return shortSiteLabel(site);
}

/**
 * Distinct place names from a set of clips, in the order given (callers pass
 * newest first). Shared by the summary helper and the cron so both label a
 * batch identically.
 */
export function collectSiteNames(clips: Array<{ site: string | null }>): string[] {
  // Deduped on the PLACE (the leading segment), so two spellings of one site
  // count once, while the name kept is the farm-first label of the first seen.
  const places = new Set<string>();
  const names: string[] = [];
  for (const c of clips) {
    const site = c.site ?? "";
    const place = site.split(",")[0]?.trim() ?? "";
    if (!place || places.has(place)) continue;
    places.add(place);
    names.push(shortSiteName(site));
  }
  return names;
}

/**
 * The watermark a spotter's "new since" count is measured from.
 *
 * Falls back to the account creation date when the stamp is null, so a
 * pre-existing user (every user, the day this ships) is not greeted with a
 * banner claiming the entire back catalogue is new. A brand-new account
 * likewise starts at zero rather than "73 new clips".
 */
export function newClipBaseline(user: {
  lastFeedSeenAt?: Date | null;
  createdAt: Date;
}): Date {
  return user.lastFeedSeenAt ?? user.createdAt;
}

/**
 * Answers less than this far apart belong to one visit. Two hours is long
 * enough to cover a spotter who pauses mid-session, and short enough that
 * the next morning is a new visit.
 */
export const VISIT_GAP_MS = 2 * 60 * 60 * 1000;

/**
 * When the spotter's PREVIOUS visit ended, read off their own answer times, or
 * null if this is their first visit (no answer before the current one).
 *
 * The current visit is the run of answers reaching back from `now` with no gap
 * longer than VISIT_GAP_MS; its answers are ignored, so answering a new clip
 * does not make every other new clip stop being new on the next reload. The
 * previous visit ended at the last answer before that run. Derived, not
 * stored: nothing new is written to the database.
 */
export function previousVisitEnd(
  answerTimes: readonly Date[],
  now: Date,
  gapMs: number = VISIT_GAP_MS,
): Date | null {
  const times = answerTimes
    .map((d) => d.getTime())
    .filter((t) => t <= now.getTime())
    .sort((a, b) => b - a);
  let edge = now.getTime();
  for (const t of times) {
    if (edge - t > gapMs) return new Date(t);
    edge = t;
  }
  return null;
}

export interface NewSinceLastVisit {
  /** Unanswered clips added after the previous visit ended: each gets the card marker. */
  newClipIds: Set<string>;
  /**
   * How many of those the "N new clips since your last visit" banner counts:
   * the same set, less any clip that landed before the spotter last dismissed
   * the banner (User.lastFeedSeenAt).
   */
  bannerCount: number;
}

/**
 * Which served clips are new to this spotter since their last visit.
 *
 * A first visit (no earlier answer) has nothing new, so a brand-new account is
 * never greeted with the whole back catalogue. Answered clips are never new,
 * whatever their age. Pure: the feed page passes the clips it is about to
 * serve, so the banner number always equals the number of marked cards.
 */
export function newSinceLastVisit(input: {
  clips: ReadonlyArray<{ id: string; createdAt: Date }>;
  answeredIds: ReadonlySet<string>;
  answerTimes: readonly Date[];
  user: { lastFeedSeenAt?: Date | null; createdAt: Date };
  now: Date;
}): NewSinceLastVisit {
  const lastVisit = previousVisitEnd(input.answerTimes, input.now);
  const newClipIds = new Set<string>();
  let bannerCount = 0;
  if (!lastVisit) return { newClipIds, bannerCount };
  const since = Math.max(lastVisit.getTime(), input.user.createdAt.getTime());
  const dismissedAt = input.user.lastFeedSeenAt?.getTime() ?? 0;
  for (const c of input.clips) {
    const added = c.createdAt.getTime();
    if (added <= since || input.answeredIds.has(c.id)) continue;
    newClipIds.add(c.id);
    if (added > dismissedAt) bannerCount++;
  }
  return { newClipIds, bannerCount };
}

/**
 * The feed with this spotter's new clips moved to the front, in the order the
 * feed already had them. A returning spotter lands on the footage that most
 * needs a third opinion: the 8 Dec 2026 review found 19 of the 22 clips added
 * in November still below the three spotters consensus needs. Returns `order`
 * itself when nothing is new.
 */
export function leadWithNewClips<T extends { id: string }>(
  order: T[],
  newClipIds: ReadonlySet<string>,
): T[] {
  if (newClipIds.size === 0) return order;
  const fresh: T[] = [];
  const rest: T[] = [];
  for (const s of order) (newClipIds.has(s.id) ? fresh : rest).push(s);
  return fresh.length === 0 ? order : [...fresh, ...rest];
}

/** Count the feed-visible clips added since `since`. */
export async function countNewClipsSince(
  prisma: PrismaClient,
  since: Date,
): Promise<number> {
  return prisma.snippet.count({
    where: { ...excludeBlockedSnippetsWhere(), createdAt: { gt: since } },
  });
}

/**
 * Count + name the sites of the feed-visible clips added since `since`.
 * Used by the outbound email, which is more compelling when it can say where
 * the footage is from rather than just how much of it there is.
 */
export async function summariseNewClipsSince(
  prisma: PrismaClient,
  since: Date,
): Promise<NewClipSummary> {
  const rows = await prisma.snippet.findMany({
    where: { ...excludeBlockedSnippetsWhere(), createdAt: { gt: since } },
    select: { site: true },
    orderBy: { createdAt: "desc" },
  });
  return { count: rows.length, sites: collectSiteNames(rows) };
}

/**
 * Human phrase for a set of sites: "Loch Sunart", "Loch Sunart and Bideford
 * Bay", "Loch Sunart, Bideford Bay and 3 more". Pure, so it is unit-tested
 * rather than eyeballed in a rendered email.
 */
export function describeSites(sites: string[], max: number = MAX_SITES_LISTED): string {
  const named = sites.slice(0, max);
  if (named.length === 0) return "";
  const remainder = sites.length - named.length;
  if (remainder > 0) {
    return `${named.join(", ")} and ${remainder} more`;
  }
  if (named.length === 1) return named[0];
  return `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}`;
}

/** "1 new clip" / "12 new clips". */
export function pluraliseClips(count: number): string {
  return `${count} new clip${count === 1 ? "" : "s"}`;
}
