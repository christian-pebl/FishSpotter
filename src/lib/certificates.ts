/**
 * Numbered Certified Fish Spotter certificates.
 *
 * The badge itself (src/lib/certified-spotter.ts) is decided live and stores
 * nothing. A certificate is the keepsake that goes with it: the first time a
 * spotter meets the bar they are given the next number, and each number
 * carries its own species, so no two certificates in the first run look alike.
 * Once awarded it is kept, number and species both, even if the spotter's
 * agreement later dips below the bar.
 *
 * Awarding happens in one place, `awardCertificates`, which the daily
 * consensus-rescore cron calls after it has re-settled the clips, and which
 * `npm run db:award-certificates` runs by hand (dry run unless `--execute`).
 *
 * Who gets the lower number when several qualify in the same run: whoever
 * reached the species threshold first (the date of their tenth UnlockedSpecies
 * row), then user id. The first run awards everyone who already qualified, so
 * that ordering is what numbers the founding spotters.
 *
 * Staff accounts (a verified @pebl-cic.co.uk address, the isAdminUser rule)
 * are never numbered: the certificates are for the community, and the staff
 * answers are what a lot of the reference is built on.
 *
 * Artwork: each species is drawn as a plain one-colour silhouette inside the
 * seal (src/components/profile/CertificateSeal.tsx), used as a CSS mask like
 * the rest of the app's silhouettes. The six files under public/certificate/
 * are original PEBL drawings. The other four reuse catalogue silhouettes that
 * are already in public/silhouettes/ and credited in
 * src/data/silhouette-credits.json and bodyform-silhouette-credits.json; all
 * four are CC0 or Public Domain Mark.
 */

import type { PrismaClient } from "@prisma/client";
import { isAdminEmail } from "@/lib/admin-email";
import { speciesForNumber } from "@/lib/certificate-art";
import {
  CERTIFIED_RULES,
  certifiedStatus,
  independentCalls,
  type CallRow,
} from "@/lib/certified-spotter";

export {
  CERTIFICATE_SPECIES,
  artFor,
  formatCertificateNumber,
  speciesForNumber,
  type CertificateArt,
} from "@/lib/certificate-art";

export interface NewlyCertified {
  userId: string;
  /** When they learned their tenth species (CERTIFIED_RULES.minSpecies). */
  reachedSpeciesAt: Date;
}

export interface PlannedAward {
  number: number;
  userId: string;
  scientificName: string;
}

/** Numbers the newly certified after the highest certificate already held. */
export function planAwards(
  newly: readonly NewlyCertified[],
  highestHeld: number,
): PlannedAward[] {
  return [...newly]
    .sort(
      (a, b) =>
        a.reachedSpeciesAt.getTime() - b.reachedSpeciesAt.getTime() ||
        a.userId.localeCompare(b.userId),
    )
    .map((n, i) => {
      const number = highestHeld + 1 + i;
      return { number, userId: n.userId, scientificName: speciesForNumber(number) };
    });
}

export interface AwardResult {
  /** Spotters considered: enough species, not staff, no certificate yet. */
  candidates: number;
  awarded: PlannedAward[];
  dryRun: boolean;
}

/**
 * Awards a certificate to every spotter who meets the bar and does not hold
 * one yet. Idempotent: a second run the same day awards nobody new.
 */
export async function awardCertificates(
  prisma: PrismaClient,
  opts: { dryRun?: boolean } = {},
): Promise<AwardResult> {
  const dryRun = opts.dryRun ?? false;
  // A dry run also works before the Certificate table exists (Prisma P2021),
  // so the first award can be previewed before the schema is pushed.
  const beforeTable = <T>(fallback: T) => (err: unknown): T => {
    if (dryRun && (err as { code?: string } | null)?.code === "P2021") return fallback;
    throw err;
  };
  const [held, speciesCounts] = await Promise.all([
    prisma.certificate.findMany({ select: { userId: true } }).catch(beforeTable<{ userId: string }[]>([])),
    prisma.unlockedSpecies.groupBy({ by: ["userId"], _count: { _all: true } }),
  ]);
  const holders = new Set(held.map((c) => c.userId));
  const enough = speciesCounts.filter(
    (g) => g._count._all >= CERTIFIED_RULES.minSpecies && !holders.has(g.userId),
  );
  if (enough.length === 0) return { candidates: 0, awarded: [], dryRun };

  const users = await prisma.user.findMany({
    where: { id: { in: enough.map((g) => g.userId) } },
    select: { id: true, email: true, emailVerified: true },
  });
  const staff = new Set(
    users.filter((u) => u.emailVerified !== null && isAdminEmail(u.email)).map((u) => u.id),
  );
  const known = new Set(users.map((u) => u.id));
  const candidates = enough.filter((g) => known.has(g.userId) && !staff.has(g.userId));
  if (candidates.length === 0) return { candidates: 0, awarded: [], dryRun };

  // Independent agreement re-settles each clip without the spotter's own
  // answer, so it needs every answer on every clip, as readSpotterRecord does.
  const answers: CallRow[] = await prisma.answer.findMany({
    select: { id: true, userId: true, snippetId: true, chosenOption: true },
  });
  const bySnippet = new Map<string, CallRow[]>();
  for (const a of answers) {
    const list = bySnippet.get(a.snippetId);
    if (list) list.push(a);
    else bySnippet.set(a.snippetId, [a]);
  }

  const certifiedIds = candidates
    .filter(
      (g) =>
        certifiedStatus({
          speciesLearned: g._count._all,
          calls: independentCalls(bySnippet, g.userId),
        }).certified,
    )
    .map((g) => g.userId);
  if (certifiedIds.length === 0) return { candidates: candidates.length, awarded: [], dryRun };

  const unlocks = await prisma.unlockedSpecies.findMany({
    where: { userId: { in: certifiedIds } },
    select: { userId: true, firstUnlockedAt: true },
    orderBy: [{ firstUnlockedAt: "asc" }, { id: "asc" }],
  });
  const newly: NewlyCertified[] = certifiedIds.map((userId) => {
    const mine = unlocks.filter((u) => u.userId === userId);
    return {
      userId,
      reachedSpeciesAt: mine[CERTIFIED_RULES.minSpecies - 1]?.firstUnlockedAt ?? mine[mine.length - 1].firstUnlockedAt,
    };
  });

  if (dryRun) {
    const top = await prisma.certificate
      .aggregate({ _max: { number: true } })
      .catch(beforeTable({ _max: { number: null as number | null } }));
    return { candidates: candidates.length, awarded: planAwards(newly, top._max.number ?? 0), dryRun };
  }

  // Read the highest number inside the transaction that writes after it, so
  // two overlapping runs cannot hand out the same number (the primary key
  // would refuse the second anyway, and userId is unique).
  const awarded = await prisma.$transaction(async (tx) => {
    const top = await tx.certificate.aggregate({ _max: { number: true } });
    const plan = planAwards(newly, top._max.number ?? 0);
    await tx.certificate.createMany({ data: plan });
    return plan;
  });
  return { candidates: candidates.length, awarded, dryRun };
}
