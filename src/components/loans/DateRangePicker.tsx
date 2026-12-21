"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import {
  addIsoDays,
  compareIsoDates,
  formatWeekdayDate,
  inclusiveDayCount,
  rangeIsFree,
  takenDaysFromRanges,
  todayIso,
  weekendRange,
} from "@/lib/dates";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function monthStart(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function DateRangePicker({
  upcoming,
  startDate,
  endDate,
  onChange,
}: {
  upcoming: Array<{ start: string; end: string }>;
  startDate: string | null;
  endDate: string | null;
  onChange: (next: { startDate: string | null; endDate: string | null }) => void;
}) {
  const today = todayIso();
  const taken = useMemo(() => takenDaysFromRanges(upcoming), [upcoming]);
  const [month, setMonth] = useState(monthStart(today));
  const tomorrow = addIsoDays(today, 1);
  const weekend = weekendRange(today);
  const presets = [
    { label: "Tomorrow", start: tomorrow, end: tomorrow },
    { label: "This weekend", start: weekend.start, end: weekend.end },
    { label: "3 days", start: tomorrow, end: addIsoDays(tomorrow, 2) },
    { label: "1 week", start: tomorrow, end: addIsoDays(tomorrow, 6) },
  ];

  const [year, monthNumber] = month.split("-").map(Number);
  const firstWeekday = (new Date(Date.UTC(year!, monthNumber! - 1, 1)).getUTCDay() + 6) % 7;
  const dim = daysInMonth(year!, monthNumber!);
  const canPrev = month > monthStart(today);
  const maxEnd =
    startDate && !endDate ? addIsoDays(startDate, 13) : null;

  function dayDisabled(iso: string): boolean {
    if (compareIsoDates(iso, today) < 0 || taken.has(iso)) {
      return true;
    }
    if (startDate && !endDate && compareIsoDates(iso, startDate) > 0) {
      if (maxEnd && compareIsoDates(iso, maxEnd) > 0) {
        return true;
      }
      for (const takenDay of taken) {
        if (
          compareIsoDates(takenDay, startDate) > 0 &&
          compareIsoDates(takenDay, iso) <= 0
        ) {
          return true;
        }
      }
    }
    return false;
  }

  function pickDay(iso: string) {
    if (dayDisabled(iso)) {
      return;
    }
    if (!startDate || (startDate && endDate) || compareIsoDates(iso, startDate) < 0) {
      onChange({ startDate: iso, endDate: null });
      return;
    }
    onChange({ startDate, endDate: iso });
  }

  const summary =
    startDate && endDate
      ? `${formatWeekdayDate(startDate)} to ${formatWeekdayDate(endDate)}`
      : startDate
        ? `From ${formatWeekdayDate(startDate)}`
        : "Pick a start day, then a return day";
  const summaryRight =
    startDate && endDate
      ? `${inclusiveDayCount(startDate, endDate)} ${inclusiveDayCount(startDate, endDate) === 1 ? "day" : "days"}`
      : startDate
        ? "Pick a return day"
        : "Up to 14 days";

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Quick dates">
        {presets.map((preset) => {
          const ok =
            compareIsoDates(preset.start, today) >= 0 &&
            rangeIsFree(preset.start, preset.end, taken);
          const pressed = startDate === preset.start && endDate === preset.end;
          return (
            <button
              key={preset.label}
              type="button"
              disabled={!ok}
              aria-pressed={pressed}
              className={cn(
                "h-10 rounded-full border px-3.5 text-sm font-[550] disabled:opacity-45",
                pressed ? "border-ink bg-ink text-white" : "border-line bg-surface",
              )}
              onClick={() =>
                onChange({ startDate: preset.start, endDate: preset.end })
              }
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-[20px] border border-line bg-surface p-3">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            className="grid size-9 place-items-center rounded-full disabled:opacity-35"
            disabled={!canPrev}
            aria-label="Previous month"
            onClick={() => {
              const prev = addIsoDays(month, -1);
              setMonth(monthStart(prev));
            }}
          >
            <ChevronLeft className="size-[18px]" />
          </button>
          <div className="text-sm font-semibold">
            {MONTHS[(monthNumber ?? 1) - 1]} {year}
          </div>
          <button
            type="button"
            className="grid size-9 place-items-center rounded-full"
            aria-label="Next month"
            onClick={() => setMonth(monthStart(addIsoDays(month, 32)))}
          >
            <ChevronRight className="size-[18px]" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[12px] text-muted">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: firstWeekday }).map((_, index) => (
            <span key={`pad-${index}`} />
          ))}
          {Array.from({ length: dim }).map((_, index) => {
            const day = index + 1;
            const iso = `${month.slice(0, 8)}${String(day).padStart(2, "0")}`;
            const disabled = dayDisabled(iso);
            const selected = iso === startDate || iso === endDate;
            const inRange =
              Boolean(startDate && endDate) &&
              compareIsoDates(iso, startDate!) > 0 &&
              compareIsoDates(iso, endDate!) < 0;
            const isTaken = taken.has(iso);
            return (
              <button
                key={iso}
                type="button"
                disabled={disabled}
                aria-label={`${formatWeekdayDate(iso)}${isTaken ? ", already lent out" : ""}`}
                className={cn(
                  "grid h-11 place-items-center rounded-xl text-sm",
                  isTaken && "text-faint line-through",
                  inRange && "bg-lime-soft",
                  selected && "bg-ink text-white",
                  iso === today && !selected && "font-semibold",
                )}
                onClick={() => pickDay(iso)}
              >
                {day}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-[12.5px] text-muted">
          <span>
            <s>12</s> already lent out
          </span>
          <span>Up to 14 days per loan</span>
        </div>
      </div>

      <div
        className="mt-3 flex items-center justify-between rounded-2xl bg-sunken px-3.5 py-3 text-sm"
        aria-live="polite"
      >
        <span className={startDate ? "font-[550]" : "text-muted"}>{summary}</span>
        <span className="text-muted">{summaryRight}</span>
      </div>
    </div>
  );
}
