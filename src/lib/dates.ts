import { TZDate } from "@date-fns/tz";

export const APP_TIMEZONE = "Asia/Karachi";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function parts(isoDate: string): { year: number; month: number; day: number } {
  const [year, month, day] = isoDate.split("-").map(Number);
  return { year: year ?? 0, month: month ?? 0, day: day ?? 0 };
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

export function todayIso(timeZone = APP_TIMEZONE, nowMs = Date.now()): string {
  const zoned = new TZDate(nowMs, timeZone);
  const year = zoned.getFullYear();
  const month = String(zoned.getMonth() + 1).padStart(2, "0");
  const day = String(zoned.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatShortDate(isoDate: string): string {
  const { month, day } = parts(isoDate);
  return `${MONTHS[month - 1]} ${day}`;
}

export function formatWeekdayDate(isoDate: string): string {
  const { year, month, day } = parts(isoDate);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday}, ${MONTHS[month - 1]} ${day}`;
}

export function formatDateRange(start: string, end: string): string {
  return `${formatShortDate(start)} to ${formatShortDate(end)}`;
}

export function isOverdue(backOn: string | undefined, today = todayIso()): boolean {
  return Boolean(backOn && compareIsoDates(backOn, today) < 0);
}
