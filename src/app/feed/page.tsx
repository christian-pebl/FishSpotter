import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isLikelyMobileUserAgent } from "@/lib/device-guess";
import { FeedPlayer } from "@/components/FeedPlayer";
import { OnboardingTour } from "@/components/onboarding/OnboardingTour";
import { VerificationBanner } from "@/components/VerificationBanner";
import { GuestGate } from "@/components/guest/GuestGate";
import { GuestSavePrompt } from "@/components/guest/GuestSavePrompt";
import { PrizeWonNotice } from "@/components/PrizeWonNotice";
import { CertificateNotice } from "@/components/CertificateNotice";
import { NewClipsAlertPrompt } from "@/components/feed/NewClipsAlertPrompt";
import { orderFeed } from "@/lib/feed-ordering";
import { readinessFromAnsweredCount } from "@/lib/difficulty";
import { safeParseJson } from "@/lib/safe-json";
import { leadWithNewClips, newSinceLastVisit } from "@/lib/new-clips";
import type { FeedCompleteProps } from "@/components/feed/FeedComplete";
import { emptySpeciesIndex, loadSpeciesIndex } from "@/lib/snippet-species";
import {
  describeSnippetFilter,
  hasSnippetFilter,
  parseSnippetFilter,
  resolveSpeciesFilter,
  snippetFilterWhere,
} from "@/lib/snippet-filter";
import { FeedFilterNotice } from "@/components/FeedFilterNotice";
import { archiveUrl, feedUrlForFilter } from "@/lib/archive-url";
import { canReceiveOptionalEmail } from "@/lib/age";
import { pinTutorialClip } from "@/lib/onboarding-clip";
import { EASY_START_GOAL, leadWithEasyStart, pickEasyStart } from "@/lib/easy-start";
import { loadEasyClips } from "@/lib/easy-start-pool";
import { holdBackHardToSpot, isExperiencedSpotter } from "@/lib/hard-to-spot";
import { loadHardToSpotIds } from "@/lib/hard-to-spot-pool";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live feed",
};

type FeedSnippetRow = {
  id: string;
  externalId: string;
  videoUrl: string;
  videoUrlSd: string | null;
  thumbnailUrl: string;
  site: string;
  deployment: string;
  lat: number | null;
  lon: number | null;
  depthM: number | null;
  recordingDatetime: string | null;
};

const ANON_SEED_COOKIE = "fs.anon_seed";

/** How many cards ship with their tracking JSON already inlined.
 *
 *  The per-frame bbox/manual-track blobs are by far the heaviest thing in this
 *  page's payload (measured 29 Aug 2026: 1.43 MB of HTML, against 202 KB for
 *  /feed/browse, which carries none). FeedPlayer lazy-loads the rest from
 *  /api/snippets/[id]/bbox as each card enters its ±1 window, an endpoint that
 *  was built for exactly this and had no caller.
 *
 *  It is not zero because the OPENING card must not pop: its track sets the
 *  cover-crop anchor (speciesCenter in FeedCard), so fetching it a beat late
 *  would visibly re-centre a landscape clip. Three covers the initial ±1
 *  window plus one card of scroll headroom. */
