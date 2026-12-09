import { Redis } from "@upstash/redis";

// Shared-store backend (2026-07-16 audit finding 3.2/6). The in-memory Map
// below is per-lambda-instance on Vercel: every warm serverless instance
// keeps its own counters, so the EFFECTIVE limit loosens by however many
// instances are warm at once. When UPSTASH_REDIS_REST_URL/TOKEN are set,
// every check is backed by a single shared Redis counter instead, so the
// limit means what it says regardless of how many instances are running.
// Unset, it uses the in-memory behaviour: local dev and any deployment
// without Redis configured work exactly as before. If Redis is set but
// failing, it also falls back to in-memory (see consume()).
const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
// Bound the map so an attacker spinning unique keys can't exhaust memory.
// On overflow, drop all expired entries first, then evict the oldest live
// entry (Map iteration is insertion-ordered). Only relevant to the
// in-memory path; Redis keys expire on their own via TTL.
const MAX_BUCKETS = 10000;

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function evictIfFull() {
  if (buckets.size < MAX_BUCKETS) return;
  const now = Date.now();
  for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  if (buckets.size < MAX_BUCKETS) return;
  const oldest = buckets.keys().next().value;
  if (oldest !== undefined) buckets.delete(oldest);
}

function consumeInMemory(key: string, windowMs: number, maxAttempts: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);

  if (!b || b.resetAt <= now) {
    evictIfFull();
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (b.count >= maxAttempts) return false;
  b.count += 1;
  return true;
}

// Fixed-window counter via INCR + a one-time EXPIRE. INCR is atomic and
// creates the key at 1 if absent; only the caller that observes count===1
// (i.e. the one that just created it) sets the TTL, so concurrent callers
// racing the same new key can't stomp each other's expiry. The tiny window
// where a key could theoretically outlive its TTL (INCR succeeds, the
// process dies before the EXPIRE call) just means that one bucket runs one
// window long -- a benign, standard trade-off for this pattern, not a
// security hole.
async function consumeRedis(
  key: string,
  windowMs: number,
  maxAttempts: number,
): Promise<boolean> {
  const redisKey = `ratelimit:${key}`;
  const count = await redis!.incr(redisKey);
  if (count === 1) {
    await redis!.expire(redisKey, Math.ceil(windowMs / 1000));
  }
  return count <= maxAttempts;
}

// When Redis fails, the request is counted in this instance's memory instead.
// This used to fail OPEN (allow everything), and on 11 Nov 2026 production
// was found doing exactly that: the Upstash database had been deleted, its
// host no longer resolved, and every limit in the app (sign-in, guest start,
// the parent emails) quietly allowed every request. Blocking everyone would
// be worse, so the fallback is the per-instance limiter, which is looser
// than the shared one but still a limit.
//
// After a failure, Redis is left alone for REDIS_RETRY_MS so a dead host does
// not add a failed lookup to every request, and the outage is logged once per
// pause rather than once per request.
const REDIS_RETRY_MS = 60 * 1000;
let redisPausedUntil = 0;

async function consume(key: string, windowMs: number, maxAttempts: number): Promise<boolean> {
  if (redis && Date.now() >= redisPausedUntil) {
    try {
      return await consumeRedis(key, windowMs, maxAttempts);
    } catch (err) {
      redisPausedUntil = Date.now() + REDIS_RETRY_MS;
      // eslint-disable-next-line no-console
      console.error(
        "[rate-limit] Redis backend unavailable, using in-memory limits for the next minute",
        err,
      );
    }
  }
  return consumeInMemory(key, windowMs, maxAttempts);
}

export async function checkAuthRateLimit(key: string): Promise<boolean> {
  return consume(key, WINDOW_MS, MAX_ATTEMPTS);
}

// Starting a guest game (age band + nickname, no email, no password). The auth
// budget of 5 per 15 minutes is right for anything that sends an email or
// checks a password, but a whole class, club or festival stand shares one
// school or venue address, and the sixth child was told "Could not start just
// now". A guest row costs one insert and earns nothing redeemable on its own:
// prizes are gated by a verified email plus the trust checks (src/lib/trust.ts),
// so a looser budget here does not open the prize to sock puppets.
const GUEST_START_MAX_ATTEMPTS = 40;

