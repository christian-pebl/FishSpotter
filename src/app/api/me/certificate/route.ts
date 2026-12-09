import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NO_CERTIFICATE_PING } from "@/lib/certificate-ping";
import { takeCertificatePing } from "@/lib/certificate-ping-server";

// The signed-in spotter's "you're a certified fish spotter" message
// (src/lib/certificate-ping.ts), asked for by CertificateNotice on the feed. A
// POST because handing it over stamps it as seen, so each holder gets it once.
// Per-spotter, so private and never stored by a shared cache.
export const dynamic = "force-dynamic";

const NO_SHARED_CACHE = { "Cache-Control": "private, no-store" } as const;

export async function POST() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json(NO_CERTIFICATE_PING, { headers: NO_SHARED_CACHE });

  const ping = await takeCertificatePing(prisma, userId, new Date());
  return NextResponse.json(ping, { headers: NO_SHARED_CACHE });
}
