// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Blind submission, pinned through the real handler.
 *
 * The crowd is the authority on this app, so the community histogram is the
 * answer. Until 11 Nov 2026 this route returned it to anyone who asked, signed
 * in or not, and marked that response publicly cacheable. These tests hold the
 * two halves of the fix: the histogram goes only to a spotter who has already
 * answered this clip, and no response from this route may be stored by a
 * shared cache (the CDN keys on the URL, not on who is asking).
 */

const session = vi.hoisted(() => ({
  current: null as null | { user: { id?: string } },
}));
const prismaMock = vi.hoisted(() => ({
  snippet: { findUnique: vi.fn() },
  speciesNameMap: { findUnique: vi.fn() },
  speciesAlias: { findMany: vi.fn(async () => []) },
  answer: { findFirst: vi.fn(), findMany: vi.fn() },
}));

vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => session.current) }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { GET } from "./route";

const SNIPPET_ID = "clip1";

/** The clip's reference identification: a label, so it must not leak. */
const REFERENCE = "Velvet crab";

/** Seven answers on the clip: six agree, one does not. */
const CROWD = [
  ...Array.from({ length: 6 }, () => ({ chosenOption: "Ballan wrasse", isCorrect: null })),
  { chosenOption: "Crab", isCorrect: null },
];

function get(id = SNIPPET_ID) {
  return GET(new Request(`https://www.fishspotter.app/api/snippets/${id}/stats`), {
    params: Promise.resolve({ id }),
  });
}

