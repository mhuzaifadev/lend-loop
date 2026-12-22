export const OUTBOX_BACKOFF_MS = [
  30_000, 120_000, 600_000, 1_800_000, 7_200_000,
] as const;

export const OUTBOX_FAST_BACKOFF_MS = [
  1_000, 2_000, 3_000, 4_000, 5_000,
] as const;

export const OUTBOX_MAX_ATTEMPTS = 5;
export const OUTBOX_STUCK_SENDING_MS = 2 * 60 * 1000;
export const OUTBOX_SWEEP_BATCH = 50;

export function outboxBackoffDelayMs(
  attempts: number,
  fastRetry: boolean,
  random: () => number = Math.random,
): number {
  const table = fastRetry ? OUTBOX_FAST_BACKOFF_MS : OUTBOX_BACKOFF_MS;
  const index = Math.min(Math.max(attempts - 1, 0), table.length - 1);
  const base = table[index] ?? table[0];
  const jitter = Math.max(0, Math.min(1, random())) * 0.2 * base;
  return Math.round(base + jitter);
}

export function isFastRetry(value: string | undefined): boolean {
  return value?.trim() === "1";
}
