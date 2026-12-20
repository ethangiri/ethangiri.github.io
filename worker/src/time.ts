export const PHOENIX = "America/Phoenix";
export const FIRST_HOUR = 8;
export const LAST_HOUR = 20;
export const MAX_DAYS_AHEAD = 56;
export const LESSON_MS = 60 * 60 * 1000;
export const TRAVEL_MS = 30 * 60 * 1000;
export const BOOKING_LEAD_MS = 2 * 60 * 60 * 1000;
const DAY_START_MINUTES = 8 * 60;
const DAY_END_MINUTES = 21 * 60;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export type PhoenixParts = {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
};

export function phoenixParts(date: Date): PhoenixParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: PHOENIX,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const out: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  if (out.hour === "24") out.hour = "00";
  return {
    year: out.year ?? "",
    month: out.month ?? "",
    day: out.day ?? "",
    hour: out.hour ?? "",
    minute: out.minute ?? "",
  };
}

/** Weekday, date, and clock time in Arizona. The stored instant is UTC. */
export function formatPhoenixWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: PHOENIX,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const part: Record<string, string> = {};
  for (const piece of fmt.formatToParts(date)) {
    if (piece.type !== "literal") part[piece.type] = piece.value;
  }
  const clock = `${part.hour}:${part.minute}${part.dayPeriod ? ` ${part.dayPeriod}` : ""}`;
  return `${part.weekday}, ${part.month} ${part.day}, ${clock}`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** UTC instant for a clock time in Arizona, which stays on UTC−7 all year. */
export function phoenixSlotUtc(date: string, hour: number): string | null {
  const match = DATE_RE.exec(date);
  if (!match) return null;
  if (!Number.isInteger(hour) || hour < FIRST_HOUR || hour > LAST_HOUR) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day, hour + 7, 0, 0));
  if (Number.isNaN(utc.getTime())) return null;
  const parts = phoenixParts(utc);
  if (
    parts.year !== String(year) ||
    parts.month !== pad(month) ||
    parts.day !== pad(day) ||
    parts.hour !== pad(hour) ||
    parts.minute !== "00"
  ) {
    return null;
  }
  return utc.toISOString();
}

export function phoenixMidnightUtc(date: string): string | null {
  const match = DATE_RE.exec(date);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day, 7, 0, 0));
  if (Number.isNaN(utc.getTime())) return null;
  const parts = phoenixParts(utc);
  if (parts.year !== String(year) || parts.month !== pad(month) || parts.day !== pad(day) || parts.hour !== "00") {
    return null;
  }
  return utc.toISOString();
}

/** UTC instant for a 15-minute Arizona clock time between 8:00 AM and 9:00 PM. */
export function phoenixDateTimeUtc(date: string, minutes: number): string | null {
  const match = DATE_RE.exec(date);
  if (!match || !Number.isInteger(minutes) || minutes % 15 !== 0) return null;
  if (minutes < DAY_START_MINUTES || minutes > DAY_END_MINUTES) return null;
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day, hour + 7, minute, 0));
  if (Number.isNaN(utc.getTime())) return null;
  const parts = phoenixParts(utc);
  if (
    parts.year !== String(year) ||
    parts.month !== pad(month) ||
    parts.day !== pad(day) ||
    parts.hour !== pad(hour) ||
    parts.minute !== pad(minute)
  ) {
    return null;
  }
  return utc.toISOString();
}

/** One-hour lessons tiled from the start of a stretch, with 30 minutes of travel between them. */
export function lessonStarts(windowStartIso: string, windowEndIso: string): string[] {
  const start = new Date(windowStartIso).getTime();
  const end = new Date(windowEndIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return [];
  const starts: string[] = [];
  for (let time = start; time + LESSON_MS <= end; time += LESSON_MS + TRAVEL_MS) {
    starts.push(new Date(time).toISOString());
  }
  return starts;
}

export function tooClose(aStartIso: string, bStartIso: string): boolean {
  const a = new Date(aStartIso).getTime();
  const b = new Date(bStartIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return true;
  return a < b + LESSON_MS + TRAVEL_MS && b < a + LESSON_MS + TRAVEL_MS;
}

export function addDays(date: string, days: number): string | null {
  const start = phoenixMidnightUtc(date);
  if (!start || !Number.isInteger(days)) return null;
  const next = new Date(new Date(start).getTime() + days * 24 * 60 * 60 * 1000);
  const parts = phoenixParts(next);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Arizona Monday of the week that contains this date. Week keys use YYYY-MM-DD. */
export function mondayOf(date: string): string | null {
  const midnight = phoenixMidnightUtc(date);
  if (!midnight) return null;
  const weekday = new Date(midnight).getUTCDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addDays(date, offset);
}

export function isBookableInstant(iso: string, now = new Date()): boolean {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return false;
  const horizon = now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
  return time > now.getTime() && time <= horizon;
}

/** A family can reserve an hour that starts at least two hours from now. */
export function isReservableInstant(iso: string, now = new Date()): boolean {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return false;
  const horizon = now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
  return time >= now.getTime() + BOOKING_LEAD_MS && time <= horizon;
}

export function rangeUtc(from: string, to: string): { start: string; end: string } | null {
  const start = phoenixMidnightUtc(from);
  const end = phoenixMidnightUtc(to);
  if (!start || !end) return null;
  const days = (new Date(end).getTime() - new Date(start).getTime()) / (24 * 60 * 60 * 1000);
  if (days <= 0 || days > 14) return null;
  return { start, end };
}
