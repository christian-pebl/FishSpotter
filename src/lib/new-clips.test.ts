import { describe, expect, it } from "vitest";
import {
  collectSiteNames,
  describeSites,
  leadWithNewClips,
  newClipBaseline,
  newSinceLastVisit,
  pluraliseClips,
  previousVisitEnd,
  VISIT_GAP_MS,
  shortSiteName,
} from "@/lib/new-clips";

describe("newClipBaseline", () => {
  const createdAt = new Date("2026-07-01T00:00:00Z");

  it("uses the feed-seen stamp when present", () => {
    const lastFeedSeenAt = new Date("2026-08-01T00:00:00Z");
    expect(newClipBaseline({ lastFeedSeenAt, createdAt })).toEqual(lastFeedSeenAt);
  });

  it("falls back to account creation so pre-existing users see no backlog", () => {
    expect(newClipBaseline({ lastFeedSeenAt: null, createdAt })).toEqual(createdAt);
  });

  it("treats an absent field the same as null", () => {
    expect(newClipBaseline({ createdAt })).toEqual(createdAt);
  });
});

describe("describeSites", () => {
  it("is empty for no sites", () => {
    expect(describeSites([])).toBe("");
  });

  it("names a single site bare", () => {
    expect(describeSites(["Loch Sunart"])).toBe("Loch Sunart");
  });

  it("joins two sites with 'and'", () => {
    expect(describeSites(["Loch Sunart", "Bideford Bay"])).toBe(
      "Loch Sunart and Bideford Bay",
    );
  });

  it("joins three sites with a comma then 'and'", () => {
    expect(describeSites(["A", "B", "C"])).toBe("A, B and C");
  });

  it("collapses the tail past the cap", () => {
    expect(describeSites(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more");
  });

  it("honours a custom cap", () => {
    expect(describeSites(["A", "B", "C"], 1)).toBe("A and 2 more");
  });
});

describe("shortSiteName", () => {
  it("leads with the farm and keeps only the place name from a full location string", () => {
    expect(shortSiteName("Bideford Bay, North Devon, UK")).toBe("Algapelago · Bideford Bay");
    expect(shortSiteName("Pabay, Inner Sound, Isle of Skye, Scotland, UK")).toBe(
      "Kelp Crofters · Pabay",
    );
  });

  it("keeps only the place name for a site that is not a farm", () => {
    expect(shortSiteName("Dale Bay, Pembrokeshire, Wales, UK")).toBe("Dale Bay");
  });

  it("passes through a site that is already just a place", () => {
    expect(shortSiteName("Loch Sunart")).toBe("Loch Sunart");
  });

  it("is empty for empty input", () => {
    expect(shortSiteName("")).toBe("");
    expect(shortSiteName("   ")).toBe("");
  });
});

describe("collectSiteNames", () => {
  it("dedupes on the place name, not the full string", () => {
    expect(
      collectSiteNames([
        { site: "Bideford Bay, North Devon, UK" },
        { site: "Bideford Bay, Devon" },
        { site: "Loch Sunart, Western Highlands, UK" },
      ]),
    ).toEqual(["Algapelago · Bideford Bay", "Atlantic Mariculture · Loch Sunart"]);
  });

  it("preserves the order given (callers pass newest first)", () => {
    expect(
      collectSiteNames([{ site: "B, x" }, { site: "A, y" }]),
    ).toEqual(["B", "A"]);
  });

  it("skips null and blank sites", () => {
    expect(
      collectSiteNames([{ site: null }, { site: "" }, { site: "A, y" }]),
    ).toEqual(["A"]);
  });

  it("produces a label a reader can parse", () => {
    const names = collectSiteNames([
      { site: "Freshwater West, Pembrokeshire, Wales, UK" },
      { site: "Bideford Bay, North Devon, UK" },
      { site: "Pabay, Inner Sound, Isle of Skye, Scotland, UK" },
      { site: "Loch Sunart, Western Highlands, UK" },
    ]);
    expect(describeSites(names)).toBe(
      "Freshwater West, Algapelago · Bideford Bay, Kelp Crofters · Pabay and 1 more",
    );
  });
});

describe("pluraliseClips", () => {
  it("is singular at one", () => {
    expect(pluraliseClips(1)).toBe("1 new clip");
  });

  it("is plural otherwise", () => {
    expect(pluraliseClips(0)).toBe("0 new clips");
    expect(pluraliseClips(12)).toBe("12 new clips");
  });
});

describe("previousVisitEnd", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);

  it("is null with no answers (a first visit)", () => {
    expect(previousVisitEnd([], now)).toBeNull();
  });

  it("is null when every answer belongs to the current visit", () => {
    expect(previousVisitEnd([hoursAgo(0.1), hoursAgo(1), hoursAgo(1.5)], now)).toBeNull();
  });

  it("is the last answer before a gap longer than VISIT_GAP_MS", () => {
    const lastWeek = hoursAgo(24 * 7);
    expect(previousVisitEnd([hoursAgo(0.2), hoursAgo(1), lastWeek, hoursAgo(24 * 8)], now)).toEqual(lastWeek);
  });

  it("treats a spotter with no answer this visit as ending their last visit at their latest answer", () => {
    const yesterday = hoursAgo(20);
    expect(previousVisitEnd([yesterday, hoursAgo(21)], now)).toEqual(yesterday);
  });

  it("walks a chain of short gaps back to where the visit really started", () => {
    // Answers every 90 minutes for six hours are one visit, however long it ran.
    const chain = [0.5, 2, 3.5, 5, 6.5].map(hoursAgo);
    const before = hoursAgo(30);
    expect(previousVisitEnd([...chain, before], now)).toEqual(before);
  });

  it("does not depend on input order", () => {
    const a = [hoursAgo(50), hoursAgo(0.5), hoursAgo(26)];
    expect(previousVisitEnd(a, now)).toEqual(previousVisitEnd([...a].reverse(), now));
    expect(previousVisitEnd(a, now)).toEqual(hoursAgo(26));
  });

  it("uses a two-hour gap", () => {
    expect(VISIT_GAP_MS).toBe(2 * 60 * 60 * 1000);
  });
});

