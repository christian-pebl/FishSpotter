"use client";

import { useSession } from "next-auth/react";
import { useState, useCallback, useEffect, useRef } from "react";
import { triggerCorrectConfetti } from "@/lib/confetti";
import { emitPebbles } from "@/lib/pebble-bus";
import { getMyAnswer, setMyAnswer as cacheMyAnswer } from "@/lib/myAnswers";
import { GUEST_SAVE_PROMPT_AT, GUEST_MILESTONE_EVENT, GUEST_PRIZE_EVENT } from "@/lib/guest";
import { hasReachedPrizeTarget } from "@/lib/prize";
// The guest guess queue (P0 "play before the wall") lives in its own module so
// the feed can drain the entries whose cards are not mounted; see there.
import {
  guestAnswerFor,
  pushGuestAnswer,
  readGuestQueue,
  removeGuestAnswer,
} from "@/lib/guestAnswers";
import { ID_SAVED_EVENT, type IdSavedDetail } from "@/lib/new-clips-prompt";

// S2-T04 killed the sharedBaselineStreak module global + the
// follow-up GET /api/streak after each submit. The streak diff is now
// returned inline from POST /api/answers, so "did the streak advance?"
// (streakAdvanced, which the reveal lands on) is a comparison on the
// server-authoritative result, with no race when several cards mount at once.


interface SnippetForQuiz {
  id: string;
}

interface StatsItem {
  option: string;
  count: number;
  percent: number;
}

interface SubmitOptions {
  answerText?: string;
}