const INLINE_TRACK_COUNT = 3;

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // The archive's "Launch feed of current filtered videos" hands its filter
  // over in the query string. Same schema, same where-clause builder as the
  // archive grid (@/lib/snippet-filter), so the feed you land on is exactly
  // the set of clips you were looking at.
  const raw = await searchParams;
  const requested = parseSnippetFilter(raw);
  // The species index is a grouped query over every Answer row. Only a species
  // filter needs it, and the overwhelming majority of feed loads have no query
  // string at all, so an unfiltered feed must not pay for it. (The archive, by
  // contrast, always loads it: it has a dropdown to populate.)
  const speciesIndex = requested.species
    ? await loadSpeciesIndex(prisma)
    : emptySpeciesIndex();
  const filter = resolveSpeciesFilter(requested, speciesIndex);
  const filterWhere = snippetFilterWhere(filter, speciesIndex);

  // S8-T1: fetch snippets, session, AND the signed-in user's answered
  // snippet IDs in parallel. The third query is a no-op when the user
  // isn't signed in. createdAt-desc is the underlying order, orderFeed
  // shuffles on top of that, so any future tie-break (within the same
  // shuffle bucket) is stable on insert order.
  //
  // staffAnswer is deliberately NOT selected. It is a label for the clip, so it
  // must not reach the browser before the spotter has answered: the reveal reads
  // it from GET /api/snippets/[id]/stats once an Answer row exists.
  //
  // difficultyScore now rides the typed select. It used to need a second
  // `SELECT id, "difficultyScore" FROM "Snippet"` via $queryRaw, because the
  // column was added while a native-binary lock from concurrent dev processes
  // blocked `prisma generate`. The client has since been regenerated, so that
  // stopgap (a whole second unindexed full-table scan on the app's busiest
  // route, on every request) is gone.
  const [snippets, session] = await Promise.all([
    prisma.snippet.findMany({
      where: filterWhere,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        externalId: true,
        videoUrl: true,
        videoUrlSd: true,
        thumbnailUrl: true,
        site: true,
        deployment: true,
        lat: true,
        lon: true,
        depthM: true,
        recordingDatetime: true,
        difficultyScore: true,
        // For "new since your last visit"; never sent to the browser.
        createdAt: true,
      },
    }),
    getServerSession(authOptions),
  ]);

  // S8-T1: pick the shuffle seed + collect the user's answered IDs.
  // Seed = userId for signed-in users (stable across reloads, distinct
  // across users). Seed = `fs.anon_seed` cookie for anon visitors
  // (minted by src/proxy.ts on first request).
  let seed: string;
  let answeredIds = new Set<string>();
  let answerTimes: Date[] = [];
  let pebbleTotal = 0;
  if (session?.user?.id) {
    seed = session.user.id;
    const answers = await prisma.answer.findMany({
      where: { userId: session.user.id },
      // points rides along for the end-of-feed card's Pebble total, which
      // would otherwise need a second aggregate over the same rows. createdAt
      // dates the spotter's previous visit (src/lib/new-clips.ts).
      select: { snippetId: true, points: true, createdAt: true },
    });
    answeredIds = new Set(answers.map((a) => a.snippetId));
    answerTimes = answers.map((a) => a.createdAt);
    pebbleTotal = answers.reduce((sum, a) => sum + a.points, 0);
  } else {
    // Read the proxy-set cookie. Defensive fallback: if the cookie
    // is somehow missing (proxy miss / direct API hit), fall back
    // to a fixed string so the page doesn't 500 and ordering is at
    // least deterministic across the request.
    const cookieStore = await cookies();
    seed =cookieStore.get(ANON_SEED_COOKIE)?.value ?? "anon-fallback";
  }

  // Difficulty ramp: brand-new spotters (readiness 0) get a feed skewed
  // toward easy, clear clips; readiness rises with clips answered, mixing
  // in harder/more cryptic ones (src/lib/difficulty.ts). Anonymous visitors
  // have no answer history to draw on, so they always start at readiness 0
  //, a reasonable default since a signed-out visitor is, by definition,
  // new to this browser's session.
  const readiness = readinessFromAnsweredCount(answeredIds.size);
  // Clips that many watch and few answer wait at the back of the unanswered
  // queue until the spotter has made PRO_MIN_ANSWERS IDs (src/lib/hard-to-spot.ts,
  // 9 Dec 2026). Started here so it runs alongside the easy-start lookup. A
  // failed lookup holds nothing back.
  const heldBackLookup = isExperiencedSpotter(answeredIds.size)
    ? Promise.resolve([] as string[])
    : loadHardToSpotIds().catch(() => [] as string[]);
  // On top of that ramp, a spotter's first EASY_START_GOAL clips are the
  // clearest settled ones: one species each, chosen from how strongly the crowd
  // agreed (src/lib/easy-start.ts). Not on a filtered feed, which is a
  // selection the spotter chose. A failed lookup just leaves the plain order.
  const easyStart = !hasSnippetFilter(filter) && answeredIds.size < EASY_START_GOAL;
  const easyPicks = easyStart
    ? pickEasyStart(await loadEasyClips().catch(() => []), seed)
    : [];
  const orderedSnippets = leadWithEasyStart(
    orderFeed(snippets, answeredIds, seed, { readiness }),
    easyPicks,
    answeredIds,
  );

  let needsTour = false;
  let unverified = false;
  // End-of-feed + new-clip notification state (2026-08-13). Only meaningful for
  // a signed-in spotter: a signed-out visitor has no server-side answer history,
  // so they can neither clear the feed nor have a "last visit" to measure from.
  //
  // Also skipped on a FILTERED feed. The card's claim is "That is all N clips
  // on the feed ... you have genuinely run out", which is true of the whole
  // feed and false of a selection: answering the eight hermit-crab clips is
  // not clearing the board. Left undefined, FeedPlayer renders no card, the
  // same as it does for a signed-out spotter.
  let unansweredCount: number | undefined;
  let completion: FeedCompleteProps | undefined;
  let newClipsPromptEligible = false;
  let newClipCount = 0;
  // Unanswered clips added since the spotter's previous visit: each carries a
  // "New" marker, and they lead the feed.
  let newClipIds = new Set<string>();
  const filtered = hasSnippetFilter(filter);
  const heldBack = new Set(await heldBackLookup);
  if (session?.user?.id) {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        onboardedAt: true,
        emailVerified: true,
        isGuest: true,
        newClipsOptIn: true,
        lastFeedSeenAt: true,
        createdAt: true,
        ageBracket: true,
      },
    });
    // Counted against the SERVED snippet list, not the raw answer count: a
    // spotter may hold answers on clips that have since been excluded from the
    // feed, and those must not make the feed look finished when it isn't.
    unansweredCount = filtered
      ? undefined
      : snippets.filter((s) => !answeredIds.has(s.id)).length;
    if (user && !filtered) {
      completion = {
        totalClips: snippets.length,
        pebbles: pebbleTotal,
        notifyOptIn: user.newClipsOptIn,
        // A guest holds a placeholder address and an unverified user's may
        // belong to someone else, so neither can be mailed. The card offers
        // verification instead of a checkbox that would never fire.
        canReceiveEmail: !user.isGuest && !!user.emailVerified,
        // Children's Code: no email offer at all to under-13s, guests or anyone
        // not yet asked their age (src/lib/age.ts).
        offerEmail: !user.isGuest && canReceiveOptionalEmail(user.ageBracket),
      };
    }
    if (user) {
      // "Last visit" comes from the spotter's own answer times, so it needs no
      // stored field, and it is measured against the clips actually served.
      // A held-back clip is not offered as new either: "new" would lead the
      // feed with it, which is what holding it back is for.
      const fresh = newSinceLastVisit({
        clips: heldBack.size ? snippets.filter((s) => !heldBack.has(s.id)) : snippets,
        answeredIds,
        answerTimes,
        user,
        now: new Date(),
      });
      newClipIds = fresh.newClipIds;
      // The banner speaks for the whole feed, so a filtered feed shows only
      // the card markers.
      newClipCount = filtered ? 0 : fresh.bannerCount;
      // Offered at a win (src/lib/new-clips-prompt.ts), and only to someone the
      // new-clip cron could actually mail: a real account with a verified
      // address, aged 13 or over, not already on the list.
      newClipsPromptEligible =
        !user.isGuest &&
        !!user.emailVerified &&
        canReceiveOptionalEmail(user.ageBracket) &&
        !user.newClipsOptIn;
    }
    // An account with no age is asked that first (AgeCheck); the tour waits
    // for its next visit rather than stacking a second dialog on top.
    needsTour = !!user && user.onboardedAt === null && user.ageBracket !== null;
    // T5: nudge brand-new users to verify (they land here straight after signup
    // with no "check your inbox" confirmation). Guests have only a placeholder
    // email, so they're never nagged to verify it, they claim a real one via
    // the guest-save prompt instead.
    unverified = !!user && !user.isGuest && !user.emailVerified;
  }

  // Pull the tracking JSON for the opening cards ONLY (see INLINE_TRACK_COUNT).
  // Indexed lookup on 3 ids, so it costs far less than carrying every snippet's
  // per-frame blob through the HTML did.
  // First-run only: the tour's ghost cursor points at "Crab", which is only
  // honest over footage that contains one, so hoist the tutorial clip to the
  // front (src/lib/onboarding-clip.ts). Done before the opening cards' tracks
  // are inlined, so the clip keeps its crop anchor. If the clip is missing the
  // order is untouched and the tour falls back to shape-agnostic coaching.
  // Held-back clips move last of all, so no earlier lead (easy start, new
  // clips) can bring one forward. The tutorial pin below still can: the tour
  // needs its clip.
  const newFirst = holdBackHardToSpot(
    leadWithNewClips(orderedSnippets, newClipIds),
    heldBack,
    answeredIds,
  );
  const tourOrdered = needsTour ? pinTutorialClip(newFirst as FeedSnippetRow[]) : null;
  const tutorialClipPinned = tourOrdered?.pinned ?? false;
  const servedSnippets = tourOrdered?.rows ?? newFirst;

  const inlineIds = servedSnippets.slice(0, INLINE_TRACK_COUNT).map((s) => s.id);
  const inlineTrackRows = inlineIds.length
    ? await prisma.snippet.findMany({
        where: { id: { in: inlineIds } },
        select: { id: true, bboxJson: true, manualTrackJson: true },
      })
    : [];
  const inlineTrackById = new Map(inlineTrackRows.map((r) => [r.id, r]));

  const feedSnippets = servedSnippets.map((snippet: FeedSnippetRow) => {
    const track = inlineTrackById.get(snippet.id);
    return {
      id: snippet.id,
      videoUrl: snippet.videoUrl,
      videoUrlSd: snippet.videoUrlSd,
      thumbnailUrl: snippet.thumbnailUrl,
      site: snippet.site,
      deployment: snippet.deployment,
      // null here is "not loaded yet", not "no track". FeedPlayer fetches it
      // when the card comes into range; a snippet with genuinely no track
      // resolves to null again and renders exactly as it does today.
      bboxes: track ? safeParseJson(track.bboxJson) : null,
      manualTrack: track ? safeParseJson(track.manualTrackJson) : null,
      lat: snippet.lat,
      lon: snippet.lon,
      depthM: snippet.depthM,
      recordingDatetime: snippet.recordingDatetime,
      isNew: newClipIds.has(snippet.id),
    };
  });

  const userAgent = (await headers()).get("user-agent");

  return (
    <main id="main" tabIndex={-1} className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Keyed on the selection: FeedPlayer keeps its order through a refresh
          of the SAME feed, so a different filter ("Show all" is a soft
          navigation that keeps this page mounted) must be a fresh feed. */}
      <FeedPlayer
        key={feedUrlForFilter(filter)}
        snippets={feedSnippets}
        // A refresh keeps the feed's order (keepFeedOrder), so when the guest
        // gate's refresh first asks for the tutorial clip, FeedPlayer has to be
        // told to lead with it, or the tour would point at "Crab" over a pollack.
        leadClipId={tutorialClipPinned ? servedSnippets[0]?.id : undefined}
        unansweredCount={unansweredCount}
        completion={completion}
        newClipCount={newClipCount}
        initialIsDesktopGuess={!isLikelyMobileUserAgent(userAgent)}
        // Signed out means the guest gate below will cover the feed, so the
        // clips wait for it (src/lib/guest-gate.ts).
        holdVideoForGuestGate={!session?.user?.id}
        // Progress toward the first goal, for a signed-in spotter still short
        // of it. A signed-out visitor's guesses are not saved yet, so not theirs.
        firstGoal={
          session?.user?.id && easyStart
            ? { initialCount: answeredIds.size, goal: EASY_START_GOAL }
            : undefined
        }
      />
      {/* A filtered feed must say so, or a spotter who launched one from the
          archive has no way to tell a 5-clip selection from a 5-clip site. */}
      <FeedFilterNotice
        parts={filtered ? describeSnippetFilter(filter, speciesIndex) : []}
        clips={feedSnippets.length}
        archiveHref={filtered ? archiveUrl(filter) : undefined}
      />
      <OnboardingTour needsTour={needsTour} tutorialClipPinned={tutorialClipPinned} />
      <VerificationBanner unverified={unverified} />
      {/* Zero-friction guest flow: username prompt for signed-out spotters,
          then an email-save nudge once a guest has spotted a few clips. Both
          self-gate on session state, so they no-op for signed-in users. */}
      <GuestGate />
      <GuestSavePrompt />
      <PrizeWonNotice />
      <CertificateNotice />
      {session?.user?.id && (
        <NewClipsAlertPrompt eligible={newClipsPromptEligible} userId={session.user.id} />
      )}
    </main>
  );
}
