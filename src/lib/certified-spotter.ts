/**
 * "Certified fish spotter": the badge for a spotter whose identifications the
 * crowd keeps arriving at on its own.
 *
 * Nothing is stored. The badge is decided from two things that already exist:
 *
 *   species learned  the spotter's UnlockedSpecies rows. A row is written only
 *                    when a clip settles on a catalogue species and the spotter
 *                    was in the winning camp (src/lib/consensus.ts), so this is
 *                    already "species you have named right", not "species you
 *                    have guessed".
 *   agreement        of the settled clips the spotter called, the share where
 *                    they named the community's leader. Counted from Answer
 *                    with the same groupPendingAnswers / pickLeaderGroup pair
 *                    the rescore cron pays on.
 *
 * Agreement is measured INDEPENDENTLY: for each of the spotter's answers the
 * clip is re-settled without that answer. On a clip that settled at exactly
 * three spotters, the spotter's own answer is one of the three that made the
 * leader, so plain agreement partly measures agreeing with yourself. Leaving
 * the answer out fixes that, and it also means three accounts naming the same
 * thing cannot certify one another: without any one of them, the other two are
 * below the threshold and the clip does not count. A clip that only settles
 * with the spotter's help counts neither for nor against them.
 *
 * Measured against production on 8 Dec 2026, independent agreement ran about
 * five points below plain agreement for the most active spotters.
 *
 * The thresholds are a PROPOSAL awaiting Christian's sign-off (see the PR).
 *
 * Pure leaf apart from the consensus helpers, unit tested in
 * certified-spotter.test.ts.
 */

import { groupPendingAnswers, pickLeaderGroup } from "@/lib/consensus";
import { normalizeForMatch } from "@/lib/normalize-answer";

export const CERTIFIED_RULES = {
  /** Catalogue species learned (UnlockedSpecies rows). */
  minSpecies: 10,
  /** Settled clips the spotter called, counted independently. */
  minSettledCalls: 20,
  /** Share of those calls that named the leader, 0..1. */
  minAgreement: 0.65,
} as const;

export type CertifiedRules = {
  minSpecies: number;
  minSettledCalls: number;
  minAgreement: number;
};

/** One answer, as much of it as the consensus helpers need. */
export interface CallRow {
  id: string;
  userId: string;
  snippetId: string;
  chosenOption: string;
}

export interface IndependentCalls {
  /** Clips that settle even without this spotter's answer. */
  settled: number;
  /** Of those, the ones where the spotter named the leader. */
  agreed: number;
}

/**
 * The spotter's calls on clips the crowd settled without them.
 *
 * `answersBySnippet` must hold every answer on every clip the spotter called
 * (the rest of the crowd is what the clip is re-settled on).
 */
export function independentCalls(
  answersBySnippet: ReadonlyMap<string, readonly CallRow[]>,
  userId: string,
): IndependentCalls {
  let settled = 0;
  let agreed = 0;
  for (const answers of answersBySnippet.values()) {
    const mine = answers.find((a) => a.userId === userId);
    if (!mine) continue;
    const others = answers.filter((a) => a.userId !== userId);
    const leader = pickLeaderGroup(groupPendingAnswers(others.map((a) => ({ ...a }))));
    if (!leader) continue;
    settled++;
    if (normalizeForMatch(mine.chosenOption) === leader.normalisedName) agreed++;
  }
  return { settled, agreed };
}

export type CertifiedStepId = "species" | "calls" | "agreement";

export interface CertifiedStep {
  id: CertifiedStepId;
  label: string;
  met: boolean;
  /** "7 of 10", "16 of 20", "61% (needs 65%)". */
  progress: string;
}

export interface CertifiedStatus {
  certified: boolean;
  steps: CertifiedStep[];
  /** Independent agreement as 0..1, or null before any settled call. */
  agreementRate: number | null;
}

export function certifiedStatus(
  input: { speciesLearned: number; calls: IndependentCalls },
  rules: CertifiedRules = CERTIFIED_RULES,
): CertifiedStatus {
  const { speciesLearned, calls } = input;
  const rate = calls.settled > 0 ? calls.agreed / calls.settled : null;
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  const species: CertifiedStep = {
    id: "species",
    label: `Learn ${rules.minSpecies} species`,
    met: speciesLearned >= rules.minSpecies,
    progress: `${Math.min(speciesLearned, rules.minSpecies)} of ${rules.minSpecies}`,
  };
  const settledCalls: CertifiedStep = {
    id: "calls",
    label: `Call ${rules.minSettledCalls} clips the community settles`,
    met: calls.settled >= rules.minSettledCalls,
    progress: `${Math.min(calls.settled, rules.minSettledCalls)} of ${rules.minSettledCalls}`,
  };
  // The rate is judged only once there are enough calls for it to mean
  // something; before that it is "not yet", never a failing grade.
  const enough = settledCalls.met;
  const agreement: CertifiedStep = {
    id: "agreement",
    label: `Agree with the community on ${pct(rules.minAgreement)} of them`,
    met: enough && rate !== null && rate >= rules.minAgreement,
    progress: enough && rate !== null ? pct(rate) : `After ${rules.minSettledCalls} calls`,
  };

  const steps = [species, settledCalls, agreement];
  return {
    certified: steps.every((s) => s.met),
    steps,
    agreementRate: rate,
  };
}
