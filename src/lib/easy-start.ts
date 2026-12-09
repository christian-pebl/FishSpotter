/**
 * A newcomer's first five clips: the ones the crowd agrees on most (8 Dec 2026).
 *
 * The analytics review that day found the first visit is where spotters are
 * lost: 44 made a single ID and never came back, 108 left after four or fewer,
 * and on day one the median spotter viewed 22 clips and answered 4. The feed
 * already skews a newcomer toward easy clips (`orderFeed` with readiness 0, see
 * src/lib/difficulty.ts), but that is a soft weighted draw on `difficultyScore`,
 * which is seeded from apparent ORGANISM SIZE, not from how hard people find a
 * clip. About 30% of a newcomer's opening cards could still be medium or hard.
 *
 * Agreement is the measured version of "easy": a clip where nearly everyone who
 * looked named the same catalogue species (moon jelly, 25 of 25) is one a
 * beginner can get right. So until a spotter has made EASY_START_GOAL IDs, the
 * front of their feed is the clearest settled clips, one per species, chosen
 * from data on every render, never from a list of ids.
 *
 * Anti-herding is untouched. Which clips come first says nothing about what is
 * in them, and the community histogram still stays hidden until the spotter
 * has answered (GET /api/snippets/[id]/stats).
 *
 * Pure: the database half is src/lib/easy-start-pool.ts.
 */

import type { AliasEntry } from "@/lib/answer-matching";
import { scientificFromLocalName } from "@/lib/answer-matching";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import { CONSENSUS_THRESHOLD_USERS } from "@/lib/pebbles";
import { hashStringToSeed, mulberry32, shuffle } from "@/lib/shuffle";
import { leadingCamp, tallyCamps, type SpeciesTallyRow } from "@/lib/snippet-species";

/** The first goal: this many IDs, and this many easy clips to lead with. */
export const EASY_START_GOAL = 5;

/** A clip qualifies only if at least this share of its spotters agree. */
export const EASY_MIN_LEADER_SHARE = 0.75;

/**
 * How many of the clearest species the five are drawn from. A little wider
 * than the goal so newcomers do not all answer the same five clips.
 */
export const EASY_START_POOL = 8;

/** One settled, high-agreement clip. Plain data, so it can be cached as JSON. */
export interface EasyClip {
  snippetId: string;
  /** The catalogue species the crowd settled on. */
  scientificName: string;
  /** Distinct spotters in the leading camp. */
  leaderSpotters: number;
  /** Distinct spotters on the clip. */
  spotters: number;
  /**
   * Lower bound of the 95% Wilson interval on the leader's share. Ranks 25 of
   * 25 above 3 of 3: both are unanimous, but only one is strong evidence.
   */
  confidence: number;
}

/** Lower bound of the 95% Wilson score interval for `k` successes in `n`. */
export function wilsonLowerBound(k: number, n: number, z = 1.96): number {
  if (n <= 0) return 0;
  const p = k / n;
  const z2 = z * z;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return Math.max(0, (centre - margin) / (1 + z2 / n));
}

/**
 * Every clip that has settled on a catalogue species with strong agreement,
 * clearest first. Leader and grouping key are the ones consensus pays on
 * (`tallyCamps`, `leadingCamp`), so "settled" here means what it means there.
 */
export function easyClips(
  rows: SpeciesTallyRow[],
  aliases: AliasEntry[],
  threshold: number = CONSENSUS_THRESHOLD_USERS,
): EasyClip[] {
  const out: EasyClip[] = [];
  for (const [snippetId, camps] of tallyCamps(rows)) {
    const leader = leadingCamp(camps);
    if (!leader || leader[1] < threshold) continue;
    let spotters = 0;
    for (const n of camps.values()) spotters += n;
    if (leader[1] / spotters < EASY_MIN_LEADER_SHARE) continue;
    // A shape word ("flatfish") settles a clip without naming an animal, and a
    // name outside the catalogue has no guide to learn from. Neither is a win
    // a beginner can be shown, so neither leads.
    const scientificName = scientificFromLocalName(leader[0], aliases);
    if (!scientificName || !CATALOGUE[scientificName]) continue;
    out.push({
      snippetId,
      scientificName,
      leaderSpotters: leader[1],
      spotters,
      confidence: wilsonLowerBound(leader[1], spotters),
    });
  }
  return out.sort(byConfidence);
}

function byConfidence(a: EasyClip, b: EasyClip): number {
  return b.confidence - a.confidence || a.snippetId.localeCompare(b.snippetId);
}

/**
 * The easy start for one spotter: snippet ids in the order to lead with.
 *
 * One clip per species (its clearest), so five wins are five different animals
 * rather than five moon jellies. The first EASY_START_GOAL are drawn by `seed`
 * from the EASY_START_POOL clearest species and then put clearest first; the
 * rest of the pool follows as spares, for a spotter who has already answered
 * some of the five. `clips` must be sorted clearest first, as `easyClips`
 * returns them. Same seed, same order.
 */
export function pickEasyStart(clips: readonly EasyClip[], seed: string): string[] {
  const bestPerSpecies: EasyClip[] = [];
  const seen = new Set<string>();
  for (const clip of clips) {
    if (seen.has(clip.scientificName)) continue;
    seen.add(clip.scientificName);
    bestPerSpecies.push(clip);
  }
  const pool = bestPerSpecies.slice(0, EASY_START_POOL);
  const drawn = shuffle(pool, mulberry32(hashStringToSeed(`easy-start:${seed}`)));
  const chosen = drawn.slice(0, EASY_START_GOAL).sort(byConfidence);
  const spares = drawn.slice(EASY_START_GOAL).sort(byConfidence);
  return [...chosen, ...spares].map((c) => c.snippetId);
}

/**
 * `order` with up to (EASY_START_GOAL - answeredCount) of the easy picks the
 * spotter has not answered moved to the front, in pick order. Everything else
 * keeps its place. Returns `order` itself once the goal is met, or when no
 * pick is in this feed.
 */
export function leadWithEasyStart<T extends { id: string }>(
  order: T[],
  picks: readonly string[],
  answeredIds: ReadonlySet<string>,
): T[] {
  const remaining = EASY_START_GOAL - answeredIds.size;
  if (remaining <= 0 || picks.length === 0) return order;
  const byId = new Map(order.map((s) => [s.id, s]));
  const lead: T[] = [];
  for (const id of picks) {
    if (lead.length >= remaining) break;
    const clip = byId.get(id);
    if (clip && !answeredIds.has(id)) lead.push(clip);
  }
  if (lead.length === 0) return order;
  const leading = new Set(lead.map((s) => s.id));
  return [...lead, ...order.filter((s) => !leading.has(s.id))];
}
