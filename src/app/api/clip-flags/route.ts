import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin } from "@/lib/csrf";
import { checkFlagRateLimit } from "@/lib/rate-limit";
import { FLAG_REASONS, offersPrivateFlag } from "@/lib/clip-flags";

/**
 * POST, a private flag to PEBL about one clip (src/lib/clip-flags.ts).
 *
 * For spotters who cannot comment: guests, under-13s and accounts not yet
 * asked their age. The body is a clip and a fixed reason code, nothing else.
 *
 * The session is read to decide whether the sender may flag (they cannot
 * comment, and they have answered this clip, the same commitment a comment
 * needs), and then it is dropped: the stored row carries the clip and the
 * reason only. Nothing is returned that another spotter could read, and no
 * flag is ever shown outside /admin/comments.
 */
export const dynamic = "force-dynamic";

const FlagSchema = z
  .object({
    snippetId: z.string().min(1).max(64),
    reason: z.enum(FLAG_REASONS),
  })
  .strict();

export async function POST(req: Request) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ error: "Bad origin" }, { status: 403 });
  }

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkFlagRateLimit(userId))) {
    return NextResponse.json(
      { error: "That's a lot of flags at once. Try again later." },
      { status: 429 },
    );
  }

  const parsed = FlagSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid flag" }, { status: 400 });
  }
  const { snippetId, reason } = parsed.data;

  const [me, answered] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { isGuest: true, ageBracket: true },
    }),
    prisma.answer.findFirst({ where: { userId, snippetId }, select: { id: true } }),
  ]);
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!offersPrivateFlag({ isGuest: me.isGuest, ageBand: me.ageBracket })) {
    return NextResponse.json(
      { error: "You can leave a comment on this clip instead." },
      { status: 403 },
    );
  }
  if (!answered) {
    return NextResponse.json(
      { error: "Make your own call on this clip first." },
      { status: 403 },
    );
  }

  // The clip and the reason. Deliberately nothing about who sent it.
  await prisma.clipFlag.create({ data: { snippetId, reason } });

  return NextResponse.json({ ok: true }, { status: 201 });
}