/** True when a shared cache (CDN, proxy) is allowed to keep this response. */
function sharedCacheMayStore(res: Response): boolean {
  const cc = (res.headers.get("cache-control") ?? "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;
  return true;
}

describe("GET /api/snippets/[id]/stats", () => {
  beforeEach(() => {
    session.current = null;
    prismaMock.snippet.findUnique.mockResolvedValue({ id: SNIPPET_ID, staffAnswer: REFERENCE });
    prismaMock.answer.findFirst.mockResolvedValue(null);
    prismaMock.answer.findMany.mockResolvedValue(CROWD);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("gives a signed-out visitor no histogram, and never reads the database", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ gated: true, total: 0, stats: [] });
    // The leak was the species name itself, so check the raw body too.
    expect(text).not.toContain("wrasse");
    expect(text).not.toContain("consensus");
    // Nor the clip's reference identification, under any key.
    expect(text).not.toContain("staffAnswer");
    expect(text).not.toContain("hasReference");
    expect(text).not.toContain(REFERENCE);

    expect(prismaMock.snippet.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.answer.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.answer.findMany).not.toHaveBeenCalled();
  });

  it("gives a signed-in spotter who has NOT answered this clip no histogram", async () => {
    session.current = { user: { id: "u1" } };
    const res = await get();
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ gated: true, total: 0, stats: [] });
    expect(text).not.toContain("wrasse");
    // The route read the clip (it needs it for the 404), but its reference
    // identification must not be in what it sent back.
    expect(text).not.toContain("staffAnswer");
    expect(text).not.toContain("hasReference");
    expect(text).not.toContain(REFERENCE);

    // The gate asked about THIS spotter on THIS clip...
    expect(prismaMock.answer.findFirst).toHaveBeenCalledWith({
      where: { userId: "u1", snippetId: SNIPPET_ID },
      select: { id: true },
    });
    // ...and the crowd's answers were never loaded.
    expect(prismaMock.answer.findMany).not.toHaveBeenCalled();
  });

  it("treats a session with no user id as signed out", async () => {
    session.current = { user: {} };
    const res = await get();
    expect(await res.json()).toEqual({ gated: true, total: 0, stats: [] });
    expect(prismaMock.answer.findMany).not.toHaveBeenCalled();
  });

  it("gives a spotter who has answered the histogram and the consensus state", async () => {
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });

    const res = await get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.gated).toBeUndefined();
    expect(body.total).toBe(7);
    expect(body.stats).toEqual([
      { option: "Ballan wrasse", count: 6, percent: 86 },
      { option: "Crab", count: 1, percent: 14 },
    ]);
    expect(body.consensus).toMatchObject({
      spotters: 7,
      leader: { option: "Ballan wrasse", users: 6 },
    });
  });

  it("gives a spotter who has answered the clip's reference identification", async () => {
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });

    const body = await (await get()).json();
    expect(body.staffAnswer).toBe(REFERENCE);
    expect(body.hasReference).toBe(true);
  });

  it("reports no reference for an answered clip that has none yet", async () => {
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    prismaMock.snippet.findUnique.mockResolvedValue({ id: SNIPPET_ID, staffAnswer: null });

    const body = await (await get()).json();
    expect(body.staffAnswer).toBeNull();
    expect(body.staffAnswerScientific).toBeNull();
    expect(body.hasReference).toBe(false);
    // Nothing to look up, so the name map is never asked.
    expect(prismaMock.speciesNameMap.findUnique).not.toHaveBeenCalled();
  });

  it("gives an answered spotter the reference's scientific name, looked up by its common name", async () => {
    // The reveal's species gallery needs it. It used to come from /probability,
    // which the edge serves from one shared copy (a session cookie made no
    // difference on production), so a signed-in spotter never received it.
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    prismaMock.speciesNameMap.findUnique.mockResolvedValue({ scientificName: "Necora puber" });

    const body = await (await get()).json();
    expect(body.staffAnswerScientific).toBe("Necora puber");
    // Looked up by the normalised common name, as the old route did.
    expect(prismaMock.speciesNameMap.findUnique).toHaveBeenCalledTimes(1);
    expect(prismaMock.speciesNameMap.findUnique.mock.calls[0][0].where.commonName).toBe("velvet crab");
  });

  it("returns a null scientific name when the common name is not in the map", async () => {
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    prismaMock.speciesNameMap.findUnique.mockResolvedValue(null);

    const body = await (await get()).json();
    expect(body.staffAnswer).toBe(REFERENCE);
    expect(body.staffAnswerScientific).toBeNull();
  });

  it("falls back to the catalogue when the name map has no row for the reference", async () => {
    // Measured 8 Dec 2026: the name map had no row for Dragonet, so a clip
    // referenced "Dragonet" showed the name on the reveal but no photos.
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    prismaMock.snippet.findUnique.mockResolvedValue({ id: SNIPPET_ID, staffAnswer: "Dragonet" });
    prismaMock.speciesNameMap.findUnique.mockResolvedValue(null);

    const body = await (await get()).json();
    expect(body.staffAnswer).toBe("Dragonet");
    expect(body.staffAnswerScientific).toBe("Callionymus lyra");
  });

  it("resolves a binomial reference the name map lacks to itself", async () => {
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    prismaMock.snippet.findUnique.mockResolvedValue({ id: SNIPPET_ID, staffAnswer: "Ctenolabrus rupestris" });
    prismaMock.speciesNameMap.findUnique.mockResolvedValue(null);

    const body = await (await get()).json();
    expect(body.staffAnswerScientific).toBe("Ctenolabrus rupestris");
  });

  it("returns no scientific name for a coarse shape-word reference", async () => {
    // "Jellyfish" names no single species, so there is nothing to picture.
    session.current = { user: { id: "u1" } };
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    prismaMock.snippet.findUnique.mockResolvedValue({ id: SNIPPET_ID, staffAnswer: "Jellyfish" });
    prismaMock.speciesNameMap.findUnique.mockResolvedValue({ scientificName: null });

    const body = await (await get()).json();
    expect(body.staffAnswer).toBe("Jellyfish");
    expect(body.staffAnswerScientific).toBeNull();
  });

  it("never carries the scientific name unless the spotter has answered", async () => {
    prismaMock.speciesNameMap.findUnique.mockResolvedValue({ scientificName: "Necora puber" });
    const bodies = [await (await get()).text()];
    session.current = { user: { id: "u1" } };
    bodies.push(await (await get()).text());
    for (const text of bodies) {
      expect(text).not.toContain("staffAnswerScientific");
      expect(text).not.toContain("Necora");
    }
    expect(prismaMock.speciesNameMap.findUnique).not.toHaveBeenCalled();
  });

  it("keeps the reference identification off every response that is not an answered 200", async () => {
    // Signed out, signed in but not answered, and not found: none may carry it.
    const bodies: string[] = [];
    bodies.push(await (await get()).text());

    session.current = { user: { id: "u1" } };
    bodies.push(await (await get()).text());

    prismaMock.snippet.findUnique.mockResolvedValue(null);
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    bodies.push(await (await get("nope")).text());

    for (const text of bodies) {
      expect(text).not.toContain("staffAnswer");
      expect(text).not.toContain(REFERENCE);
    }
  });

  it("answers 404 for a clip that does not exist, to a signed-in spotter", async () => {
    session.current = { user: { id: "u1" } };
    prismaMock.snippet.findUnique.mockResolvedValue(null);
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });

    const res = await get("nope");
    expect(res.status).toBe(404);
    expect(prismaMock.answer.findMany).not.toHaveBeenCalled();
  });

  it("never lets a shared cache store any response", async () => {
    // Signed out.
    expect(sharedCacheMayStore(await get())).toBe(false);

    // Signed in, not answered.
    session.current = { user: { id: "u1" } };
    expect(sharedCacheMayStore(await get())).toBe(false);

    // Signed in, answered: this is the response that carries the histogram.
    prismaMock.answer.findFirst.mockResolvedValue({ id: "a1" });
    const answered = await get();
    expect(sharedCacheMayStore(answered)).toBe(false);
    expect(answered.headers.get("cache-control")).toBe("private, no-store");

    // Not found.
    prismaMock.snippet.findUnique.mockResolvedValue(null);
    expect(sharedCacheMayStore(await get("nope"))).toBe(false);
  });
});
