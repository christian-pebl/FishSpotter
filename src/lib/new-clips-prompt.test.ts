import { describe, expect, it } from "vitest";
import { NEW_CLIPS_PROMPT_AT_IDS, promptMoment, promptStorageKey } from "./new-clips-prompt";

describe("promptMoment", () => {
  it("treats a First Sighting as a win whatever the count", () => {
    expect(promptMoment({ answerCount: 1, firstSighting: true })).toBe("first-sighting");
  });

  it("treats the fifth ID as a win", () => {
    expect(NEW_CLIPS_PROMPT_AT_IDS).toBe(5);
    expect(promptMoment({ answerCount: 4, firstSighting: false })).toBeNull();
    expect(promptMoment({ answerCount: 5, firstSighting: false })).toBe("milestone");
  });

  it("still offers a spotter already past five, on their next ID", () => {
    expect(promptMoment({ answerCount: 40, firstSighting: false })).toBe("milestone");
  });
});

describe("promptStorageKey", () => {
  it("is per account, so a shared device still asks the second spotter", () => {
    expect(promptStorageKey("a")).not.toBe(promptStorageKey("b"));
  });
});