export function useCreatureQuiz(snippet: SnippetForQuiz, signInCallbackUrl?: string) {
  const { data: session, status } = useSession();
  // S7-T1: isCorrect is null when the snippet has no reference identification
  // yet, the user earns a flat participation bonus regardless of their guess.
  // points is the per-row score the server awarded (2 correct, 1 pending,
  // 0 incorrect, see lib/answer-matching POINTS_*).
  const [myAnswer, setMyAnswer] = useState<{
    chosenOption: string;
    isCorrect: boolean | null;
    points: number;
  } | null>(null);
  // staffAnswer is gated server-side until the user has submitted an Answer for
  // this snippet (S1-T11): it is NOT in the feed's page props or /api/feed, and
  // GET /api/snippets/[id]/stats sends it only to a signed-in spotter whose
  // answer is saved. loadStats is only invoked after myAnswer is set (see effect
  // below), so in normal use it is present at consumption, but the type is
  // optional to match the API contract. A guest's preview carries none (their
  // reveal has no reference gallery).
  // S7-T1: staffAnswer may be null when the snippet has no reference yet;
  // hasReference is a convenience flag the server includes alongside.
  // staffAnswerScientific is the reference's scientific name, from the same
  // per-user, answered-only response, so it is never served from a shared cache
  // (the /probability route is cached at the edge by URL alone, and could not
  // carry it to a signed-in spotter).
  const [stats, setStats] = useState<{
    total: number;
    stats: StatsItem[];
    staffAnswer?: string | null;
    staffAnswerScientific?: string | null;
    hasReference?: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [answerText, setAnswerTextState] = useState("");
  const [submitError, setSubmitError] = useState("");
  // T-07: reward progress from the authed answer response (streak + collection
  // unlock), surfaced on the reveal at the moment of the win. Null for guests.
  const [rewardProgress, setRewardProgress] = useState<{
    streakCurrent: number;
    streakAdvanced: boolean;
    unlock: { isNew: boolean; commonName: string; collectionCount: number } | null;
    pebblesEarned: number;
    firstSighting: boolean;
  } | null>(null);
  // P0: how many clips this signed-out spotter has played (drives the "save
  // your finds" nudge). Seeded from the persisted guest queue on mount.
  const [guestAnswerCount, setGuestAnswerCount] = useState(0);
  useEffect(() => {
    setGuestAnswerCount(readGuestQueue().length);
  }, []);
  // Sign-up link for the guest nudge, returns to the feed so the queued
  // guesses drain and persist on arrival.
  const signUpHref = `/auth/signin?isSignUp=1&callbackUrl=${encodeURIComponent(
    signInCallbackUrl ?? "/feed",
  )}`;

  // S2-T09: dedupe celebration effects (confetti + correct sound). One
  // burst per (user, snippet) per session, regardless of edit-resubmit
  // or RarityPanel's rare-find tier. RarityPanel's second-fire was
  // removed in the same ticket.
  const celebratedSnippetIds = useRef<Set<string>>(new Set());
  // S2-T09: callback the parent supplies so editAnswer can refocus the
  // free-text input (DEGENERATE / error fallback only). With the MCQ
  // picker active, the focus is a no-op when there's no input mounted.
  const editFocusRef = useRef<(() => void) | null>(null);
  const setEditFocusCallback = useCallback((fn: (() => void) | null) => {
    editFocusRef.current = fn;
  }, []);

  const userId = session?.user?.id ?? null;
  const loadMyAnswer = useCallback(async () => {
    // Guests have no persisted answers, skip the fetch entirely. Only signed-in
    // cards load, and they share ONE coalesced /api/answers/my call across the
    // whole feed (see @/lib/myAnswers) rather than one request per card.
    if (!userId) return;
    try {
      const answer = await getMyAnswer(userId, snippet.id);
      if (answer) setMyAnswer(answer);
    } catch {
      // Transient failure: leave myAnswer unset so the user can still answer.
    }
  }, [snippet.id, userId]);

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch(`/api/snippets/${snippet.id}/stats`);
      if (!res.ok) throw new Error(`stats ${res.status}`);
      const data = await res.json();
      setStats(data);
    } catch {
      // Don't strand the reveal on an infinite "Scoring your answer…" spinner
      // if the stats fetch blips (transient 500 / timeout). Fall back to an
      // empty community breakdown so the result still renders; the user keeps
      // their score (myAnswer / rewardProgress drive the reveal regardless).
      // No staffAnswer in the fallback on purpose: the reveal's reference
      // gallery is skipped on this path instead of reading the name from
      // somewhere ungated.
      setStats({ total: 0, stats: [] });
    }
  }, [snippet.id]);

  useEffect(() => {
    loadMyAnswer();
  }, [loadMyAnswer]);

  useEffect(() => {
    // Signed-in spotters only. A guest's reveal is filled by the preview that
    // graded their guess, and GET /stats answers a signed-out caller with the
    // gated empty body: fetching it for a guest overwrote the real community
    // panel with "0 spotters" a moment after it appeared. When a guest signs
    // in, userId arrives, this runs, and the panel is refreshed from the
    // saved answer.
    if (myAnswer && userId) loadStats();
  }, [myAnswer, userId, loadStats]);

  // P0: on auth, carry in the guest guess for THIS snippet, submit it via the
  // authed path so it's persisted + scored, then drop it from the queue. Each
  // mounted card drains its own entry, which is what lands the reveal on the
  // card in front of the viewer. The feed mounts only a window of cards, so the
  // entries whose cards are NOT mounted are posted by `drainGuestAnswers` from
  // FeedPlayer, which skips the mounted ids so nothing is posted twice.
  const rehydratedRef = useRef(false);
  useEffect(() => {
    if (rehydratedRef.current) return;
    if (!session?.user?.id) return;
    if (myAnswer) {
      // Already persisted, drop any stale queued guess for this snippet.
      removeGuestAnswer(snippet.id);
      rehydratedRef.current = true;
      return;
    }
    const pending = guestAnswerFor(snippet.id);
    if (!pending) {
      rehydratedRef.current = true;
      return;
    }
    // Consume immediately so a slow submit doesn't race a second mount.
    removeGuestAnswer(snippet.id);
    rehydratedRef.current = true;
    void handleSubmit({ answerText: pending.chosenOption });
    // handleSubmit is intentionally not a dep, referencing it here
    // would re-run the effect on every render thanks to useCallback's
    // identity churn (session changes, answerText changes, etc.).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id, myAnswer, snippet.id]);

  const setAnswerText = useCallback((value: string) => {
    setAnswerTextState(value);
    setSubmitError("");
  }, []);

  const handleSubmit = useCallback(async (options?: SubmitOptions) => {
    // Wait for the session to resolve so a submit in the brief loading window
    // isn't mis-routed (guest preview vs authed persist).
    if (status === "loading") return false;

    const option = (options?.answerText ?? answerText).trim();
    if (!option) return false;

    // P0 "play before the wall": a signed-out spotter gets the REAL reveal
    // locally, graded by the public, read-only /api/answers/preview (no DB
    // write), and the guess is queued for carry-in on signup. No bounce: the
    // reward lands before we ever ask for an account.
    if (!session?.user) {
      setSubmitting(true);
      setSubmitError("");
      try {
        const res = await fetch("/api/answers/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snippetId: snippet.id, chosenOption: option }),
        });
        const data = await res.json();
        if (!res.ok) {
          setSubmitError(data.error ?? "Could not check that answer.");
          return false;
        }
        const isCorrect: boolean | null = data.isCorrect ?? null;
        const points: number = data.points ?? 0;
        setMyAnswer({ chosenOption: option, isCorrect, points });
        // Guests don't get the per-user-gated stats route (no Answer row), so
        // the preview response carries the full reveal payload directly.
        setStats({
          total: data.total ?? 0,
          stats: data.stats ?? [],
          staffAnswer: data.staffAnswer ?? null,
          hasReference: data.hasReference ?? false,
        });
        setAnswerTextState(option);
        if (isCorrect === true) {
          if (!celebratedSnippetIds.current.has(snippet.id)) {
            celebratedSnippetIds.current.add(snippet.id);
            triggerCorrectConfetti();
          }
        }
        setGuestAnswerCount(pushGuestAnswer(snippet.id, option));
        return true;
      } finally {
        setSubmitting(false);
      }
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch("/api/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          snippetId: snippet.id,
          chosenOption: option,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error ?? "Could not submit answer.");
        return false;
      }
      if (data.answer) {
        const isCorrect: boolean | null = data.answer.isCorrect ?? null;
        const points: number = data.answer.points ?? 0;
        const answer = {
          chosenOption: data.answer.chosenOption,
          isCorrect,
          points,
        };
        setMyAnswer(answer);
        // Keep the shared answer cache in step so a remount of this card reads
        // the submitted answer instead of re-fetching the whole set.
        if (userId) cacheMyAnswer(userId, snippet.id, answer);
        setAnswerTextState(data.answer.chosenOption);
        if (isCorrect === true) {
          // S2-T09: celebrate once per (user, snippet) per session.
          // Edit-then-resubmit on the same snippet is silent. Rare-find
          // upgrades the visual but doesn't stack a second burst (the
          // RarityPanel second-fire is gone in the same ticket).
          if (!celebratedSnippetIds.current.has(snippet.id)) {
            celebratedSnippetIds.current.add(snippet.id);
            triggerCorrectConfetti();
          }
        }
        // S7-T1: when isCorrect is null (no reference yet) the submission is a
        // "pending bonus", so it gets no celebration: it isn't a verified
        // correct answer, and the user didn't miss either. The +1 chip on the
        // reveal carries the signal.
        // T-07: capture the progress so the reveal can land it at the win.
        setRewardProgress({
          streakCurrent: data.streak?.current ?? 0,
          streakAdvanced: !!(data.streak && data.streak.current > data.streak.previous),
          unlock: data.unlock ?? null,
          pebblesEarned: data.pebbles?.earned ?? 0,
          firstSighting: data.pebbles?.firstSighting ?? false,
        });
        // Sea-currency redesign: tell the header's Pebble bag to collect the
        // freshly-earned pebbles and sync the running total. `earned` is 0 on a
        // re-guess (the original award is locked), so the bag stays still then.
        if (data.pebbles) {
          emitPebbles({
            earned: data.pebbles.earned ?? 0,
            total: data.pebbles.total ?? 0,
            firstSighting: data.pebbles.firstSighting ?? false,
          });
        }
        // Any listener that wants to mark a win (the new-clip alert prompt,
        // src/lib/new-clips-prompt.ts) hears about every saved ID.
        window.dispatchEvent(
          new CustomEvent<IdSavedDetail>(ID_SAVED_EVENT, {
            detail: {
              answerCount: data.answerCount ?? 0,
              firstSighting: data.pebbles?.firstSighting ?? false,
            },
          }),
        );
        // Zero-friction guest flow: once a username-only guest has spotted
        // GUEST_SAVE_PROMPT_AT clips, nudge them to save with an email. The
        // GuestSavePrompt listens for this; it decides whether to actually show.
        if (
          (session?.user as { isGuest?: boolean } | undefined)?.isGuest &&
          (data.answerCount ?? 0) >= GUEST_SAVE_PROMPT_AT
        ) {
          window.dispatchEvent(
            new CustomEvent(GUEST_MILESTONE_EVENT, {
              detail: { count: data.answerCount },
            }),
          );
        }
        // A guest over the prize target has won a book we can't post without
        // an email. Fired on every answer while over; the prompt shows it
        // once per tab.
        if (
          (session?.user as { isGuest?: boolean } | undefined)?.isGuest &&
          hasReachedPrizeTarget(data.pebbles?.total ?? 0)
        ) {
          window.dispatchEvent(new CustomEvent(GUEST_PRIZE_EVENT));
        }
        window.dispatchEvent(new CustomEvent("fishspotter:streak"));
        await loadStats();
        return true;
      }
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [status, session?.user, userId, answerText, snippet.id, loadStats]);

  // Flip back to the input view so the user can correct their previous answer.
  // The API route already upserts on (userId, snippetId), so a resubmit
  // replaces the stored answer without touching createdAt.
  const editAnswer = useCallback(() => {
    if (!myAnswer) return;
    setAnswerTextState(myAnswer.chosenOption);
    setMyAnswer(null);
    // Drop the stats card so the UI doesn't briefly show stale community
    // numbers next to the input, the next submit will reload them.
    setStats(null);
    setRewardProgress(null);
    setSubmitError("");
    // S2-T09: refocus the input when the parent provides a focus
    // callback. With the MCQ picker active and no DEGENERATE
    // fallback rendered, editFocusRef is null and this is a no-op.
    if (editFocusRef.current) {
      requestAnimationFrame(() => editFocusRef.current?.());
    }
  }, [myAnswer]);

  return {
    session,
    status,
    myAnswer,
    stats,
    submitting,
    answerText,
    setAnswerText,
    submitError,
    handleSubmit,
    editAnswer,
    loadMyAnswer,
    loadStats,
    setEditFocusCallback,
    guestAnswerCount,
    signUpHref,
    rewardProgress,
  };
}
