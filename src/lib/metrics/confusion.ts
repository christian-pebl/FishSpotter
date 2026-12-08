/**
 * Which names spotters give INSTEAD of a clip's anchor name, ranked. The pure
 * half of `scripts/confusion-matrix.ts`, kept here so it is unit-tested.
 *
 * Two anchors, and they mean different things:
 *
 *   - "leader" (the default): the clip's community leader, picked by
 *     `pickLeaderGroup`, the same rule the consensus cron pays Pebbles on (most
 *     distinct spotters on one name, once CONSENSUS_THRESHOLD_USERS agree).
 *     Every other answer on that clip lost to the leader. Clips with a blank
 *     `staffAnswer` count like any other, because the leader does not depend on
 *     one. A pair here is disagreement with the crowd, not a proven error.
 *
 *   - "reference": the clip's `staffAnswer`, judged with the same alias-aware
 *     matcher the app uses. Only references that name a catalogue species
 *     count. A coarse reference ("Fish", "Crab", "Scooter") is skipped,
 *     because naming the species under a type word is not a miss.
 *
 * Neither reads `Answer.isCorrect`. Since the Pebbles model that column means
 * "matched the community leader at the last cron run", and it is null on
 * clips nobody has settled, so reading it would silently mix the two views.
 */
import {
  matchWithAliases,
  scientificFromLocalName,
  type AliasEntry,
} from "@/lib/answer-matching";
import { groupPendingAnswers, pickLeaderGroup } from "@/lib/consensus";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import { normalizeForMatch } from "@/lib/normalize-answer";

export type ConfusionView = "leader" | "reference";

export interface ClipAnswers {
  snippetId: string;
  staffAnswer: string | null;
  answers: Array<{ id: string; userId: string; chosenOption: string }>;
}

export interface ConfusionPair {
  /** Normalised key of the anchor (the leader, or the reference). */
  anchorKey: string;
  guessKey: string;
  /** Most common raw spelling seen for each key. */
  anchorLabel: string;
  guessLabel: string;
  /** Answers giving this guess against this anchor. */
  count: number;
  /** Distinct clips the pair occurs on. */
  clips: number;
}

export interface ConfusionResult {
  view: ConfusionView;
  /** Clips that had an anchor and were counted. */
  clipsCounted: number;
  /** Of those, clips whose staffAnswer is blank (only ever non-zero in the leader view). */
  clipsCountedWithBlankReference: number;
  /** Clips left out, by reason. */
  clipsSkipped: {
    /** Leader view: no name has CONSENSUS_THRESHOLD_USERS spotters yet. */
    noLeader: number;
    /** Reference view: staffAnswer is blank. */
    blankReference: number;
    /** Reference view: staffAnswer is a type word, not a catalogue species. */
    coarseReference: number;
  };
  /** Answers on counted clips that agree with the anchor. */
  answersAgreeing: number;
  /** Answers on counted clips that name something else (the sum of every pair's count). */
  answersDisagreeing: number;
  /** Sorted by count, most frequent first. */
  pairs: ConfusionPair[];
}

type LabelStore = Map<string, Map<string, number>>;

function bumpLabel(store: LabelStore, key: string, raw: string) {
  const inner = store.get(key) ?? new Map<string, number>();
  inner.set(raw, (inner.get(raw) ?? 0) + 1);
  store.set(key, inner);
}

