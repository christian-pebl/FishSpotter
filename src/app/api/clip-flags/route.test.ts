// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/clip-flags: a private flag from a spotter who cannot comment.
 *
 * The properties that matter: only spotters turned away from comments for who
 * they are may flag, only on a clip they have answered, and the stored row
 * names the clip and the reason and nothing about the sender.
 */

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  answer: { findFirst: vi.fn() },
  clipFlag: { create: vi.fn() },
}));
const session = vi.hoisted(() => ({ value: null as null | { user: { id: string } } }));
const limiter = vi.hoisted(() => ({ ok: true }));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => session.value) }));
vi.mock("@/lib/csrf", () => ({ assertSameOrigin: vi.fn(() => true) }));
vi.mock("@/lib/rate-limit", () => ({ checkFlagRateLimit: vi.fn(async () => limiter.ok) }));

import { POST } from "./route";

function post(body: unknown = { snippetId: "clip1", reason: "wrong-track" }) {
  return POST(
    new Request("https://www.fishspotter.app/api/clip-flags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/clip-flags", () => {
  beforeEach(() => {
    session.value = { user: { id: "kid1" } };
    limiter.ok = true;
    prismaMock.user.findUnique.mockResolvedValue({ isGuest: true, ageBracket: "under_13" });
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    prismaMock.clipFlag.create.mockResolvedValue({ id: "f1" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("stores the clip and the reason, and nothing about the sender", async () => {
    const res = await post();
    expect(res.status).toBe(201);
    expect(prismaMock.clipFlag.create).toHaveBeenCalledTimes(1);
    const { data } = prismaMock.clipFlag.create.mock.calls[0][0];
    expect(data).toEqual({ snippetId: "clip1", reason: "wrong-track" });
    expect(JSON.stringify(data)).not.toContain("kid1");
  });

  it.each([
    ["an under-13 guest", { isGuest: true, ageBracket: "under_13" }],
    ["an adult guest", { isGuest: true, ageBracket: "18_plus" }],
    ["an account not yet asked its age", { isGuest: false, ageBracket: null }],
  ])("lets %s flag", async (_label, me) => {
    prismaMock.user.findUnique.mockResolvedValue(me);
    expect((await post()).status).toBe(201);
  });

  it("sends anyone who can comment to the comment box instead", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ isGuest: false, ageBracket: "18_plus" });
    const res = await post();
    expect(res.status).toBe(403);
    expect(prismaMock.clipFlag.create).not.toHaveBeenCalled();
  });

  it("needs the spotter's own call on the clip first", async () => {
    prismaMock.answer.findFirst.mockResolvedValue(null);
    expect((await post()).status).toBe(403);
    expect(prismaMock.clipFlag.create).not.toHaveBeenCalled();
  });

  it("refuses free text and unknown reasons", async () => {
    expect((await post({ snippetId: "clip1", reason: "note" })).status).toBe(400);
    expect(
      (await post({ snippetId: "clip1", reason: "unclear", body: "my name is" })).status,
    ).toBe(400);
    expect(prismaMock.clipFlag.create).not.toHaveBeenCalled();
  });

  it("needs a session", async () => {
    session.value = null;
    expect((await post()).status).toBe(401);
  });

  it("is rate limited", async () => {
    limiter.ok = false;
    expect((await post()).status).toBe(429);
    expect(prismaMock.clipFlag.create).not.toHaveBeenCalled();
  });
});