export async function checkGuestStartRateLimit(ipKey: string): Promise<boolean> {
  return consume(`guest:${ipKey}`, WINDOW_MS, GUEST_START_MAX_ATTEMPTS);
}

const CHAT_WINDOW_MS = 60 * 60 * 1000;
const CHAT_MAX_PER_HOUR = 30;

export async function checkChatRateLimit(userId: string): Promise<boolean> {
  return consume(`chat:${userId}`, CHAT_WINDOW_MS, CHAT_MAX_PER_HOUR);
}

// S6-T6: anti-cheat rate-limit on answer submission. Caps a single
// user at 200 submissions per hour, generous for legitimate spotting
// (one per ~18s) but tight enough to flag bots that rip the feed.
const ANSWER_WINDOW_MS = 60 * 60 * 1000;
const ANSWER_MAX_PER_HOUR = 200;

export async function checkAnswerRateLimit(userId: string): Promise<boolean> {
  return consume(`answer:${userId}`, ANSWER_WINDOW_MS, ANSWER_MAX_PER_HOUR);
}

// Engagement-event ingest (POST /api/events). Beacons are batched, so this caps
// the number of REQUESTS per key/hour, 600 (~one flush every 6s) is far above
// real usage but stops a loose client or bot from flooding the Event table.
const EVENT_WINDOW_MS = 60 * 60 * 1000;
const EVENT_MAX_PER_HOUR = 600;

export async function checkEventRateLimit(key: string): Promise<boolean> {
  return consume(`event:${key}`, EVENT_WINDOW_MS, EVENT_MAX_PER_HOUR);
}

// web-vitals sink (POST /api/vitals). Keyed on client IP since the route is
// unauthenticated. A page load fires a handful of beacons; 120/hour/IP is
// generous for multi-tab browsing but stops a browser-originated flood from
// bloating the Vital table. (The same-origin gate is the primary defense; this
// is the secondary cap for floods that do carry a first-party Origin.)
const VITALS_WINDOW_MS = 60 * 60 * 1000;
const VITALS_MAX_PER_HOUR = 120;

export async function checkVitalsRateLimit(ipKey: string): Promise<boolean> {
  return consume(`vitals:${ipKey}`, VITALS_WINDOW_MS, VITALS_MAX_PER_HOUR);
}

// Signed-out reveal preview (POST /api/answers/preview). Read-only + same-origin
// gated, but runs a DB read per call, so cap per IP. 200/hour matches the authed
// answer cap, well above a real guest's identify cadence.
const PREVIEW_WINDOW_MS = 60 * 60 * 1000;
const PREVIEW_MAX_PER_HOUR = 200;

export async function checkPreviewRateLimit(ipKey: string): Promise<boolean> {
  return consume(`preview:${ipKey}`, PREVIEW_WINDOW_MS, PREVIEW_MAX_PER_HOUR);
}

// Pebbles prize claims (POST /api/prize/claim). A real spotter claims a
// handful of items ever; 60/hour/user is far above genuine use but stops a
// scripted client from hammering the purchase path.
const SHOP_WINDOW_MS = 60 * 60 * 1000;
const SHOP_MAX_PER_HOUR = 60;

export async function checkShopRateLimit(userId: string): Promise<boolean> {
  return consume(`shop:${userId}`, SHOP_WINDOW_MS, SHOP_MAX_PER_HOUR);
}

// Clip comments (POST /api/comments). A spotter leaving genuine feedback writes
// a handful an hour at most, and src/lib/comments.ts already caps them at
// MAX_PER_CLIP per clip; this is the cross-clip flood guard. 20/hour/user is far
// above real use but stops a scripted client from filling the thread table.
const COMMENT_WINDOW_MS = 60 * 60 * 1000;
const COMMENT_MAX_PER_HOUR = 20;

export async function checkCommentRateLimit(userId: string): Promise<boolean> {
  return consume(`comment:${userId}`, COMMENT_WINDOW_MS, COMMENT_MAX_PER_HOUR);
}

// Private flags to PEBL (POST /api/clip-flags). Keyed on the account even
// though the stored flag never names it: the limit is what stops one account
// burying a clip under copies of the same flag, and the flag row cannot.
const FLAG_WINDOW_MS = 60 * 60 * 1000;
const FLAG_MAX_PER_HOUR = 20;

export async function checkFlagRateLimit(userId: string): Promise<boolean> {
  return consume(`flag:${userId}`, FLAG_WINDOW_MS, FLAG_MAX_PER_HOUR);
}

