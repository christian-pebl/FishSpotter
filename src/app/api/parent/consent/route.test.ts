// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A parent agreeing to the prize no longer has to confirm a UK address. Until
 * 8 Dec 2026 a prize consent without { ukAddress: true } was refused; we now
 * post anywhere. Confirming they are the parent or carer is still required.
 */

const consent = vi.hoisted(() => ({
  createManageToken: vi.fn(),
  declineConsent: vi.fn(),
  findPendingConsentByToken: vi.fn(),
  grantConsent: vi.fn(),
}));
const rateLimit = vi.hoisted(() => ({ checkAuthRateLimit: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/client-ip", () => ({ clientIpKey: () => "test-ip" }));
vi.mock("@/lib/rate-limit", () => rateLimit);
vi.mock("@/lib/parental-consent", () => consent);

import { POST } from "./route";

const ORIGIN = "https://www.fishspotter.app";
const TOKEN = "a".repeat(64);

function answer(body: Record<string, unknown>): Request {
  return new Request(`${ORIGIN}/api/parent/consent`, {
    method: "POST",
    headers: { host: "www.fishspotter.app", origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  rateLimit.checkAuthRateLimit.mockResolvedValue(true);
  consent.findPendingConsentByToken.mockResolvedValue({
    id: "c1",
    purpose: "prize",
    parentEmail: "parent@example.com",
  });
  consent.grantConsent.mockResolvedValue(undefined);
  consent.createManageToken.mockResolvedValue("m".repeat(64));
});

describe("POST /api/parent/consent, prize posted anywhere", () => {
  it("agrees to the prize without a UK address", async () => {
    const res = await POST(answer({ token: TOKEN, decision: "grant", confirmParent: true }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, decision: "grant", purpose: "prize" });
    expect(consent.grantConsent).toHaveBeenCalledWith(
      {},
      "c1",
      { ukAddressConfirmed: false },
      expect.any(Date),
    );
  });

  it("still records the UK address from a page loaded before the change", async () => {
    const res = await POST(
      answer({ token: TOKEN, decision: "grant", confirmParent: true, ukAddress: true }),
    );
    expect(res.status).toBe(200);
    expect(consent.grantConsent).toHaveBeenCalledWith(
      {},
      "c1",
      { ukAddressConfirmed: true },
      expect.any(Date),
    );
  });

  it("still needs the parent to confirm they are the parent or carer", async () => {
    const res = await POST(answer({ token: TOKEN, decision: "grant" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "confirm-parent" });
    expect(consent.grantConsent).not.toHaveBeenCalled();
  });
});
