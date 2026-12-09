import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { takeCertificatePing } from "./certificate-ping-server";
import { NO_CERTIFICATE_PING } from "./certificate-ping";

const NOW = new Date("2026-12-09T12:00:00Z");

function mockPrisma(opts: {
  cert?: { number: number; scientificName: string; seenAt: Date | null } | null;
  stampCount?: number;
  error?: { code?: string; message?: string };
}) {
  const findUnique = vi.fn(async () => {
    if (opts.error) throw Object.assign(new Error(opts.error.message ?? "boom"), opts.error);
    return opts.cert ?? null;
  });
  const updateMany = vi.fn(async () => ({ count: opts.stampCount ?? 1 }));
  return { prisma: { certificate: { findUnique, updateMany } } as unknown as PrismaClient, findUnique, updateMany };
}

describe("takeCertificatePing", () => {
  it("tells a holder once, with the number, species and their profile link", async () => {
    const m = mockPrisma({ cert: { number: 7, scientificName: "Aurelia aurita", seenAt: null } });
    const ping = await takeCertificatePing(m.prisma, "u7", NOW);
    expect(ping).toEqual({
      show: true,
      number: 7,
      scientificName: "Aurelia aurita",
      commonName: "Moon Jellyfish",
      profileUrl: "/u/u7",
    });
    expect(m.updateMany).toHaveBeenCalledWith({ where: { userId: "u7", seenAt: null }, data: { seenAt: NOW } });
  });

  it("says nothing to a holder who has already been told", async () => {
    const m = mockPrisma({ cert: { number: 7, scientificName: "Aurelia aurita", seenAt: new Date("2026-12-09") } });
    expect(await takeCertificatePing(m.prisma, "u7", NOW)).toEqual(NO_CERTIFICATE_PING);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("says nothing to a spotter without a certificate", async () => {
    const m = mockPrisma({ cert: null });
    expect(await takeCertificatePing(m.prisma, "u1", NOW)).toEqual(NO_CERTIFICATE_PING);
  });

  it("gives the tab that loses the stamp race nothing", async () => {
    const m = mockPrisma({ cert: { number: 3, scientificName: "Scomber scombrus", seenAt: null }, stampCount: 0 });
    expect(await takeCertificatePing(m.prisma, "u3", NOW)).toEqual(NO_CERTIFICATE_PING);
  });

  it("treats a missing table or column (schema not pushed yet) as no message", async () => {
    for (const code of ["P2021", "P2022"]) {
      const m = mockPrisma({ error: { code } });
      expect(await takeCertificatePing(m.prisma, "u1", NOW)).toEqual(NO_CERTIFICATE_PING);
    }
  });

  it("lets any other database error through", async () => {
    const m = mockPrisma({ error: { code: "P1001", message: "unreachable" } });
    await expect(takeCertificatePing(m.prisma, "u1", NOW)).rejects.toThrow("unreachable");
  });
});