// NOT a request limiter: this throttles the OUTBOUND instant-notification email
// to a single admin (see src/lib/email/comment-notify.ts). Comments notify PEBL
// staff instantly, which is the right default at launch volume but would turn a
// spam run, or simply a busy afternoon, into a pager. Over the cap the email is
// skipped silently; the comment is still in the /admin/comments inbox, so nothing
// is lost. Keyed on the recipient's address, not the commenter.
const COMMENT_MAIL_WINDOW_MS = 60 * 60 * 1000;
const COMMENT_MAIL_MAX_PER_HOUR = 20;

export async function checkCommentMailRateLimit(adminEmail: string): Promise<boolean> {
  return consume(
    `comment-mail:${adminEmail.toLowerCase()}`,
    COMMENT_MAIL_WINDOW_MS,
    COMMENT_MAIL_MAX_PER_HOUR,
  );
}

// GET /api/metrics/summary. Token-gated (METRICS_TOKEN), so callers are
// trusted, but the aggregation queries a dozen tables, cap requests per
// token so a misconfigured cron/agent loop can't hammer the DB. 60/hour is
// generous for a dashboard poll or a Claude Code session pulling numbers a
// few times an hour, well below anything a real reporting workflow needs.
const METRICS_WINDOW_MS = 60 * 60 * 1000;
const METRICS_MAX_PER_HOUR = 60;

export async function checkMetricsRateLimit(key: string): Promise<boolean> {
  return consume(`metrics:${key}`, METRICS_WINDOW_MS, METRICS_MAX_PER_HOUR);
}

// GET /api/admin/prize-desk/summary. Token-gated (PRIZE_DESK_TOKEN), and
// unlike metrics this response carries real spotter emails, a tighter cap
// than metrics (12/hour vs 60/hour) reflects that a leaked/misused token
// here is a PII exposure, not just a wasted query.
const PRIZE_DESK_WINDOW_MS = 60 * 60 * 1000;
const PRIZE_DESK_MAX_PER_HOUR = 12;

export async function checkPrizeDeskRateLimit(key: string): Promise<boolean> {
  return consume(`prize-desk:${key}`, PRIZE_DESK_WINDOW_MS, PRIZE_DESK_MAX_PER_HOUR);
}

// Clears expired in-memory buckets. Installed even with Redis configured,
// because a Redis outage falls back to the in-memory buckets.
if (typeof globalThis !== "undefined") {
  const sweep = () => {
    const now = Date.now();
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  };
  setInterval(sweep, WINDOW_MS).unref?.();
}

// GET /api/stats. Public and unauthenticated, but cached at the CDN for five
// minutes, so a genuine reader never reaches this; only a caller varying the
// query string to dodge the cache does, and 120 an hour per IP makes that a
// waste of their time without touching anyone quoting the numbers.
const PUBLIC_STATS_WINDOW_MS = 60 * 60 * 1000;
const PUBLIC_STATS_MAX_PER_HOUR = 120;

export async function checkPublicStatsRateLimit(ipKey: string): Promise<boolean> {
  return consume(`public-stats:${ipKey}`, PUBLIC_STATS_WINDOW_MS, PUBLIC_STATS_MAX_PER_HOUR);
}

// Emails to parents (src/lib/parental-consent.ts). A child could otherwise
// press "ask my grown-up" until a stranger's inbox fills, so requests are
// capped per child per day, and the parent-page link per address per hour.
// Both keys also go through the IP-keyed auth limiter in the routes.
const PARENT_REQUEST_WINDOW_MS = 24 * 60 * 60 * 1000;
const PARENT_REQUEST_MAX_PER_DAY = 3;

export async function checkParentRequestRateLimit(childId: string): Promise<boolean> {
  return consume(`parent-request:${childId}`, PARENT_REQUEST_WINDOW_MS, PARENT_REQUEST_MAX_PER_DAY);
}

const PARENT_LINK_WINDOW_MS = 60 * 60 * 1000;
const PARENT_LINK_MAX_PER_HOUR = 3;

export async function checkParentLinkRateLimit(parentEmail: string): Promise<boolean> {
  return consume(`parent-link:${parentEmail}`, PARENT_LINK_WINDOW_MS, PARENT_LINK_MAX_PER_HOUR);
}
