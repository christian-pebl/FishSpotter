import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import {
  CERTIFICATE_SPECIES,
  artFor,
  formatCertificateNumber,
  planAwards,
  speciesForNumber,
} from "@/lib/certificates";

describe("CERTIFICATE_SPECIES", () => {
  it("names only catalogue species, each once", () => {
    const names = CERTIFICATE_SPECIES.map((s) => s.scientificName);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(CATALOGUE[name], name).toBeDefined();
  });

  it("points every species at artwork that exists and fits inside the inner ring", () => {
    for (const { scientificName, art } of CERTIFICATE_SPECIES) {
      expect(existsSync(path.join(process.cwd(), "public", art.src)), `${scientificName}: ${art.src}`).toBe(true);
      // The inner teal ring is r = 49 about (120, 96). The box's corners may
      // poke past it (silhouettes rarely fill a corner), its edges may not.
      expect(Math.abs(art.cx - 120) + art.w / 2, scientificName).toBeLessThanOrEqual(49);
      expect(Math.abs(art.cy - 96) + art.h / 2, scientificName).toBeLessThanOrEqual(49);
    }
  });
});

describe("speciesForNumber", () => {
  it("gives the first ten numbers ten different species, in list order", () => {
    const first = Array.from({ length: 10 }, (_, i) => speciesForNumber(i + 1));
    expect(first).toEqual(CERTIFICATE_SPECIES.map((s) => s.scientificName));
    expect(speciesForNumber(1)).toBe("Labrus bergylta");
    expect(speciesForNumber(10)).toBe("Pleuronectes platessa");
  });

  it("starts the list again after the last species", () => {
    expect(speciesForNumber(CERTIFICATE_SPECIES.length + 1)).toBe(speciesForNumber(1));
  });
});

describe("artFor", () => {
  it("draws a species that has left the list with the first entry's art", () => {
    expect(artFor("Gadus morhua").src).toBe("/certificate/atlantic-cod.svg");
    expect(artFor("Not a species")).toEqual(CERTIFICATE_SPECIES[0].art);
  });
});

describe("formatCertificateNumber", () => {
  it("pads to three digits and no further", () => {
    expect(formatCertificateNumber(7)).toBe("007");
    expect(formatCertificateNumber(42)).toBe("042");
    expect(formatCertificateNumber(1234)).toBe("1234");
  });
});

describe("planAwards", () => {
  const at = (iso: string) => new Date(iso);

  it("numbers after the highest held, earliest to reach ten species first", () => {
    const plan = planAwards(
      [
        { userId: "c", reachedSpeciesAt: at("2026-11-02") },
        { userId: "a", reachedSpeciesAt: at("2026-10-01") },
        { userId: "b", reachedSpeciesAt: at("2026-10-15") },
      ],
      4,
    );
    expect(plan.map((p) => [p.number, p.userId])).toEqual([
      [5, "a"],
      [6, "b"],
      [7, "c"],
    ]);
    expect(plan.map((p) => p.scientificName)).toEqual([
      speciesForNumber(5),
      speciesForNumber(6),
      speciesForNumber(7),
    ]);
  });

  it("breaks a tie on the date by user id, so a rerun numbers the same way", () => {
    const same = at("2026-10-01T09:00:00Z");
    const plan = planAwards(
      [
        { userId: "zed", reachedSpeciesAt: same },
        { userId: "amy", reachedSpeciesAt: same },
      ],
      0,
    );
    expect(plan.map((p) => p.userId)).toEqual(["amy", "zed"]);
    expect(plan[0].number).toBe(1);
  });

  it("plans nothing when nobody is new", () => {
    expect(planAwards([], 7)).toEqual([]);
  });
});
