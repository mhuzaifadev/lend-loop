import { describe, expect, it } from "vitest";
import {
  OUTBOX_BACKOFF_MS,
  OUTBOX_FAST_BACKOFF_MS,
  outboxBackoffDelayMs,
} from "../convex/lib/outboxBackoff";

describe("outbox backoff", () => {
  it("uses 30s, 2m, 10m, 30m, 2h with up to 20% jitter", () => {
    const noJitter = () => 0;
    const fullJitter = () => 1;
    expect(OUTBOX_BACKOFF_MS).toEqual([
      30_000, 120_000, 600_000, 1_800_000, 7_200_000,
    ]);
    expect(outboxBackoffDelayMs(1, false, noJitter)).toBe(30_000);
    expect(outboxBackoffDelayMs(2, false, noJitter)).toBe(120_000);
    expect(outboxBackoffDelayMs(3, false, noJitter)).toBe(600_000);
    expect(outboxBackoffDelayMs(4, false, noJitter)).toBe(1_800_000);
    expect(outboxBackoffDelayMs(5, false, noJitter)).toBe(7_200_000);
    expect(outboxBackoffDelayMs(1, false, fullJitter)).toBe(36_000);
  });

  it("shortens the schedule when OUTBOX_FAST_RETRY is on", () => {
    expect(OUTBOX_FAST_BACKOFF_MS).toEqual([1_000, 2_000, 3_000, 4_000, 5_000]);
    expect(outboxBackoffDelayMs(1, true, () => 0)).toBe(1_000);
    expect(outboxBackoffDelayMs(3, true, () => 0)).toBe(3_000);
  });
});
