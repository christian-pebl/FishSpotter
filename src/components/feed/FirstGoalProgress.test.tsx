import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FIRST_GOAL_DONE_MS, FirstGoalProgress } from "./FirstGoalProgress";
import { emitPebbles } from "@/lib/pebble-bus";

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

  it("waits while something else holds the top of the feed", () => {
    const { rerender } = render(<FirstGoalProgress initialCount={0} goal={5} hidden />);
    expect(screen.queryByRole("status")).toBeNull();
    award(5);
    rerender(<FirstGoalProgress initialCount={0} goal={5} />);
    expect(screen.getByRole("status")).toHaveTextContent("1 of 5 spotted");
  });
});
