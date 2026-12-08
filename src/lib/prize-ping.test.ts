import { describe, expect, it } from "vitest";
import { buildPrizePing, NO_PRIZE_PING } from "./prize-ping";
import { prizeClaimStatus, type PrizeClaimInput } from "./prize-requirements";

const NOW = new Date("2026-12-08T12:00:00Z");
const DAY = 86_400_000;

/** Answers on `days` separate days, the first `spanDays` before NOW. */
function spread(days: number, spanDays: number): Date[] {
  if (days <= 1) return [new Date(NOW.getTime() - spanDays * DAY)];
  return Array.from({ length: days }, (_, i) =>
    new Date(NOW.getTime() - spanDays * DAY + (i * spanDays * DAY) / (days - 1)),
  );
}

function input(over: Partial<PrizeClaimInput> = {}): PrizeClaimInput {
  return {
    earned: 2400,
    isGuest: false,
    emailVerified: new Date("2026-09-01"),
    createdAt: new Date("2026-08-01"),
    trustScore: 100,
    answerDates: spread(8, 40),
    ageBand: "18_plus",
    consents: { account: "none", prize: "none" },
    accountConsentGrantedAt: null,
    ...over,
  };
}

function ping(over: Partial<PrizeClaimInput> = {}, claimed = false) {
  const i = input(over);
  return buildPrizePing({ earned: i.earned, claimed, ageBand: i.ageBand, status: prizeClaimStatus(i, NOW) });
}

describe("buildPrizePing", () => {
  it("says nothing under the target", () => {
    expect(ping({ earned: 1999 })).toEqual(NO_PRIZE_PING);
  });

  it("says nothing once the guide is claimed or posted", () => {
    expect(ping({}, true)).toEqual(NO_PRIZE_PING);
  });

  it("shows a ready adult their age and email ticked, and that we will email them", () => {
    const p = ping();
    expect(p.show).toBe(true);
    expect(p.contact).toBe("you");
    expect(p.steps).toEqual([
      { id: "age", met: true, label: "Age given" },
      { id: "account", met: true, label: "Email confirmed" },
    ]);
  });

  it("asks a guest of unknown age for their age and an email", () => {
    const p = ping({ isGuest: true, emailVerified: null, ageBand: null });
    expect(p.steps.map((s) => [s.id, s.met])).toEqual([
      ["age", false],
      ["account", false],
    ]);
    expect(p.steps[0].label).toBe("Tell us your age");
    expect(p.steps[1].label).toBe("Save your account with an email");
  });

  it("asks a signed-up spotter with an unconfirmed email to confirm it", () => {
    const p = ping({ emailVerified: null });
    expect(p.steps.find((s) => s.id === "account")).toEqual({
      id: "account",
      met: false,
      label: "Confirm your email address",
    });
  });

  it("routes an under-13 through a parent or carer, never their own email", () => {
    const p = ping({ ageBand: "under_13", isGuest: true, emailVerified: null });
    expect(p.contact).toBe("parent");
    expect(p.steps.find((s) => s.id === "account")?.label).toBe(
      "Ask a parent or carer to save your account",
    );
    expect(p.steps.find((s) => s.id === "parent")).toMatchObject({ met: false });
  });

  it("needs a parent or carer's OK for a 13 to 17 year old, and emails them", () => {
    const p = ping({ ageBand: "13_17" });
    expect(p.contact).toBe("parent");
    expect(p.steps.find((s) => s.id === "parent")).toEqual({
      id: "parent",
      met: false,
      label: "Get a parent or carer's OK for the prize",
    });
  });

  it("lists an activity rule only while it is unmet", () => {
    const bunched = ping({ answerDates: spread(2, 3) });
    expect(bunched.steps.map((s) => s.id)).toEqual(["age", "account", "days", "span"]);
    expect(bunched.steps.filter((s) => s.id === "days" || s.id === "span").every((s) => !s.met)).toBe(true);

    expect(ping().steps.map((s) => s.id)).toEqual(["age", "account"]);
  });
});
