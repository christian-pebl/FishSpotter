import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FIRST_GOAL_DONE_MS, FirstGoalProgress } from "./FirstGoalProgress";
import { emitPebbles } from "@/lib/pebble-bus";
import { NOTICE_LEFT_VAR, NOTICE_RIGHT_VAR } from "@/lib/feed-notice-row";

function award(earned: number) {
  act(() => {
    emitPebbles({ earned, total: 100 });
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("FirstGoalProgress", () => {
  it("shows the count toward the goal from the first card", () => {
    render(<FirstGoalProgress initialCount={0} goal={5} />);
    expect(screen.getByRole("status")).toHaveTextContent("0 of 5 spotted");
  });

  it("counts each first ID, not a re-guess", () => {
    render(<FirstGoalProgress initialCount={1} goal={5} />);
    award(5);
    expect(screen.getByRole("status")).toHaveTextContent("2 of 5 spotted");
    // A re-guess keeps its original award, so it earns nothing.
    award(0);
    expect(screen.getByRole("status")).toHaveTextContent("2 of 5 spotted");
  });

  it("never counts an ID twice when a refresh brings a newer server count", () => {
    const { rerender } = render(<FirstGoalProgress initialCount={1} goal={5} />);
    award(5);
    award(5);
    // The refresh's count already includes both IDs.
    rerender(<FirstGoalProgress initialCount={3} goal={5} />);
    expect(screen.getByRole("status")).toHaveTextContent("3 of 5 spotted");
    // And a count the refresh missed is kept.
    rerender(<FirstGoalProgress initialCount={2} goal={5} />);
    expect(screen.getByRole("status")).toHaveTextContent("3 of 5 spotted");
  });

  it("says the goal is done, then goes", () => {
    render(<FirstGoalProgress initialCount={4} goal={5} />);
    award(5);
    expect(screen.getByRole("status")).toHaveTextContent("First 5 spotted");
    act(() => {
      vi.advanceTimersByTime(FIRST_GOAL_DONE_MS + 10);
    });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("renders nothing for a spotter already past the goal", () => {
    render(<FirstGoalProgress initialCount={5} goal={5} />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sits under the header and holds the left of that row while it shows", () => {
    const { rerender } = render(<FirstGoalProgress initialCount={0} goal={5} />);
    const box = screen.getByRole("status").parentElement as HTMLElement;
    // jsdom reorders calc(env()), so match the offset that puts it under the header.
    expect(box.style.top).toContain("3.75rem");
    expect(document.documentElement.style.getPropertyValue(NOTICE_LEFT_VAR)).toBe("2.25rem");
    // The picture controls on the right are not in its way.
    expect(document.documentElement.style.getPropertyValue(NOTICE_RIGHT_VAR)).toBe("");
    rerender(<FirstGoalProgress initialCount={0} goal={5} hidden />);
    expect(document.documentElement.style.getPropertyValue(NOTICE_LEFT_VAR)).toBe("");
  });

  it("lets go of the row once the finished chip goes", () => {
    render(<FirstGoalProgress initialCount={4} goal={5} />);
    award(5);
    expect(document.documentElement.style.getPropertyValue(NOTICE_LEFT_VAR)).toBe("2.25rem");
    act(() => {
      vi.advanceTimersByTime(FIRST_GOAL_DONE_MS + 10);
    });
    expect(document.documentElement.style.getPropertyValue(NOTICE_LEFT_VAR)).toBe("");
  });

  it("waits while something else holds the top of the feed", () => {
    const { rerender } = render(<FirstGoalProgress initialCount={0} goal={5} hidden />);
    expect(screen.queryByRole("status")).toBeNull();
    award(5);
    rerender(<FirstGoalProgress initialCount={0} goal={5} />);
    expect(screen.getByRole("status")).toHaveTextContent("1 of 5 spotted");
  });
});
