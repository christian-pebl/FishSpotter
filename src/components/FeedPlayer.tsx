"use client";

import { useCallback, useMemo, useRef, useEffect, useLayoutEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { FeedCard } from "./FeedCard";
import { FeedComplete, type FeedCompleteProps } from "./feed/FeedComplete";
import { NewClipsBanner } from "./feed/NewClipsBanner";
import { FirstGoalProgress } from "./feed/FirstGoalProgress";
import { TRANSITION } from "@/lib/motion";
import { useEngagementTracker } from "@/lib/useEngagement";
import { useSplitOpen } from "@/lib/split-screen";
import { useSession } from "next-auth/react";
import { drainGuestAnswers } from "@/lib/guestAnswers";
import { keepFeedOrder, leadWith, sendAnsweredToBack } from "@/lib/feed-ordering";
import { indexAtScroll, stageIndex, type Stage } from "@/lib/feed-stage";
import {
  GUEST_GATE_CLOSED_EVENT,
  isGuestGateDismissed,
  shouldHoldVideoForGuestGate,
} from "@/lib/guest-gate";

// `useLayoutEffect` is a no-op on the server but React 18 still warns about
// it there; this is the same guard as src/lib/split-screen.ts.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const HINT_STORAGE_KEY = "fishspotter:navHintSeen";
// Q3A-T7: delay the move-to-back reorder until AFTER FeedCard's
// scroll-to-next animation has settled. Since A-10 removed the 450ms
// auto-advance, onAdvance now fires on explicit Next-tap. The card
// scroll takes ~300ms (P-8 tightened layout transition), so 500ms
// total gives enough clearance without feeling sluggish.
const MOVE_TO_BACK_DELAY_MS = 500;
/** How long the feed must go without a scroll event to count as settled. */
const SCROLL_SETTLE_MS = 150;
/** The stage key of the end-of-feed card, which has no snippet id. */
const COMPLETE_KEY = "feed-complete";

/** How far either side of the active card to attach the VIDEO. Kept tight:
 *  clips run to ~30 MB each, so every extra card is real bandwidth. */
const VIDEO_WINDOW = 1;
/** How far either side to attach the STILL imagery (poster + backdrop).
 *  Wider than the video window on purpose, see FeedCard's `showStill`. */
const STILL_WINDOW = 2;
/**
 * How far either side of the active card a FeedCard is MOUNTED at all. Every
 * section keeps its full-height slot (so scroll positions, snap points and the
 * keyboard/observer navigation are unchanged), but only the cards inside this
 * window carry a card; the rest are the dark placeholder a card outside the
 * still window already looked like.
 *
 * Mounting all 139 was the largest cost on a phone (measured 7 Sep 2026 on a
 * 4x-throttled CPU: 932 ms of blocking time to hydrate, 1.4 s of long tasks,
 * 2,363 DOM nodes and 139 `<video>` elements, which iOS Safari rations), and it
 * made every scroll step re-render every card. One more than the still window
 * so a card has its shell ready before its imagery is asked for.
 */
export const RENDER_WINDOW = 3;

export interface BBoxFrame {
  frame_clip: number;
  x_norm: number;
  y_norm: number;
  w_norm: number;
  h_norm: number;
  /** Where this point sits as a fraction of the clip's DURATION (0..1).
   *
   *  Written by DesktopML's min-duration re-cut. Without it the trail renderer
   *  has no way to know how far through the clip a track runs, so it stretches
   *  the track across the whole thing (see getBoxAtProgress). That is harmless
   *  when the clip was cut tight around the animal, and wrong once a clip has
   *  padding either side: the trace would smear across footage the animal was
   *  never tracked through. Optional, so the clips cut before the re-cut keep
   *  their existing behaviour. */
  t_norm?: number;
}

/** A single hand-marked fish-centre point (the manual 16-point track authored
 *  in TRDesk4). Centre only, no width/height: FeedCard maps it to a zero-size
 *  BBoxFrame so the existing trail renderer treats (x_norm, y_norm) as the fish
 *  centre with no other change. */
export interface TrackPoint {
  frame_clip: number;
  x_norm: number;
  y_norm: number;
  /** See BBoxFrame.t_norm. */
  t_norm?: number;
}

export interface FeedSnippet {
  id: string;
  videoUrl: string;
  /** 720p rendition, or null when not yet generated (see
   *  src/lib/video-rendition-select.ts for who gets served which). */
  videoUrlSd: string | null;
  thumbnailUrl: string;
  site: string;
  deployment: string;
  // No staffAnswer here, on purpose. The reference identification is a label,
  // so the page never ships it; the reveal gets it from the stats route after
  // the spotter has answered.
  bboxes: BBoxFrame[] | null;
  /** Hand-marked centre path. When present, FeedCard draws its trail from this
   *  in preference to the auto bboxes (it is the cleaner signal). */
  manualTrack?: TrackPoint[] | null;
  lat: number | null;
  lon: number | null;
  depthM: number | null;
  recordingDatetime: string | null;
  /** Added since this spotter's previous visit and not yet answered
   *  (src/lib/new-clips.ts). The card shows a "New" marker. */
  isNew?: boolean;
}

interface FeedPlayerProps {
  snippets: FeedSnippet[];
  /**
   * Clips this spotter had not yet answered at page load. Undefined when signed
   * out (a signed-out visitor has no server-side answer history, so they can
   * never "clear" the feed).
   */
  unansweredCount?: number;
  /**
   * Payload for the end-of-feed card. Rendered once the spotter has nothing
   * left to identify. Undefined when signed out.
   */
  completion?: FeedCompleteProps;
  /** Feed-visible clips added since this spotter's last visit. 0 hides the banner. */
  newClipCount?: number;
  /**
   * A server-side, User-Agent-based guess (see `src/lib/device-guess.ts`) at
   * whether this request is desktop-class, seeding the ONE choice that must
   * not be wrong on first paint: which video FILE a card fetches. Unlike the
   * split screen's own layout query (safe to default false and correct
   * after hydration, since CSS costs nothing to be briefly wrong), a
   * `<video src>` is fetched the instant the server HTML is parsed, before
   * React runs; guessing "mobile" for a real desktop visitor means their
   * active clip downloads the SD rendition AND the 1080p master. Defaults to
   * `false` (assume mobile) so a caller that omits this prop degrades to the
   * pre-existing, merely-suboptimal-not-wrong behaviour rather than an error.
   */
  initialIsDesktopGuess?: boolean;
  /**
   * The first-run tour's tutorial clip, when the server pinned it for a
   * spotter who still needs the tour (src/lib/onboarding-clip.ts). Brought to
   * the front and onto the stage whenever it newly appears; see `ledWith`.
   */
  leadClipId?: string;
  /**
   * True when the server rendered this page for a signed-out visitor, on a page
   * that mounts the guest gate. The feed then leaves every clip's `src` off
   * until the gate is dismissed or the visitor signs in (see
   * src/lib/guest-gate.ts): the gate covers the feed, so a clip fetched behind
   * it is bandwidth nobody chose to spend. Must come from the server, because a
   * `<video src>` in the HTML starts downloading before any script runs.
   * Defaults to false, which is the previous behaviour, so a page without the
   * gate can never be left holding.
   */
  holdVideoForGuestGate?: boolean;
  /**
   * A newcomer's first goal (src/lib/easy-start.ts): the IDs they had made at
   * render and how many the goal is. Undefined hides the progress chip, which
   * the page does for anyone past the goal, signed out, or on a filtered feed.
   */
  firstGoal?: { initialCount: number; goal: number };
}

/**
 * A refreshed /feed inlines tracking JSON only for ITS opening cards (see
 * INLINE_TRACK_COUNT in app/feed/page.tsx), so a clip this feed already holds
 * a track for can come back with null, which there means "not sent", never
 * "no track". Keep the track rather than drop it: the opening card's track
 * sets its cover-crop anchor, so losing it would re-centre the clip on stage.
 */
function carryLoadedTrack(previous: FeedSnippet, fresh: FeedSnippet): FeedSnippet {
  const freshLoaded = fresh.bboxes !== null || (fresh.manualTrack ?? null) !== null;
  const previousLoaded = previous.bboxes !== null || (previous.manualTrack ?? null) !== null;
  return !freshLoaded && previousLoaded
    ? { ...fresh, bboxes: previous.bboxes, manualTrack: previous.manualTrack }
    : fresh;
}

export function FeedPlayer({
  snippets,
  unansweredCount,
  completion,
  newClipCount = 0,
  initialIsDesktopGuess = false,
  leadClipId,
  holdVideoForGuestGate = false,
  firstGoal,
}: FeedPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hintVisible, setHintVisible] = useState(false);
  const [hintIsTouch, setHintIsTouch] = useState(false);
  // The working half of the split is up (the rung tiles, the reveal, ...). Its
  // phone layout is a bottom sheet, which lands exactly where this hint floats.
  // The boolean selector, not the whole frame: the frame changes on every
  // pixel of a resize drag, and a re-render here re-renders every card.
  const gateOpen = useSplitOpen();
  const reduceMotion = useReducedMotion();
  // Q3A-T7: session-local set of snippet IDs the user answered in this
  // page lifetime. Used to push them to the back of the feed without
  // waiting for reload + server-side stable shuffle to do it. Resets on
  // page navigation, which is fine because the server-side shuffle
  // already returns answered snippets at the tail.
  const [recentlyAnswered, setRecentlyAnswered] = useState<Set<string>>(
    () => new Set(),
  );
  // The new-clips banner and the first-goal chip share the top of the clip on
  // a phone, so the chip waits until the banner is closed.
  const [bannerUp, setBannerUp] = useState(newClipCount > 0);

  // The order this feed shows: the server's order at mount, then kept for as
  // long as the feed is mounted. The guest gate refreshes /feed the moment
  // someone picks a username, and that render is shuffled on their new user
  // id instead of the anonymous cookie; applying it moved every card under the
  // viewer. Later renders still update each clip's data (keepFeedOrder).
  const [feedOrder, setFeedOrder] = useState(snippets);
  const [orderedFrom, setOrderedFrom] = useState(snippets);

  // The card on stage, held by its key rather than its position, so a reorder
  // cannot hand "active" to whichever card slid into its old slot. Set from
  // the scroll position (see the scroll effect below; src/lib/feed-stage.ts).
  const [stage, setStage] = useState<Stage>({ key: null, index: 0 });

  // The one exception to keeping the order: the first-run tour's tutorial clip.
  // A spotter who signs in through the guest gate needs the tour from that
  // refresh on, so the clip it teaches on must come to the front AND onto the
  // stage then, wherever the viewer was. `leadEpoch` makes the scroll follow
  // even when the clip was already first.
  const [ledWith, setLedWith] = useState(leadClipId);
  const [leadEpoch, setLeadEpoch] = useState(0);
  if (snippets !== orderedFrom || leadClipId !== ledWith) {
    let next = feedOrder;
    if (snippets !== orderedFrom) {
      setOrderedFrom(snippets);
      next = keepFeedOrder(next, snippets, carryLoadedTrack);
    }
    if (leadClipId !== ledWith) {
      setLedWith(leadClipId);
      if (leadClipId) {
        next = leadWith(next, leadClipId);
        setStage({ key: leadClipId, index: 0 });
        setLeadEpoch((n) => n + 1);
      }
    }
    if (next !== feedOrder) setFeedOrder(next);
  }

  const orderedSnippets = useMemo(
    () => sendAnsweredToBack(feedOrder, recentlyAnswered, stage.key),
    [feedOrder, recentlyAnswered, stage.key],
  );

  // Has this spotter run out of clips? Derived live rather than read once from
  // the server, so someone who identifies their LAST clip in this session gets
  // the completion card immediately instead of only after a reload. Each entry
  // in recentlyAnswered is necessarily a fresh answer: FeedCard only renders
  // the quiz when the viewer has no answer for that clip.
  const cleared =
    !!completion &&
    unansweredCount !== undefined &&
    unansweredCount - recentlyAnswered.size <= 0;

  // One key per section, in render order: the clips, then the end-of-feed
  // card when it is showing.
  const stageKeys = useMemo(() => {
    const keys = orderedSnippets.map((s) => s.id);
    if (cleared) keys.push(COMPLETE_KEY);
    return keys;
  }, [orderedSnippets, cleared]);
  const activeIndex = stageIndex(stageKeys, stage);

  // Engagement measurement (consent-gated): track the active clip + watch-time.
  useEngagementTracker(orderedSnippets[activeIndex]?.id ?? null);

  // Lazy per-frame tracking data. /feed inlines the JSON for the opening cards
  // only (INLINE_TRACK_COUNT in app/feed/page.tsx); everything else arrives
  // here, one indexed + edge-cached request per card, as it enters the same ±1
  // window that gates video preload. Carrying every snippet's blob in the HTML
  // instead cost 1.43 MB on a 139-clip feed and grew with the corpus.
  const [tracksById, setTracksById] = useState<
    Record<string, { bboxes: BBoxFrame[] | null; manualTrack: TrackPoint[] | null }>
  >({});
  // Guards against re-requesting a card each time it re-enters the window.
  // A ref, not state, so recording a request never triggers a render.
  const requestedTracksRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const inRange = orderedSnippets.slice(
      Math.max(0, activeIndex - VIDEO_WINDOW),
      activeIndex + VIDEO_WINDOW + 1,
    );
    let cancelled = false;
    for (const snippet of inRange) {
      // Already inlined by the server, or already asked for.
      if (snippet.bboxes !== null || snippet.manualTrack !== null) continue;
      if (requestedTracksRef.current.has(snippet.id)) continue;
      requestedTracksRef.current.add(snippet.id);
      fetch(`/api/snippets/${snippet.id}/bbox`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled || !data) return;
          setTracksById((prev) => ({
            ...prev,
            [snippet.id]: {
              bboxes: data.bboxes ?? null,
              manualTrack: data.manualTrack ?? null,
            },
          }));
        })
        .catch(() => {
          // A missing trail must never cost the viewer the clip: the card just
          // plays without its overlay. Drop the guard so a later pass retries.
          requestedTracksRef.current.delete(snippet.id);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [activeIndex, orderedSnippets]);

  const snippetsWithTracks = useMemo(
    () =>
      orderedSnippets.map((snippet) => {
        const track = tracksById[snippet.id];
        return track
          ? { ...snippet, bboxes: track.bboxes, manualTrack: track.manualTrack }
          : snippet;
      }),
    [orderedSnippets, tracksById],
  );

  // Guest guesses whose cards are NOT mounted get carried in here once the
  // viewer signs in. Only the cards inside RENDER_WINDOW exist, and each of
  // those drains its own entry (useCreatureQuiz) so the reveal lands on the
  // card in front of the viewer; everything scrolled out of the window would
  // otherwise sit in localStorage until its card was scrolled back to.
  //
  // The window at the moment of draining is excluded, and the drain waits one
  // macrotask, so a mounted card's own effect (which runs in the same commit,
  // children first) has already taken its entry before this looks.
  const { data: session, status: sessionStatus } = useSession();
  const drainUserId = sessionStatus === "authenticated" ? (session?.user?.id ?? null) : null;

  // Clips wait for the guest gate. `gateDismissed` starts false on the server
  // AND on the client's first render, so hydration agrees with the HTML (no
  // `src`); the effect then reads what this tab remembers, and listens for the
  // gate's own "Just watch for now".
  const [gateDismissed, setGateDismissed] = useState(false);
  useEffect(() => {
    if (!holdVideoForGuestGate) return;
    if (isGuestGateDismissed()) setGateDismissed(true);
    const onClosed = () => setGateDismissed(true);
    window.addEventListener(GUEST_GATE_CLOSED_EVENT, onClosed);
    return () => window.removeEventListener(GUEST_GATE_CLOSED_EVENT, onClosed);
  }, [holdVideoForGuestGate]);
  const videoHeld = shouldHoldVideoForGuestGate({
    signedOutAtRender: holdVideoForGuestGate,
    sessionStatus,
    dismissed: gateDismissed,
  });
  const mountedIdsRef = useRef<Set<string>>(new Set());
  mountedIdsRef.current = new Set(
    snippetsWithTracks
      .slice(Math.max(0, activeIndex - RENDER_WINDOW), activeIndex + RENDER_WINDOW + 1)
      .map((s) => s.id),
  );
  useEffect(() => {
    if (!drainUserId) return;
    const t = window.setTimeout(() => {
      void drainGuestAnswers(drainUserId, mountedIdsRef.current);
    }, 0);
    return () => window.clearTimeout(t);
  }, [drainUserId]);

  // When the feed last scrolled (see the scroll effect below).
  const lastScrollAtRef = useRef(0);
  const markAnswered = useCallback((snippetId: string) => {
    const moveToBack = () => {
      // Still scrolling to the next card: wait. Moving a card out from above
      // a scroll in flight shifts its destination, and on a desktop-height
      // card the scroll outlasts MOVE_TO_BACK_DELAY_MS, so it landed one card
      // too far and skipped a clip.
      if (performance.now() - lastScrollAtRef.current < SCROLL_SETTLE_MS) {
        window.setTimeout(moveToBack, SCROLL_SETTLE_MS);
        return;
      }
      setRecentlyAnswered((prev) => {
        if (prev.has(snippetId)) return prev;
        const next = new Set(prev);
        next.add(snippetId);
        return next;
      });
    };
    window.setTimeout(moveToBack, MOVE_TO_BACK_DELAY_MS);
  }, []);

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = containerRef.current;
      if (!el) return;
      // Q3A-T7: cap against the rendered (reordered) list length.
      const total = el.querySelectorAll("[data-feed-index]").length;
      const clamped = Math.max(0, Math.min(total - 1, index));
      const next = el.querySelectorAll<HTMLElement>("[data-feed-index]")[clamped];
      if (!next) return;
      el.scrollTo({ top: next.offsetTop, behavior: reduceMotion ? "auto" : "smooth" });
    },
    [reduceMotion],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === "j") {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp" || e.key === "k") {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, scrollToIndex]);

  // The card on stage is the one the feed is scrolled to, read as a POSITION:
  // every section is exactly one container tall, so it is scrollTop over that
  // height, which flips at the halfway point like the old 0.5 threshold.
  //
  // This replaces an IntersectionObserver that set the active index from
  // whichever section last reported itself visible, reading `data-feed-index`
  // off the element. After a reorder that attribute belongs to a different
  // card, and cards on their way past reported themselves visible too. Both
  // left the card actually on screen inert and paused, found 28 Sep 2026: the
  // frozen first clip after the guest gate's refresh, and an empty screen
  // after "Next" on a reveal.
  const feedEmpty = snippets.length === 0;
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let frame = 0;
    const sync = () => {
      frame = 0;
      const sections = el.querySelectorAll<HTMLElement>("[data-feed-index]");
      const index = indexAtScroll(el.scrollTop, el.clientHeight, sections.length);
      if (index < 0) return;
      const key = sections[index].dataset.feedKey ?? null;
      setStage((prev) => (prev.key === key && prev.index === index ? prev : { key, index }));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(sync);
    };
    const onScroll = () => {
      lastScrollAtRef.current = performance.now();
      schedule();
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    // A resize (phone rotation, the URL bar) changes the card height and so
    // the maths, without necessarily firing a scroll.
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    resize?.observe(el);
    schedule();
    return () => {
      el.removeEventListener("scroll", onScroll);
      resize?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [feedEmpty]);

  // When the order changes under the card on stage (an answered card sent to
  // the back from above it, clips a refresh added or dropped), keep that card
  // in view, before paint. Whether a snap container follows a moved element on
  // its own differs by browser and by timing; without this the viewer could be
  // left looking at a different card from the one on stage. Keyed on the order
  // (and on the tutorial clip being brought on stage) alone: following
  // activeIndex would fight the viewer's own scrolling.
  const orderSignature = stageKeys.join("\n");
  useIsomorphicLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onStage = el.querySelectorAll<HTMLElement>("[data-feed-index]")[activeIndex];
    if (onStage && Math.abs(el.scrollTop - onStage.offsetTop) >= 1) {
      el.scrollTop = onStage.offsetTop;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderSignature, leadEpoch]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (snippets.length <= 1) return;
    try {
      if (localStorage.getItem(HINT_STORAGE_KEY) === "1") return;
    } catch {}
    setHintIsTouch(window.matchMedia("(pointer: coarse)").matches);
    setHintVisible(true);
    const t = window.setTimeout(() => setHintVisible(false), 6000);
    return () => window.clearTimeout(t);
  }, [snippets.length]);

  useEffect(() => {
    if (!hintVisible) return;
    if (activeIndex > 0) setHintVisible(false);
  }, [activeIndex, hintVisible]);

  useEffect(() => {
    if (hintVisible) return;
    try {
      localStorage.setItem(HINT_STORAGE_KEY, "1");
    } catch {}
  }, [hintVisible]);

  if (snippets.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="pebl-surface max-w-sm rounded-card p-6 text-center">
          <p className="pebl-eyebrow">Empty feed</p>
          <h2 className="mt-2 font-brand-heading text-h3 text-navy-900">
            No clips here yet
          </h2>
          <p className="mt-2 text-sm text-navy-900/72">
            New underwater snippets are added as deployments come in. Browse the
            archive in the meantime.
          </p>
          <Link
            href="/feed/browse"
            className="pebl-button-primary mt-4 inline-flex min-h-[44px] items-center px-5 text-sm"
          >
            Browse the archive
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0">
      <div
        ref={containerRef}
        className="absolute inset-0 overflow-y-auto snap-y snap-mandatory"
      >
        {snippetsWithTracks.map((snippet, index) => (
          // Q3A-T7: motion.section with `layout` so the reorder animates
          // when a card is moved to the back after submission. Stable
          // key on snippet.id (NOT index) so React preserves the same
          // DOM node and Framer can interpolate position smoothly.
          // Q4-A-1: off-screen cards must be `inert` so keyboard users
          // tabbing through the feed don't walk into hidden cards' buttons.
          // tabIndex=-1 on the <video> alone leaves every Button + Link
          // inside an inactive card focusable. `inert` removes the whole
          // subtree from the accessibility tree and disables pointer events.
          // React 19 takes `inert` as a boolean (an empty string now reads
          // as false, so the old React 18.3 `{ inert: "" }` spread would
          // silently stop working).
          <motion.section
            key={snippet.id}
            layout={reduceMotion ? false : "position"}
            transition={reduceMotion ? { duration: 0 } : TRANSITION.layout}
            data-feed-index={index}
            data-feed-key={snippet.id}
            inert={activeIndex !== index}
            className="h-full snap-start snap-always flex flex-col bg-slate-900"
          >
            {Math.abs(activeIndex - index) <= RENDER_WINDOW && (
              <FeedCard
                snippet={snippet}
                isActive={activeIndex === index}
                // Behind the guest gate nothing is fetched but the one still
                // the visitor can see through it: no clip, no neighbours.
                preload={!videoHeld && Math.abs(activeIndex - index) <= VIDEO_WINDOW}
                showStill={
                  videoHeld
                    ? activeIndex === index
                    : Math.abs(activeIndex - index) <= STILL_WINDOW
                }
                initialIsDesktopGuess={initialIsDesktopGuess}
                // The completion card is a real scroll target, so the last clip
                // still has a "next" when it's present.
                hasNext={index < orderedSnippets.length - 1 || cleared}
                onAdvance={() => scrollToIndex(index + 1)}
                onAnswered={() => markAnswered(snippet.id)}
              />
            )}
          </motion.section>
        ))}
        {cleared && completion && (
          <motion.section
            key="feed-complete"
            layout={reduceMotion ? false : "position"}
            transition={reduceMotion ? { duration: 0 } : TRANSITION.layout}
            data-feed-index={orderedSnippets.length}
            data-feed-key={COMPLETE_KEY}
            inert={activeIndex !== orderedSnippets.length}
            className="h-full snap-start snap-always flex flex-col bg-slate-900"
          >
            <FeedComplete {...completion} />
          </motion.section>
        )}
      </div>
      <NewClipsBanner count={newClipCount} onDismiss={() => setBannerUp(false)} />
      {firstGoal && (
        <FirstGoalProgress
          initialCount={firstGoal.initialCount}
          goal={firstGoal.goal}
          hidden={bannerUp}
        />
      )}
      <AnimatePresence>
        {hintVisible && !gateOpen && (
          // Float ABOVE FeedCard's docked "Watching… tap to identify" bar.
          // That bar is absolute bottom-0 h-14 (3.5rem) and is present on the
          // first card during the exact window this onboarding hint shows (the
          // watch-first auto-collapse), so a bottom-0.75rem hint landed right
          // on top of it. Clear the bar (3.5rem) + a gap so the two bottom
          // overlays stack instead of colliding.
          <motion.div
            key="nav-hint"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none absolute inset-x-0 z-30 flex justify-center"
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 4.25rem)" }}
          >
            <div className="flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-eyebrow text-white/85 backdrop-blur-sm">
              <motion.span
                aria-hidden
                animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                className="leading-none"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="2,9 7,4 12,9" /></svg>
              </motion.span>
              <span>
                {hintIsTouch ? "Swipe up for next" : "Use ↑/↓ or scroll for next"}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
