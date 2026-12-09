"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useModalFocus } from "@/lib/useModalFocus";
import { onPebbles } from "@/lib/pebble-bus";
import { GUEST_PRIZE_DISMISS_KEY } from "@/lib/guest";
import { isAgeKnown } from "@/lib/age";
import { AGE_DECLARED_EVENT, type AgeDeclaredDetail } from "@/lib/age-events";
import { PRIZE_TARGET_PEBBLES, hasReachedPrizeTarget } from "@/lib/prize";
import type { PrizePing } from "@/lib/prize-ping";
import { StatusMark } from "@/components/StatusMark";

/**
 * "Congratulations, you've won a prize": shown on the feed to a spotter over
 * the Pebble target who has not claimed the guide (src/lib/prize-ping.ts says
 * why and what it lists). Each spotter gets it once, ever: POST /api/me/prize
 * stamps it as delivered. It opens on arrival, or at the moment an answer
 * takes a signed-up spotter over the target; the tab key below only saves a
 * request per page once it has been asked. A guest who
 * crosses mid-visit gets GuestSavePrompt's prize version instead, and the two
 * share one "seen this tab" key, so a guest is told once, not twice.
 *
 * The message only explains. Every step's action (age, email, a parent's OK)
 * lives on the prize card at /pebbles, which the button opens. A spotter with
 * nothing left to do is just told we'll email them, with no link: the card
 * still shows the self-serve Claim rules, which staff no longer wait for.
 *
 * It waits for the age question (AgeCheck), which comes before anything else
 * and sits above every other overlay: no second dialog under it, and once the
 * age is saved the session refreshes and the message opens with the age ticked.
 * An under-13 answer opens AgeCheck's own follow-up, so the message waits for
 * the next feed page rather than stacking under that.
 */

export const PRIZE_PING_SEEN_KEY = "fishspotter:prizePingSeen";

function seen(isGuest: boolean): boolean {
  try {
    if (sessionStorage.getItem(PRIZE_PING_SEEN_KEY) === "1") return true;
    return isGuest && sessionStorage.getItem(GUEST_PRIZE_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen(isGuest: boolean) {
  try {
    sessionStorage.setItem(PRIZE_PING_SEEN_KEY, "1");
    if (isGuest) sessionStorage.setItem(GUEST_PRIZE_DISMISS_KEY, "1");
  } catch {
    /* ignore */
  }
}

const TARGET_LABEL = `${PRIZE_TARGET_PEBBLES.toLocaleString("en-GB")} Pebbles`;

const PRIMARY =
  "pebl-button-primary inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-6 py-3 text-sm font-semibold shadow-glow transition-shadow hover:shadow-glow-strong";

export function PrizeWonNotice() {
  const { data: session, status } = useSession();
  const user = session?.user as { isGuest?: boolean; ageBand?: string } | undefined;
  const isGuest = !!user?.isGuest;
  const ageKnown = isAgeKnown(user?.ageBand);
  const [ping, setPing] = useState<PrizePing | null>(null);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const checking = useRef(false);
  const heldForAgeFollowUp = useRef(false);

  useEffect(() => {
    const onAge = (e: Event) => {
      if ((e as CustomEvent<AgeDeclaredDetail>).detail?.ageBand === "under_13") heldForAgeFollowUp.current = true;
    };
    window.addEventListener(AGE_DECLARED_EVENT, onAge);
    return () => window.removeEventListener(AGE_DECLARED_EVENT, onAge);
  }, []);

  const check = useCallback(async () => {
    if (!ageKnown || heldForAgeFollowUp.current || checking.current || seen(isGuest)) return;
    checking.current = true;
    try {
      const res = await fetch("/api/me/prize", { method: "POST", cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as PrizePing;
      if (!body.show) return;
      markSeen(isGuest);
      setPing(body);
      setOpen(true);
    } catch {
      /* a failed check just means no message this time */
    } finally {
      checking.current = false;
    }
  }, [isGuest, ageKnown]);

  // On arrival, or once the age question is answered.
  useEffect(() => {
    if (status === "authenticated") void check();
  }, [status, check]);

  // At the crossing, for a signed-up spotter. The answer that crosses carries
  // the new total; the one before it was under the target.
  useEffect(() => {
    if (isGuest) return;
    return onPebbles((d) => {
      if (hasReachedPrizeTarget(d.total) && d.total - d.earned < PRIZE_TARGET_PEBBLES) void check();
    });
  }, [isGuest, check]);

  const close = useCallback(() => setOpen(false), []);
  useModalFocus(open, dialogRef, close);

  if (!open || !ping) return null;

  const forParent = ping.contact === "parent";
  const allDone = ping.steps.every((s) => s.met);
  const weEmail = forParent
    ? "we'll email your parent or carer to ask for a postal address, and post the book."
    : "we'll email you to ask for a postal address, and post the book.";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/60 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prize-won-title"
    >
      <div ref={dialogRef} className="pebl-surface w-full max-w-sm rounded-card p-6 shadow-panel">
        <p className="pebl-eyebrow text-xs">{TARGET_LABEL}</p>
        <h2 id="prize-won-title" className="mt-1 font-brand-heading text-2xl font-bold text-navy-900">
          Congratulations, you&apos;ve won a prize
        </h2>
        <p className="mt-1.5 text-sm text-navy-900/70">
          You&apos;ve earned the Seasearch guide to the marine life of Britain and Ireland.
          {allDone ? " You've given us everything we need:" : " To claim it, we need:"}
        </p>
        <ul className="mt-3 space-y-2" aria-label="What the prize needs">
          {ping.steps.map((s) => (
            <li key={s.id} className="flex items-start gap-2 text-sm text-navy-900">
              <span className="mt-0.5">
                <StatusMark met={s.met} />
              </span>
              <span className={s.met ? "text-navy-900/60" : undefined}>
                {s.label}
                <span className="sr-only">{s.met ? " (done)" : " (still to do)"}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-navy-900/70">
          {allDone ? `Next, ${weEmail}` : `Then ${weEmail}`}
        </p>
        {allDone ? (
          <button type="button" onClick={close} className={`${PRIMARY} mt-4`}>
            Got it
          </button>
        ) : (
          <>
            <Link href="/pebbles" onClick={close} className={`${PRIMARY} mt-4`}>
              Claim my prize
            </Link>
            <button
              type="button"
              onClick={close}
              className="mt-2 min-h-[44px] w-full text-xs text-navy-900/60 underline underline-offset-2 hover:text-navy-900"
            >
              Close
            </button>
          </>
        )}
      </div>
    </div>
  );
}
