import { TZDate } from "@date-fns/tz";
import { ISO_DATE_PATTERN, MAX_LOAN_DAYS } from "./validators";

export const DEFAULT_APP_TIMEZONE = "America/Chicago";

export function today(timeZone: string, nowMs: number): string {
  const zoned = new TZDate(nowMs, timeZone);
  const year = zoned.getFullYear();
  const month = String(zoned.getMonth() + 1).padStart(2, "0");
  const day = String(zoned.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function compareIsoDates(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function utcDayMs(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function inclusiveDayCount(startDate: string, endDate: string): number {
  return Math.round((utcDayMs(endDate) - utcDayMs(startDate)) / 86_400_000) + 1;
}

export function isValidLoanRange(
  startDate: string,
  endDate: string,
  todayIso: string,
): boolean {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    return false;
  }
  if (compareIsoDates(startDate, todayIso) < 0) {
    return false;
  }
  if (compareIsoDates(endDate, startDate) < 0) {
    return false;
  }
  const days = inclusiveDayCount(startDate, endDate);
  return days >= 1 && days <= MAX_LOAN_DAYS;
}

export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return compareIsoDates(aStart, bEnd) <= 0 && compareIsoDates(bStart, aEnd) <= 0;
}

export function addIsoDays(isoDate: string, days: number): string {
  const next = new Date(utcDayMs(isoDate) + days * 86_400_000);
  const year = next.getUTCFullYear();
  const month = String(next.getUTCMonth() + 1).padStart(2, "0");
  const day = String(next.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function daysBetween(fromDate: string, toDate: string): number {
  return Math.round((utcDayMs(toDate) - utcDayMs(fromDate)) / 86_400_000);
}
