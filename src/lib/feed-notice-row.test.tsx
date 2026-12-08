/**
 * @vitest-environment jsdom
 *
 * The row of feed notices under the header (src/lib/feed-notice-row.ts).
 */
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  FEED_NOTICE_TOP,
  NOTICE_LEFT_VAR,
  NOTICE_RIGHT_VAR,
  belowNotices,
  useHoldNoticeRow,
  type NoticeSides,
} from "./feed-notice-row";

const held = (v: string) => document.documentElement.style.getPropertyValue(v);

afterEach(() => {
  document.documentElement.style.removeProperty(NOTICE_LEFT_VAR);
  document.documentElement.style.removeProperty(NOTICE_RIGHT_VAR);
});

describe("belowNotices", () => {
  it("puts an overlay under the header and under whatever holds its side", () => {
    expect(belowNotices("left")).toBe(`calc(${FEED_NOTICE_TOP} + var(${NOTICE_LEFT_VAR}, 0px))`);
    expect(belowNotices("right")).toBe(`calc(${FEED_NOTICE_TOP} + var(${NOTICE_RIGHT_VAR}, 0px))`);
  });
});

describe("useHoldNoticeRow", () => {
  it("holds only the left for a notice on the left", () => {
    renderHook(() => useHoldNoticeRow(true, "2.25rem", "left"));
    expect(held(NOTICE_LEFT_VAR)).toBe("2.25rem");
    expect(held(NOTICE_RIGHT_VAR)).toBe("");
  });

  it("holds both sides for a notice that spans the row", () => {
    renderHook(() => useHoldNoticeRow(true, "3.5rem", "both"));
    expect(held(NOTICE_LEFT_VAR)).toBe("3.5rem");
    expect(held(NOTICE_RIGHT_VAR)).toBe("3.5rem");
  });

  it("holds nothing while inactive, and lets go when the notice goes", () => {
    const { rerender, unmount } = renderHook(
      ({ active, sides }: { active: boolean; sides: NoticeSides }) =>
        useHoldNoticeRow(active, "3.5rem", sides),
      { initialProps: { active: false, sides: "both" } },
    );
    expect(held(NOTICE_LEFT_VAR)).toBe("");
    rerender({ active: true, sides: "both" });
    expect(held(NOTICE_RIGHT_VAR)).toBe("3.5rem");
    rerender({ active: false, sides: "both" });
    expect(held(NOTICE_LEFT_VAR)).toBe("");
    expect(held(NOTICE_RIGHT_VAR)).toBe("");
    rerender({ active: true, sides: "left" });
    unmount();
    expect(held(NOTICE_LEFT_VAR)).toBe("");
  });

  it("hands the row over cleanly when one notice goes and another comes in the same commit", () => {
    // The banner's dismissal is what lets the chip show, in one render.
    const { rerender } = renderHook(
      ({ banner }: { banner: boolean }) => {
        useHoldNoticeRow(banner, "3.5rem", "both");
        useHoldNoticeRow(!banner, "2.25rem", "left");
      },
      { initialProps: { banner: true } },
    );
    expect(held(NOTICE_LEFT_VAR)).toBe("3.5rem");
    rerender({ banner: false });
    expect(held(NOTICE_LEFT_VAR)).toBe("2.25rem");
    expect(held(NOTICE_RIGHT_VAR)).toBe("");
  });
});
