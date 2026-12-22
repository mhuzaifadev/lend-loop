import { TZDate } from "@date-fns/tz";

export const APP_TIMEZONE = "America/Chicago";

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

function utcDayMs(isoDate: string): number {
  const { year, month, day } = parts(isoDate);
  return Date.UTC(year, month - 1, day);
}

export function addIsoDays(isoDate: string, days: number): string {
  const next = new Date(utcDayMs(isoDate) + days * 86_400_000);
  const year = next.getUTCFullYear();
  const month = String(next.getUTCMonth() + 1).padStart(2, "0");
  const day = String(next.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function inclusiveDayCount(startDate: string, endDate: string): number {
  return Math.round((utcDayMs(endDate) - utcDayMs(startDate)) / 86_400_000) + 1;
}

export function weekdayIndex(isoDate: string): number {
  return new Date(utcDayMs(isoDate)).getUTCDay();
}

export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return compareIsoDates(aStart, bEnd) <= 0 && compareIsoDates(bStart, aEnd) <= 0;
}

export function eachIsoDate(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  for (
    let cursor = startDate;
    compareIsoDates(cursor, endDate) <= 0;
    cursor = addIsoDays(cursor, 1)
  ) {
    dates.push(cursor);
  }
  return dates;
}

export function takenDaysFromRanges(
  ranges: Array<{ start: string; end: string }>,
): Set<string> {
  const taken = new Set<string>();
  for (const range of ranges) {
    for (const day of eachIsoDate(range.start, range.end)) {
      taken.add(day);
    }
  }
  return taken;
}

export function rangeIsFree(
  startDate: string,
  endDate: string,
  taken: Set<string>,
): boolean {
  return eachIsoDate(startDate, endDate).every((day) => !taken.has(day));
}

export function weekendRange(today: string): { start: string; end: string } {
  const dow = weekdayIndex(today);
  const daysUntilSaturday = (6 - dow + 7) % 7 || 7;
  const start = addIsoDays(today, daysUntilSaturday);
  return { start, end: addIsoDays(start, 1) };
}

export function formatRelativeTime(at: number, nowMs = Date.now()): string {
  const eventDay = todayIso(APP_TIMEZONE, at);
  const today = todayIso(APP_TIMEZONE, nowMs);
  const days = Math.round((utcDayMs(today) - utcDayMs(eventDay)) / 86_400_000);
  if (days <= 0) {
    if (nowMs - at < 60_000) {
      return "just now";
    }
    const time = new Intl.DateTimeFormat("en-GB", {
      timeZone: APP_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(at);
    return `today, ${time}`;
  }
  if (days === 1) {
    return "yesterday";
  }
  if (days < 7) {
    return `${days} days ago`;
  }
  return formatShortDate(eventDay);
}

export function formatAskedAt(createdAt: number, nowMs = Date.now()): string {
  const createdDay = todayIso(APP_TIMEZONE, createdAt);
  const today = todayIso(APP_TIMEZONE, nowMs);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(createdAt);
  if (createdDay === today) {
    return `today, ${time}`;
  }
  if (createdDay === addIsoDays(today, -1)) {
    return "yesterday";
  }
  return formatShortDate(createdDay);
}

export function greetingForHour(nowMs = Date.now()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: APP_TIMEZONE,
      hour: "numeric",
      hour12: false,
    }).format(nowMs),
  );
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 17) {
    return "Good afternoon";
  }
  return "Good evening";
}

export function firstNameOf(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? displayName;
}
