// Awards numbered Certified Fish Spotter certificates (src/lib/certificates.ts)
// to every spotter who meets the bar and does not hold one yet.
//
// The daily consensus-rescore cron does this on its own; run it by hand for
// the first award, or to see who is next. Dry run unless --execute:
//
//   npm run db:award-certificates               who would get which number
//   npm run db:award-certificates -- --execute  award them
//
// Needs the Certificate table (npm run db:push, then npm run db:enable-rls).

import { PrismaClient } from "@prisma/client";
import { CATALOGUE } from "../src/lib/idguide/catalogue";
import { awardCertificates, formatCertificateNumber } from "../src/lib/certificates";

const prisma = new PrismaClient();
const EXECUTE = process.argv.includes("--execute");

async function main() {
  const result = await awardCertificates(prisma, { dryRun: !EXECUTE });
  console.log(
    `${EXECUTE ? "AWARDED" : "DRY RUN"}: ${result.awarded.length} certificate(s) from ${result.candidates} candidate(s)\n`,
  );
  if (result.awarded.length === 0) return;
  const users = await prisma.user.findMany({
    where: { id: { in: result.awarded.map((a) => a.userId) } },
    select: { id: true, displayName: true, name: true },
  });
  for (const a of result.awarded) {
    const u = users.find((x) => x.id === a.userId);
    const who = u?.displayName ?? u?.name ?? "(no name)";
    const species = CATALOGUE[a.scientificName]?.commonName ?? a.scientificName;
    console.log(`  No. ${formatCertificateNumber(a.number)}  ${species.padEnd(24)} ${who}  (${a.userId})`);
  }
  if (!EXECUTE) console.log("\nNothing written. Add --execute to award these.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
