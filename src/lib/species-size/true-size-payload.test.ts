import { describe, expect, it } from "vitest";
import bodyformCredits from "@/data/bodyform-silhouette-credits.json";
import { SPECIES_SIZES } from "./true-size";
import { buildTrueSize, silhouetteCredit, trueSizeSilhouetteSrc } from "./true-size-payload";

describe("silhouette credit", () => {
  it("credits outsiders' outlines and not PEBL's own", () => {
    expect(silhouetteCredit("/silhouettes/forms/cod-like.svg")).toBeNull();
    expect(silhouetteCredit("/silhouettes/flatfish.svg")).toBeNull();
    expect(silhouetteCredit("/silhouettes/forms/seal.svg")).toEqual({
      author: "Jakovche",
      licence: "CC BY-SA 3.0",
      url: "https://www.phylopic.org/images/64c27f60-ffbf-4ee8-ae1e-726042c477ff",
    });
    expect(silhouetteCredit("/silhouettes/crab.svg")).toMatchObject({
      author: "H. Filhol (vectorized by T. Michael Keesey)",
      licence: "Public Domain Mark 1.0",
    });
    expect(silhouetteCredit("/silhouettes/forms/swimming.svg")?.author).toBe("an anonymous artist");
  });

  it("credits every share-alike outline the strip draws", () => {
    const shareAlike = new Set(
      Object.entries(bodyformCredits as Record<string, { license: string }>)
        .filter(([, c]) => c.license.includes("BY-SA"))
        .map(([k]) => `/silhouettes/forms/${k}.svg`),
    );
    for (const sci of Object.keys(SPECIES_SIZES)) {
      const src = trueSizeSilhouetteSrc(sci)!;
      if (shareAlike.has(src)) expect(silhouetteCredit(src)?.licence, sci).toBe("CC BY-SA 3.0");
    }
  });

  it("draws Majoidea as a spider crab seen from above, not the Japanese giant", () => {
    expect(trueSizeSilhouetteSrc("Majoidea")).toBe("/silhouettes/crab.svg");
    expect(trueSizeSilhouetteSrc("Macropodia")).toBe("/silhouettes/forms/spider.svg");
  });
});

describe("buildTrueSize", () => {
  const both = { "size:typical": { evidenced: true }, "size:max": { evidenced: true } };

  it("hands over only the figures whose claims are evidenced", () => {
    expect(buildTrueSize("Limanda limanda", both)?.figures).toEqual({
      measure: "length",
      typical: { form: "about", cm: 25 },
      max: { cm: 42 },
    });
    expect(buildTrueSize("Limanda limanda", { "size:typical": { evidenced: true } })?.figures.max).toBeUndefined();
    expect(
      buildTrueSize("Limanda limanda", { "size:typical": { evidenced: false }, "size:max": { evidenced: true } })
        ?.figures.typical,
    ).toBeUndefined();
  });

  it("gives no strip without an evidenced figure, or without a figure at all", () => {
    expect(buildTrueSize("Limanda limanda", {})).toBeNull();
    expect(buildTrueSize("Homarus gammarus", both)).toBeNull();
  });

  it("says when a group's figures belong to its representative species", () => {
    expect(buildTrueSize("Majoidea", both)?.figures.representative).toEqual({
      scientificName: "Hyas araneus",
      commonName: "great spider crab",
    });
  });
});
