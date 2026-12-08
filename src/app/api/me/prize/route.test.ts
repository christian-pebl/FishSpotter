// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ current: null as null | { user: { id?: string } } }));
const loader = vi.hoisted(() => ({ loadPrizePing: vi.fn() }));

vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => session.current) }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/prize-ping-server", () => loader);

import { GET } from "./route";

describe("GET /api/me/prize", () => {
  afterEach(() => {
    session.current = null;
    vi.clearAllMocks();
  });

  it("tells a signed-out visitor nothing and reads no data", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ show: false, steps: [], contact: "you" });
    expect(loader.loadPrizePing).not.toHaveBeenCalled();
  });

  it("returns the signed-in spotter's own message", async () => {
    session.current = { user: { id: "u1" } };
    const ping = { show: true, steps: [{ id: "age", met: true, label: "Age given" }], contact: "you" };
    loader.loadPrizePing.mockResolvedValue(ping);
    const res = await GET();
    expect(await res.json()).toEqual(ping);
    expect(loader.loadPrizePing.mock.calls[0][1]).toBe("u1");
  });

  it("never lets a shared cache keep a response", async () => {
    const signedOut = await GET();
    session.current = { user: { id: "u1" } };
    loader.loadPrizePing.mockResolvedValue({ show: false, steps: [], contact: "you" });
    const signedIn = await GET();
    for (const res of [signedOut, signedIn]) {
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
  });
});
