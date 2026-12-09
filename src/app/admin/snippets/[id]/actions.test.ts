// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The admin reference editor sets a clip's reference and unlocks the species
 * for spotters who named it. It must never write `Answer.isCorrect` (owned by
 * the consensus cron, "matched the community leader") nor `Answer.points`
 * (live Pebbles). Until 8 Dec 2026 it re-judged every answer's verdict, which
 * left reference verdicts on unsettled clips.
 */

const prismaMock = vi.hoisted(() => ({
  snippet: { findUnique: vi.fn(), update: vi.fn((args: unknown) => ({ op: "snippet.update", args })) },
  answer: {
    findMany: vi.fn(),
    update: vi.fn((args: unknown) => ({ op: "answer.update", args })),
    updateMany: vi.fn((args: unknown) => ({ op: "answer.updateMany", args })),
  },
  unlockedSpecies: { createMany: vi.fn((args: unknown) => ({ op: "unlockedSpecies.createMany", args })) },
  speciesAlias: { findMany: vi.fn(async () => []) },
  $transaction: vi.fn(async (ops: unknown[]) => ops),
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/admin", () => ({ requireAdminSession: vi.fn(async () => ({})) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { setSnippetReference } from "./actions";

const ANSWERS = [
  { id: "a1", userId: "u1", chosenOption: "Dragonet" },
  { id: "a2", userId: "u2", chosenOption: "dragonet" },
  { id: "a3", userId: "u3", chosenOption: "Grey gurnard" },
];

describe("setSnippetReference", () => {
  beforeEach(() => {
    prismaMock.snippet.findUnique.mockResolvedValue({ id: "clip1" });
    prismaMock.answer.findMany.mockResolvedValue(ANSWERS);
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("saves the reference and unlocks the species, without touching any answer", async () => {
    const result = await setSnippetReference("clip1", "Callionymus lyra");

    expect(result).toEqual({ answers: 3, matched: 2, unlocked: 2 });
    expect(prismaMock.snippet.update).toHaveBeenCalledWith({
      where: { id: "clip1" },
      data: { staffAnswer: "Callionymus lyra" },
    });
    expect(prismaMock.unlockedSpecies.createMany).toHaveBeenCalledWith({
      data: [
        { userId: "u1", scientificName: "Callionymus lyra" },
        { userId: "u2", scientificName: "Callionymus lyra" },
      ],
      skipDuplicates: true,
    });
    // The verdict and the Pebbles belong to the consensus cron.
    expect(prismaMock.answer.update).not.toHaveBeenCalled();
    expect(prismaMock.answer.updateMany).not.toHaveBeenCalled();
  });

  it("clears the reference to a community clip without touching any answer", async () => {
    const result = await setSnippetReference("clip1", null);

    expect(result).toEqual({ answers: 3, matched: 0, unlocked: 0 });
    expect(prismaMock.snippet.update).toHaveBeenCalledWith({
      where: { id: "clip1" },
      data: { staffAnswer: null },
    });
    expect(prismaMock.unlockedSpecies.createMany).not.toHaveBeenCalled();
    expect(prismaMock.answer.update).not.toHaveBeenCalled();
  });

  it("refuses a reference that is not a catalogue species", async () => {
    await expect(setSnippetReference("clip1", "Sea monster")).rejects.toThrow(/catalogue species/);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
