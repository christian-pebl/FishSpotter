import type { PrismaClient } from "@prisma/client";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import { NO_CERTIFICATE_PING, type CertificatePing } from "@/lib/certificate-ping";

/**
 * Hand a certificate holder their "you're certified" message, once.
 *
 * The message is the only way a holder hears about their certificate: of the
 * first seven, four were guests with no email address and none had opted in to
 * FishSpotter's optional emails, so an award email would have reached nobody
 * (checked 9 Dec 2026). An in-app message reaches every holder and needs no
 * email consent.
 *
 * The stamp is conditional on there being none, so two tabs opening together
 * cannot both show it: the one that loses the race gets nothing. Staff are
 * never numbered (src/lib/certificates.ts), so they never see it either.
 */
export async function takeCertificatePing(
  prisma: PrismaClient,
  userId: string,
  now: Date,
): Promise<CertificatePing> {
  try {
    const cert = await prisma.certificate.findUnique({
      where: { userId },
      select: { number: true, scientificName: true, seenAt: true },
    });
    if (!cert || cert.seenAt) return NO_CERTIFICATE_PING;
    const stamped = await prisma.certificate.updateMany({
      where: { userId, seenAt: null },
      data: { seenAt: now },
    });
    if (stamped.count !== 1) return NO_CERTIFICATE_PING;
    return {
      show: true,
      number: cert.number,
      scientificName: cert.scientificName,
      commonName: CATALOGUE[cert.scientificName]?.commonName ?? cert.scientificName,
      profileUrl: `/u/${userId}`,
    };
  } catch (err) {
    // Before the schema is pushed the table (P2021) or the seenAt column
    // (P2022) is missing. That is "no message yet", not a broken feed.
    const code = (err as { code?: string } | null)?.code;
    if (code === "P2021" || code === "P2022") return NO_CERTIFICATE_PING;
    throw err;
  }
}
