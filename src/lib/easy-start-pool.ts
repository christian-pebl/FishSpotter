/**
 * The database half of the newcomer's easy start (src/lib/easy-start.ts).
 *
 * One grouped query over Answer, the same one the archive's species index runs,
 * scoped to clips the feed can show. It is the same for every viewer and
 * changes only as clips settle, so it is cached for ten minutes rather than run
 * on every newcomer's /feed load. The cached value is aggregate only: snippet
 * ids, a species and spotter counts, never a user.
 */

import { unstable_cache } from "next/cache";
import { CATALOGUE_ALIASES, loadAliases } from "@/lib/answer-matching";
import { easyClips, type EasyClip } from "@/lib/easy-start";
import { prisma } from "@/lib/prisma";
import { excludeBlockedSnippetsWhere } from "@/lib/snippet-blocklist";

export const EASY_START_CACHE_SECONDS = 600;

export const loadEasyClips = unstable_cache(
  async (): Promise<EasyClip[]> => {
    const [rows, dbAliases] = await Promise.all([
      prisma.answer.groupBy({
        by: ["snippetId", "chosenOption"],
        where: { snippet: excludeBlockedSnippetsWhere() },
        _count: { _all: true },
      }),
      loadAliases(),
    ]);
    return easyClips(
      rows.map((r) => ({
        snippetId: r.snippetId,
        chosenOption: r.chosenOption,
        spotters: r._count._all,
      })),
      // Catalogue links first, then the editorial synonyms, the same
      // precedence the species index uses.
      [...CATALOGUE_ALIASES, ...dbAliases],
    );
  },
  ["easy-start-clips"],
  { revalidate: EASY_START_CACHE_SECONDS },
);
