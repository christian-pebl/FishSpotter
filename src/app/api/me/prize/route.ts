import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NO_PRIZE_PING } from "@/lib/prize-ping";
import { loadPrizePing } from "@/lib/prize-ping-server";

// The signed-in spotter's "you've won a prize" message (src/lib/prize-ping.ts),
// read by PrizeWonNotice on the feed. Per-spotter, so private and never stored
// by a shared cache (the CDN keys on the URL, not the cookie). A signed-out
// visitor has nothing to claim and costs no query.
export const dynamic = "force-dynamic";

const NO_SHARED_CACHE = { "Cache-Control": "private, no-store" } as const;

export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json(NO_PRIZE_PING, { headers: NO_SHARED_CACHE });

  const ping = await loadPrizePing(prisma, userId, new Date());
  return NextResponse.json(ping, { headers: NO_SHARED_CACHE });
}