describe("newSinceLastVisit", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const day = 24 * 60 * 60 * 1000;
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * day);
  const user = { createdAt: at(60), lastFeedSeenAt: null };
  const clips = [
    { id: "old", createdAt: at(30) },
    { id: "fresh-a", createdAt: at(5) },
    { id: "fresh-b", createdAt: at(2) },
  ];

  it("marks unanswered clips added since the previous visit", () => {
    const out = newSinceLastVisit({
      clips,
      answeredIds: new Set(["old"]),
      answerTimes: [at(10)],
      user,
      now,
    });
    expect([...out.newClipIds].sort()).toEqual(["fresh-a", "fresh-b"]);
    expect(out.bannerCount).toBe(2);
  });

  it("marks nothing on a first visit", () => {
    const out = newSinceLastVisit({ clips, answeredIds: new Set(), answerTimes: [], user, now });
    expect(out.newClipIds.size).toBe(0);
    expect(out.bannerCount).toBe(0);
  });

  it("never marks a clip the spotter has answered", () => {
    const out = newSinceLastVisit({
      clips,
      answeredIds: new Set(["fresh-a"]),
      answerTimes: [at(10), new Date(now.getTime() - 60_000)],
      user,
      now,
    });
    expect([...out.newClipIds]).toEqual(["fresh-b"]);
  });

  it("keeps the markers but drops the banner count for clips seen before a dismissal", () => {
    const out = newSinceLastVisit({
      clips,
      answeredIds: new Set(),
      answerTimes: [at(10)],
      user: { ...user, lastFeedSeenAt: at(3) },
      now,
    });
    expect(out.newClipIds.size).toBe(2);
    expect(out.bannerCount).toBe(1);
  });
});

describe("leadWithNewClips", () => {
  const order = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

  it("moves new clips to the front, keeping both groups in their existing order", () => {
    expect(leadWithNewClips(order, new Set(["d", "b"])).map((s) => s.id)).toEqual(["b", "d", "a", "c"]);
  });

  it("returns the same array when nothing is new", () => {
    expect(leadWithNewClips(order, new Set())).toBe(order);
    expect(leadWithNewClips(order, new Set(["zz"]))).toBe(order);
  });
});
