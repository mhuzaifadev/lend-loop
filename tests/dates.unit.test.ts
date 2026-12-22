import { describe, expect, it } from "vitest";
import { DEFAULT_APP_TIMEZONE, today } from "../convex/lib/dates";
import {
  APP_TIMEZONE,
  addIsoDays,
  formatAskedAt,
  formatRelativeTime,
  isOverdue,
  todayIso,
} from "../src/lib/dates";

describe("America/Chicago dates", () => {
  it("counts a loan that ended yesterday as overdue just after Chicago midnight, and UI dates use the same zone", () => {
    expect(APP_TIMEZONE).toBe("America/Chicago");
    expect(DEFAULT_APP_TIMEZONE).toBe(APP_TIMEZONE);

    // 00:30 on 22 Dec 2026 in America/Chicago is 06:30 UTC.
    const justAfterChicagoMidnight = Date.parse("2026-12-22T06:30:00.000Z");
    const todayChicago = todayIso(APP_TIMEZONE, justAfterChicagoMidnight);
    expect(todayChicago).toBe("2026-12-22");
    expect(today(DEFAULT_APP_TIMEZONE, justAfterChicagoMidnight)).toBe(
      todayChicago,
    );

    const yesterday = addIsoDays(todayChicago, -1);
    expect(yesterday).toBe("2026-12-21");
    expect(isOverdue(yesterday, todayChicago)).toBe(true);

    // UI copy uses Chicago, not UTC: 06:30 UTC is 00:30 in Chicago.
    expect(
      formatAskedAt(justAfterChicagoMidnight, justAfterChicagoMidnight),
    ).toBe("today, 00:30");
  });

  it("calls the previous Chicago evening yesterday just after midnight", () => {
    const justAfterMidnight = Date.parse("2026-12-22T06:30:00.000Z");
    const previousEvening = Date.parse("2026-12-22T05:30:00.000Z");
    expect(formatRelativeTime(previousEvening, justAfterMidnight)).toBe(
      "yesterday",
    );
    expect(formatRelativeTime(justAfterMidnight, justAfterMidnight)).toBe(
      "just now",
    );
    const twoDaysEarlier = Date.parse("2026-12-20T15:00:00.000Z");
    expect(formatRelativeTime(twoDaysEarlier, justAfterMidnight)).toBe(
      "2 days ago",
    );
    const morning = Date.parse("2026-12-22T15:00:00.000Z");
    const laterThatMorning = Date.parse("2026-12-22T16:00:00.000Z");
    expect(formatRelativeTime(morning, laterThatMorning)).toBe("today, 09:00");
  });
});
