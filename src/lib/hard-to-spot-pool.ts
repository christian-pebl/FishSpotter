/**
 * The database half of holding hard-to-spot clips back (src/lib/hard-to-spot.ts).
 *
 * Two grouped counts: distinct viewers per clip from clip_view events, and
 * answers per clip. The result is the same for every viewer and moves only as
 * clips are watched and answered, so it is cached for ten minutes rather than
 * run on every /feed load, like the easy-start pool. The cached value is clip
 * ids only, never a user or a session.
 */

import { unstable_cache } from "next/cache";
import { hardToSpotIds } from "@/lib/hard-to-spot";
import { prisma } from "@/lib/prisma";

export const HARD_TO_SPOT_CACHE_SECONDS = 600;

export const loadHardToSpotIds = unstable_cache(
  async (): Promise<string[]> => {
    const [views, answers] = await Promise.all([
      // A signed-in viewer is one person across tabs; a signed-out one is
      // counted per tab, the only id their events carry.
      prisma.$queryRaw<{ snippetId: string; viewers: bigint }[]>`
        SELECT "snippetId", COUNT(DISTINCT COALESCE("userId", "sessionId")) AS viewers
        FROM "Event"
        WHERE "type" = 'clip_view' AND "snippetId" IS NOT NULL
        GROUP BY "snippetId"`,
      prisma.answer.groupBy({ by: ["snippetId"], _count: { _all: true } }),
    ]);
    const answersBySnippet = new Map(answers.map((a) => [a.snippetId, a._count._all]));
    return [
      ...hardToSpotIds(
        views.map((v) => ({
          snippetId: v.snippetId,
          viewers: Number(v.viewers),
          answers: answersBySnippet.get(v.snippetId) ?? 0,
        })),
      ),
    ];
  },
  ["hard-to-spot-clips"],
  { revalidate: HARD_TO_SPOT_CACHE_SECONDS },
);
