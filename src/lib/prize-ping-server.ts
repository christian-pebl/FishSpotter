import type { PrismaClient } from "@prisma/client";
import { PRIZE_TARGET_PEBBLES, SEASEARCH_GUIDE_ID } from "@/lib/prize";
import { prizeClaimStatus } from "@/lib/prize-requirements";
import { loadConsentContext } from "@/lib/parental-consent";
import { isAdminUser } from "@/lib/admin";
import { NO_PRIZE_PING, buildPrizePing, type PrizePing } from "@/lib/prize-ping";

/**
 * The prize message for one spotter, judged from the same inputs the /pebbles
 * page and POST /api/prize/claim use.
 *
 * Almost every spotter is under the target, so the first query is the Pebble
 * total alone, and anyone under it returns there. Only a spotter over the
 * target pays for the claim lookup, answer dates and consent context.
 *
 * Each spotter is told once, ever: `takePrizePing` stamps
 * User.prizePingSeenAt as it hands the message over, and a stamped spotter
 * gets nothing more.
 *
 * A posted book counts as claimed (marking an unclaimed spotter posted writes
 * the claim row, src/lib/prize-desk.ts). PEBL staff cannot win the prize
 * (/prize-rules), so a staff account over the target is never congratulated.
 */
export async function loadPrizePing(
  prisma: PrismaClient,
  userId: string,
  now: Date,
): Promise<PrizePing> {
  const pointsAgg = await prisma.answer.aggregate({ _sum: { points: true }, where: { userId } });
  const earned = pointsAgg._sum.points ?? 0;
  if (earned < PRIZE_TARGET_PEBBLES) return NO_PRIZE_PING;

  const [claim, user, answerDates] = await Promise.all([
    prisma.pebblePurchase.findFirst({
      where: { userId, itemId: SEASEARCH_GUIDE_ID },
      select: { id: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        emailVerified: true,
        createdAt: true,
        trustScore: true,
        isGuest: true,
        ageBracket: true,
        prizePingSeenAt: true,
      },
    }),
    prisma.answer.findMany({
      where: { userId },
      select: { createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 1000,
    }),
  ]);
  if (!user || claim || user.prizePingSeenAt || isAdminUser(user)) return NO_PRIZE_PING;

  const consent = await loadConsentContext(prisma, userId, now);
  const status = prizeClaimStatus(
    {
      earned,
      isGuest: user.isGuest,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      trustScore: user.trustScore,
      answerDates: answerDates.map((a) => a.createdAt),
      ageBand: user.ageBracket,
      consents: consent.consents,
      accountConsentGrantedAt: consent.accountConsentGrantedAt,
    },
    now,
  );
  return buildPrizePing({ earned, claimed: false, ageBand: user.ageBracket, status });
}

/**
 * Hand the message over once. The stamp is conditional on there being none, so
 * two tabs opening together cannot both show it: the one that loses the race
 * gets nothing.
 */
export async function takePrizePing(
  prisma: PrismaClient,
  userId: string,
  now: Date,
): Promise<PrizePing> {
  const ping = await loadPrizePing(prisma, userId, now);
  if (!ping.show) return ping;
  const stamped = await prisma.user.updateMany({
    where: { id: userId, prizePingSeenAt: null },
    data: { prizePingSeenAt: now },
  });
  return stamped.count === 1 ? ping : NO_PRIZE_PING;
}
