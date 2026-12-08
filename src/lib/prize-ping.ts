/**
 * The "you've won a prize" message a spotter sees once they pass the Pebble
 * target and have not yet claimed the guide (8 Dec 2026).
 *
 * Why it exists: a production pull on 8 Dec 2026 found three spotters over
 * 2,000 Pebbles. One was a guest PEBL had no way to write to, one had been
 * emailed twice with no reply, and nothing in the app had told either of them
 * what to do. Guests already got a save prompt at the moment an answer took
 * them over (GuestSavePrompt), but only then. Signed-up spotters got nothing
 * at all, and nobody heard about it on a return visit.
 *
 * The message says what the prize needs in the spotter's own case: their age,
 * an email address PEBL can reach them on, a parent or carer's OK for an
 * under-18, and any activity rule still unmet. PEBL then emails them, or their
 * parent or carer, for a postal address. The address itself is never asked in
 * the app.
 *
 * Built from `prizeClaimStatus`, the same checklist the prize card shows and
 * the claim route enforces, so the message can never promise what the card
 * would refuse. Pure: the route passes the status in, the tests pass fixtures.
 */
import { PRIZE_TARGET_PEBBLES } from "@/lib/prize";
import type { PrizeClaimStatus } from "@/lib/prize-requirements";
import { isMinor } from "@/lib/age";

export type PrizePingStepId = "age" | "account" | "parent" | "days" | "span";

export interface PrizePingStep {
  id: PrizePingStepId;
  met: boolean;
  label: string;
}

export interface PrizePing {
  /** Over the target and not yet claimed (or posted). */
  show: boolean;
  /** In display order: age, account, parent?, then any unmet activity rule. */
  steps: PrizePingStep[];
  /** Who PEBL will email to ask for the postal address. */
  contact: "you" | "parent";
}

export const NO_PRIZE_PING: PrizePing = { show: false, steps: [], contact: "you" };

export interface PrizePingInput {
  earned: number;
  /** A PebblePurchase row exists for the guide (claimed, or posted by staff). */
  claimed: boolean;
  ageBand: string | null;
  status: PrizeClaimStatus;
}

export function buildPrizePing(input: PrizePingInput): PrizePing {
  if (input.earned < PRIZE_TARGET_PEBBLES || input.claimed) return NO_PRIZE_PING;

  const byId = new Map(input.status.requirements.map((r) => [r.id, r]));
  const steps: PrizePingStep[] = [];

  // The checklist lists age only while it is unknown. The message always
  // names it, ticked once given, because it is one of the things we ask for.
  const age = byId.get("age");
  steps.push(
    age
      ? { id: "age", met: age.met, label: age.label }
      : { id: "age", met: true, label: "Age given" },
  );

  const account = byId.get("account");
  if (account) steps.push({ id: "account", met: account.met, label: account.label });

  const parent = byId.get("parent");
  if (parent) steps.push({ id: "parent", met: parent.met, label: parent.label });

  // The activity rules only appear while they still stand in the way.
  for (const id of ["days", "span"] as const) {
    const rule = byId.get(id);
    if (rule && !rule.met) steps.push({ id, met: false, label: rule.label });
  }

  return { show: true, steps, contact: isMinor(input.ageBand) ? "parent" : "you" };
}
