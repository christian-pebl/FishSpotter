import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TrueSizeStrip } from "./TrueSizeStrip";
import type { ClaimPayload, SourcePayload } from "@/lib/references/payload";
import { SILHOUETTE_CALIBRATION, layoutStrip } from "@/lib/species-size/strip-layout";
import { formatLength } from "@/lib/species-size/true-size";
import type { TrueSizePayload } from "@/lib/species-size/true-size-payload";

const source = (id: string): SourcePayload => ({
  id,
  kind: "species-account",
  title: id,
  publisher: "MarLIN",
  citation: id,
});

const claim = (sourceId: string, quote: string): ClaimPayload => ({
  sourceIds: [sourceId],
  support: [{ sourceId, locator: "Description", quote }],
  evidenced: true,
});

const dab: TrueSizePayload = {
  figures: { measure: "length", typical: { form: "about", cm: 25 }, max: { cm: 42 } },
  silhouette: { src: "/silhouettes/flatfish.svg", credit: null },
};

describe("TrueSizeStrip", () => {
  it("draws the animal beside a hand and writes the sourced sentence under it", () => {
    const passage = "Most dab reach only 25 cm long but individuals up to 42 cm have been recorded";
    render(
      <TrueSizeStrip
        commonName="Dab"
        trueSize={dab}
        claims={{ "size:typical": claim("marlin", passage), "size:max": claim("marlin", passage) }}
        order={["marlin"]}
        allSources={[source("marlin")]}
      />,
    );
    expect(screen.getByRole("heading", { name: "How big it is" })).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: "Dab drawn at its usual size (25 cm), to scale with an adult hand, about 19 cm long.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Usually about 25 cm long, up to 42 cm\./)).toBeInTheDocument();
    // Both figures rest on one passage, so the sentence carries one marker.
    expect(screen.getAllByRole("button", { name: /for this statement/ })).toHaveLength(1);
  });

  it("cites each half of the sentence when the figures come from different sources", () => {
    render(
      <TrueSizeStrip
        commonName="Pollack"
        trueSize={{
          figures: {
            measure: "length",
            typical: { form: "about", cm: 75, lengthType: "total" },
            max: { cm: 130 },
          },
          silhouette: { src: "/silhouettes/forms/cod-like.svg", credit: null },
        }}
        claims={{
          "size:typical": claim("fishbase", "common length : 75.0 cm TL"),
          "size:max": claim("marlin", "can reach 130 cm"),
        }}
        order={["marlin", "fishbase"]}
        allSources={[source("marlin"), source("fishbase")]}
      />,
    );
    expect(screen.getAllByRole("button", { name: /for this statement/ })).toHaveLength(2);
    expect(screen.getByRole("img", { name: /adult person, about 1\.7 m tall/ })).toBeInTheDocument();
    expect(screen.getByText("The usual size is total length, snout to the tip of the tail.")).toBeInTheDocument();
  });

  it("puts a round scale bar under the drawing, draws nothing across the animal, and credits the outline", () => {
    const { container } = render(
      <TrueSizeStrip
        commonName="Edible crab"
        trueSize={{
          figures: { measure: "carapace-width", typical: { form: "up-to", cm: 15 }, max: { cm: 25 } },
          silhouette: {
            src: "/silhouettes/forms/broad-carapace.svg",
            credit: { author: "Jebulon", licence: "Public Domain Mark 1.0", url: "https://www.phylopic.org/x" },
          },
        }}
        claims={{ "size:typical": claim("marlin", "typically up to 15 cm"), "size:max": claim("marlin", "25 cm") }}
        order={["marlin"]}
        allSources={[source("marlin")]}
      />,
    );
    const expected = layoutStrip(SILHOUETTE_CALIBRATION["/silhouettes/forms/broad-carapace.svg"], 15, "hand").scaleBar;
    expect(screen.getByRole("img", { name: `Scale bar: ${formatLength(expected.lengthCm)}` })).toBeInTheDocument();
    // The only line in the drawing is the ground; nothing crosses the shell.
    expect(container.querySelectorAll("svg line")).toHaveLength(1);
    expect(screen.queryByText(/dark line/)).not.toBeInTheDocument();
    expect(screen.getByText(/Outline by Jebulon, Public Domain Mark 1\.0/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "PhyloPic" })).toHaveAttribute("href", "https://www.phylopic.org/x");
  });
});
