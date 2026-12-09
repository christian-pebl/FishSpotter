import { describe, expect, it } from "vitest";
import { readSizes } from "./read-size";

/**
 * Every case here is a phrasing taken from a passage the guide actually cites,
 * so the reader is tested on the sources it has to read, not on invented ones.
 */
describe("readSizes", () => {
  it("reads FishBase's max and common lengths with their length type, skipping reference numbers", () => {
    expect(
      readSizes(
        "Max length : 130 cm TL male/unsexed; (Ref. 35388); common length : 75.0 cm TL male/unsexed; (Ref. 3397)",
      ),
    ).toEqual([
      { role: "max", cm: 130, lengthType: "total" },
      { role: "typical", form: "about", cm: 75, lengthType: "total" },
    ]);
  });

  it("gives each figure the role of its own clause", () => {
    expect(readSizes("Most dab reach only 25 cm long but individuals up to 42 cm have been recorded")).toEqual([
      { role: "typical", form: "about", cm: 25 },
      { role: "max", cm: 42 },
    ]);
    expect(readSizes("Maximum length 50 cm but usually about 30 cm")).toEqual([
      { role: "max", cm: 50 },
      { role: "typical", form: "about", cm: 30 },
    ]);
  });

  it("reads the field-key convention 'up to A (B) mm' as usually up to A, at most B", () => {
    expect(readSizes("Carapace length up to 16 (28) mm")).toEqual([
      { role: "typical", form: "up-to", cm: 1.6 },
      { role: "max", cm: 2.8 },
    ]);
  });

  it("reads a stated span as a usual range, whatever the verb", () => {
    expect(readSizes("Length: 72-80cm")).toEqual([{ role: "typical", form: "range", fromCm: 72, toCm: 80 }]);
    expect(readSizes("Adults are usually 10-12 cm in length")).toEqual([
      { role: "typical", form: "range", fromCm: 10, toCm: 12 },
    ]);
    expect(readSizes("grow up to 1.2 to 2 metres long")).toEqual([
      { role: "typical", form: "range", fromCm: 120, toCm: 200 },
    ]);
    // An en dash, as sources print ranges.
    expect(readSizes(`measuring 4 ${String.fromCharCode(0x2013)} 8 cm across the carapace`)).toEqual([
      { role: "typical", form: "range", fromCm: 4, toCm: 8 },
    ]);
  });

  it("reads usual upper bounds as up-to, not as a maximum", () => {
    expect(readSizes("usually less than 15 cm")).toEqual([{ role: "typical", form: "up-to", cm: 15 }]);
    expect(readSizes("typically up to 15 cm")).toEqual([{ role: "typical", form: "up-to", cm: 15 }]);
    expect(readSizes("more typically to 35 mm diameter")).toEqual([{ role: "typical", form: "up-to", cm: 3.5 }]);
  });

  it("reads maxima", () => {
    expect(readSizes("Adults can grow up to 2.3 m long")).toEqual([{ role: "max", cm: 230 }]);
    expect(readSizes("exceptional specimens can reach 90 cm")).toEqual([{ role: "max", cm: 90 }]);
  });

  it("reads plain and statistical descriptions as a usual size", () => {
    expect(readSizes("about 51 mm wide")).toEqual([{ role: "typical", form: "about", cm: 5.1 }]);
    expect(readSizes("mean ± SD diameter of 4.5 (± 1.2) cm")).toEqual([
      { role: "typical", form: "about", cm: 4.5 },
    ]);
    expect(readSizes("the mean body size of mature animals was similar in both sexes (ca. 15 mm)")).toEqual([
      { role: "typical", form: "about", cm: 1.5 },
    ]);
  });

  it("converts units without float noise", () => {
    expect(readSizes("up to 64 mm")).toEqual([{ role: "max", cm: 6.4 }]);
    expect(readSizes("up to 2.75 m")).toEqual([{ role: "max", cm: 275 }]);
  });

  it("skips numbers that are not sizes, and leaves a size with no cue unclassified", () => {
    expect(readSizes("first described in 1966, it reaches 30 cm")).toEqual([{ role: "max", cm: 30 }]);
    expect(readSizes("a shell 2 cm broad")).toEqual([{ role: "unclassified", cm: 2 }]);
    expect(readSizes("about half that size")).toEqual([]);
  });
});
