import { describe, expect, it } from "vitest";
import { CATALOGUE } from "@/lib/idguide/catalogue";
import { silhouetteSrcFor, speciesSilhouetteSrc } from "./silhouette";

describe("species silhouettes", () => {
  it("draws fish by family gestalt, not by where they swim", () => {
    expect(speciesSilhouetteSrc("Scyliorhinus canicula")).toBe("/silhouettes/forms/shark.svg");
    expect(speciesSilhouetteSrc("Pholis gunnellus")).toBe("/silhouettes/forms/long-skinny.svg");
    expect(speciesSilhouetteSrc("Gobiusculus flavescens")).toBe("/silhouettes/forms/bottom-sitter.svg");
  });

  it("falls back to the shape class's own outline", () => {
    expect(speciesSilhouetteSrc("Pleuronectes platessa")).toBe("/silhouettes/flatfish.svg");
  });

  it("gives every catalogue species an outline", () => {
    const none = Object.keys(CATALOGUE).filter((sci) => !speciesSilhouetteSrc(sci));
    expect(none).toEqual([]);
  });

  it("draws nothing when no shape class was picked", () => {
    expect(silhouetteSrcFor(null, "Pleuronectes platessa")).toBeNull();
  });
});