function topLabel(store: LabelStore, key: string): string {
  const inner = store.get(key);
  if (!inner) return key;
  return [...inner.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

/**
 * One alias entry per canonical name. `matchWithAliases` stops at the FIRST
 * entry naming the reference, so with the catalogue's entries listed before
 * the editorial ones (as the app lists them) an editorial synonym such as
 * "pollock" is never consulted. Merging first lets the reference view accept
 * every synonym the alias table knows.
 */
export function mergeAliasEntries(entries: AliasEntry[]): AliasEntry[] {
  const byCanonical = new Map<string, AliasEntry>();
  for (const e of entries) {
    const key = normalizeForMatch(e.canonical);
    const existing = byCanonical.get(key);
    if (existing) existing.aliases = [...new Set([...existing.aliases, ...e.aliases])];
    else byCanonical.set(key, { canonical: e.canonical, aliases: [...e.aliases] });
  }
  return [...byCanonical.values()];
}

export function buildConfusion(
  clips: ClipAnswers[],
  view: ConfusionView,
  rawAliases: AliasEntry[],
): ConfusionResult {
  const aliases = mergeAliasEntries(rawAliases);
  const labels: LabelStore = new Map();
  const pairCounts = new Map<string, { anchorKey: string; guessKey: string; count: number; clipIds: Set<string> }>();
  const result: ConfusionResult = {
    view,
    clipsCounted: 0,
    clipsCountedWithBlankReference: 0,
    clipsSkipped: { noLeader: 0, blankReference: 0, coarseReference: 0 },
    answersAgreeing: 0,
    answersDisagreeing: 0,
    pairs: [],
  };

  const addPair = (snippetId: string, anchorKey: string, guessKey: string) => {
    const key = `${anchorKey}\u0000${guessKey}`;
    const existing = pairCounts.get(key);
    if (existing) {
      existing.count += 1;
      existing.clipIds.add(snippetId);
    } else {
      pairCounts.set(key, { anchorKey, guessKey, count: 1, clipIds: new Set([snippetId]) });
    }
    result.answersDisagreeing += 1;
  };

  for (const clip of clips) {
    const reference = clip.staffAnswer?.trim() ? clip.staffAnswer.trim() : null;

    if (view === "leader") {
      const groups = groupPendingAnswers(
        clip.answers.map((a) => ({ ...a, snippetId: clip.snippetId })),
      );
      const leader = pickLeaderGroup(groups);
      if (!leader) {
        result.clipsSkipped.noLeader += 1;
        continue;
      }
      result.clipsCounted += 1;
      if (!reference) result.clipsCountedWithBlankReference += 1;
      for (const a of clip.answers) {
        const guessKey = normalizeForMatch(a.chosenOption);
        if (!guessKey) continue;
        bumpLabel(labels, guessKey, a.chosenOption.trim());
        if (guessKey === leader.normalisedName) result.answersAgreeing += 1;
        else addPair(clip.snippetId, leader.normalisedName, guessKey);
      }
      continue;
    }

    // Reference view.
    if (!reference) {
      result.clipsSkipped.blankReference += 1;
      continue;
    }
    const refSci = scientificFromLocalName(reference, aliases);
    if (!refSci || !CATALOGUE[refSci]) {
      result.clipsSkipped.coarseReference += 1;
      continue;
    }
    result.clipsCounted += 1;
    const anchorKey = normalizeForMatch(reference);
    bumpLabel(labels, anchorKey, reference);
    for (const a of clip.answers) {
      const guessKey = normalizeForMatch(a.chosenOption);
      if (!guessKey) continue;
      bumpLabel(labels, guessKey, a.chosenOption.trim());
      if (matchWithAliases(reference, a.chosenOption, aliases).isCorrect) {
        result.answersAgreeing += 1;
      } else {
        addPair(clip.snippetId, anchorKey, guessKey);
      }
    }
  }

  result.pairs = [...pairCounts.values()]
    .map((p) => ({
      anchorKey: p.anchorKey,
      guessKey: p.guessKey,
      anchorLabel: topLabel(labels, p.anchorKey),
      guessLabel: topLabel(labels, p.guessKey),
      count: p.count,
      clips: p.clipIds.size,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.anchorKey.localeCompare(b.anchorKey) ||
        a.guessKey.localeCompare(b.guessKey),
    );
  return result;
}

/** Per-anchor rollup: which anchors lose the most answers to something else. */
export function anchorRollup(
  pairs: ConfusionPair[],
): Array<{ anchorKey: string; label: string; total: number }> {
  const byAnchor = new Map<string, { anchorKey: string; label: string; total: number }>();
  for (const p of pairs) {
    const r = byAnchor.get(p.anchorKey) ?? { anchorKey: p.anchorKey, label: p.anchorLabel, total: 0 };
    r.total += p.count;
    byAnchor.set(p.anchorKey, r);
  }
  return [...byAnchor.values()].sort((a, b) => b.total - a.total || a.anchorKey.localeCompare(b.anchorKey));
}
