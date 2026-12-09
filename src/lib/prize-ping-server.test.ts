import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("@/lib/parental-consent", () => ({
  loadConsentContext: vi.fn(async () => ({
    consents: { account: "none", prize: "none" },
    accountConsentGrantedAt: null,
  })),
}));

import { loadPrizePing, takePrizePing } from "./prize-ping-server";
import { NO_PRIZE_PING } from "./prize-ping";

const NOW = new Date("2026-12-08T12:00:00Z");

function mockPrisma(opts: { earned: number; claimed?: boolean; email?: string; seenAt?: Date; stampCount?: number }) {
  return {
    answer: {
      aggregate: vi.fn(async () => ({ _sum: { points: opts.earned } })),
      findMany: vi.fn(async () =>
        Array.from({ length: 8 }, (_, i) => ({ createdAt: new Date(NOW.getTime() - i * 5 * 86_400_000) })),
      ),
    },
    pebblePurchase: { findFirst: vi.fn(async () => (opts.claimed ? { id: "p1" } : null)) },
    user: {
      findUnique: vi.fn(async () => ({
        email: opts.email ?? "spotter@example.test",
        emailVerified: new Date("2026-09-01"),
        createdAt: new Date("2026-08-01"),
        trustScore: 100,
        isGuest: false,
        ageBracket: "18_plus",
        prizePingSeenAt: opts.seenAt ?? null,
      })),
      updateMany: vi.fn(async () => ({ count: opts.stampCount ?? 1 })),
    },
  };
}

describe("loadPrizePing", () => {
  afterEach(() => vi.clearAllMocks());

  it("stops after the Pebble total for a spotter under the target", async () => {
    const prisma = mockPrisma({ earned: 1879 });
    expect(await loadPrizePing(prisma as unknown as PrismaClient, "u1", NOW)).toEqual(NO_PRIZE_PING);
    expect(prisma.answer.aggregate).toHaveBeenCalledTimes(1);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.answer.findMany).not.toHaveBeenCalled();
  });

  it("says nothing to a spotter whose guide is already claimed", async () => {
    const prisma = mockPrisma({ earned: 7066, claimed: true });
    expect(await loadPrizePing(prisma as unknown as PrismaClient, "u1", NOW)).toEqual(NO_PRIZE_PING);
  });

  it("never congratulates a PEBL staff account, who cannot win the prize", async () => {
    const prisma = mockPrisma({ earned: 3537, email: "someone@pebl-cic.co.uk" });
    expect(await loadPrizePing(prisma as unknown as PrismaClient, "u1", NOW)).toEqual(NO_PRIZE_PING);
  });

  it("builds the message for a spotter over the target", async () => {
    const prisma = mockPrisma({ earned: 2425 });
    const ping = await loadPrizePing(prisma as unknown as PrismaClient, "u1", NOW);
    expect(ping.show).toBe(true);
    expect(ping.contact).toBe("you");
    expect(ping.steps.map((s) => s.id)).toEqual(["age", "account"]);
  });

  it("says nothing to a spotter who has already had the message", async () => {
    const prisma = mockPrisma({ earned: 2425, seenAt: new Date("2026-12-08T09:00:00Z") });
    expect(await loadPrizePing(prisma as unknown as PrismaClient, "u1", NOW)).toEqual(NO_PRIZE_PING);
  });

  it("stamps the message as delivered when it hands it over, and only then", async () => {
    const prisma = mockPrisma({ earned: 2425 });
    const ping = await takePrizePing(prisma as unknown as PrismaClient, "u1", NOW);
    expect(ping.show).toBe(true);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", prizePingSeenAt: null },
      data: { prizePingSeenAt: NOW },
    });

    const under = mockPrisma({ earned: 1879 });
    await takePrizePing(under as unknown as PrismaClient, "u1", NOW);
    expect(under.user.updateMany).not.toHaveBeenCalled();
  });

  it("gives nothing to the second of two tabs asking at once", async () => {
    const prisma = mockPrisma({ earned: 2425, stampCount: 0 });
    expect(await takePrizePing(prisma as unknown as PrismaClient, "u1", NOW)).toEqual(NO_PRIZE_PING);
  });
});
