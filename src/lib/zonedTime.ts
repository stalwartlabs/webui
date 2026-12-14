/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { MINUTES_PER_DAY, MINUTES_PER_HOUR, type LocalDate } from '@/lib/localDateTime';

const MS_PER_MINUTE = 60_000;
export const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

const partFormats = new Map<string, Intl.DateTimeFormat>();

function partFormat(timeZone: string): Intl.DateTimeFormat {
  let fmt = partFormats.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    partFormats.set(timeZone, fmt);
  }
  return fmt;
}

export interface WallClock {
  date: LocalDate;
  minutes: number;
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone === '') return false;
  try {
    partFormat(timeZone);
    return true;
  } catch {
    return false;
  }
}

export function wallClock(instant: Date | number, timeZone: string): WallClock {
  const parts: Record<string, number> = {};
  for (const part of partFormat(timeZone).formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    date: { year: parts.year, month: parts.month, day: parts.day },
    minutes: parts.hour * MINUTES_PER_HOUR + parts.minute,
  };
}

function utcOf({ date, minutes }: WallClock): number {
  return Date.UTC(date.year, date.month - 1, date.day) + minutes * MS_PER_MINUTE;
}

function offsetAt(instant: number, timeZone: string): number {
  return utcOf(wallClock(instant, timeZone)) - Math.floor(instant / MS_PER_MINUTE) * MS_PER_MINUTE;
}

export function zonedToUtc(date: LocalDate, minutes: number, timeZone: string): Date {
  const naive = utcOf({ date, minutes });
  const before = offsetAt(naive - MS_PER_DAY, timeZone);
  const after = offsetAt(naive + MS_PER_DAY, timeZone);
  let match: number | null = null;
  for (const offset of before === after ? [before] : [before, after]) {
    const instant = naive - offset;
    if (utcOf(wallClock(instant, timeZone)) === naive && (match === null || instant < match)) match = instant;
  }
  return new Date(match ?? naive - before);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day) + days * MS_PER_DAY);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

export function dayNumber(date: LocalDate): number {
  return Math.round(Date.UTC(date.year, date.month - 1, date.day) / MS_PER_DAY);
}

export function sameDay(a: LocalDate, b: LocalDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function weekdayIndexOf(date: LocalDate): number {
  return (new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: LocalDate, firstWeekday: number): LocalDate {
  return addDays(date, -((weekdayIndexOf(date) - firstWeekday + 7) % 7));
}

export function isoUtc(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
