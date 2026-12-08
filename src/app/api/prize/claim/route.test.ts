// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The claim route no longer asks where the guide is going. Until 8 Dec 2026 it
 * refused any body without { ukAddress: true }; Christian lifted the UK-only
 * rule, so a claim from anywhere goes through, and a page loaded before the
 * change (which still sends the old body) keeps working.
 */

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
const prismaMock = vi.hoisted(() => ({
  answer: { aggregate: vi.fn(), findMany: vi.fn() },
  pebblePurchase: { findFirst: vi.fn(), create: vi.fn() },
  user: { findUnique: vi.fn() },
}));
const rateLimit = vi.hoisted(() => ({ checkShopRateLimit: vi.fn() }));
const consent = vi.hoisted(() => ({ loadConsentContext: vi.fn() }));
const gate = vi.hoisted(() => ({ prizeGate: vi.fn() }));
const notify = vi.hoisted(() => ({ notifyStaffOfPrizeClaim: vi.fn() }));

vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => session.current) }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/rate-limit", () => rateLimit);
vi.mock("@/lib/parental-consent", () => consent);
vi.mock("@/lib/prize-requirements", () => gate);
vi.mock("@/lib/email/prize-notify", () => notify);

import { POST } from "./route";

const ORIGIN = "https://www.fishspotter.app";

function claim(body?: string): Request {
  return new Request(`${ORIGIN}/api/prize/claim`, {
    method: "POST",
    headers: { host: "www.fishspotter.app", origin: ORIGIN, "content-type": "application/json" },
    body,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  session.current = { user: { id: "u1" } };
  rateLimit.checkShopRateLimit.mockResolvedValue(true);
  prismaMock.answer.aggregate.mockResolvedValue({ _sum: { points: 2400 } });
  prismaMock.answer.findMany.mockResolvedValue([]);
  prismaMock.pebblePurchase.findFirst.mockResolvedValue(null);
  prismaMock.pebblePurchase.create.mockResolvedValue({ id: "p1" });
  prismaMock.user.findUnique.mockResolvedValue({
    emailVerified: new Date("2026-10-01"),
    createdAt: new Date("2026-09-01"),
    trustScore: 0.9,
    isGuest: false,
    ageBracket: "18+",
    displayName: "Sam",
    name: null,
  });
  consent.loadConsentContext.mockResolvedValue({ consents: [], accountConsentGrantedAt: null });
  gate.prizeGate.mockReturnValue({ eligible: true, blocks: [] });
  notify.notifyStaffOfPrizeClaim.mockResolvedValue(undefined);
});

describe("POST /api/prize/claim, posted anywhere", () => {
  it("accepts a claim that says nothing about a UK address", async () => {
    const res = await POST(claim(JSON.stringify({})));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
    expect(prismaMock.pebblePurchase.create).toHaveBeenCalledTimes(1);
  });

  it("accepts a claim with no body at all", async () => {
    const res = await POST(claim());
    expect(res.status).toBe(200);
  });

  it("still accepts the old body from a page loaded before the change", async () => {
    const res = await POST(claim(JSON.stringify({ ukAddress: true })));
    expect(res.status).toBe(200);
  });

  it("still refuses a spotter who has not cleared the gate", async () => {
    gate.prizeGate.mockReturnValue({ eligible: false, blocks: ["trust"] });
    const res = await POST(claim(JSON.stringify({})));
    expect(res.status).toBe(403);
    expect(prismaMock.pebblePurchase.create).not.toHaveBeenCalled();
  });
});
