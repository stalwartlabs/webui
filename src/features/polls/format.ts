/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import i18n from '@/i18n';
import { formatInZone, formatLocalDate, formatNumber, formatTimeRangeInZone } from '@/lib/format';
import { formatLocalDateValue } from '@/lib/localDateTime';
import type { OptionTime } from './model';

const DAY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };

export interface OptionLabel {
  day: string;
  time: string | null;
}

export function optionLabel(time: OptionTime, timeZone: string): OptionLabel {
  if (time.kind === 'allDay') return { day: formatLocalDate(formatLocalDateValue(time.date), DAY), time: null };
  const end = new Date(time.start.getTime() + time.duration);
  return {
    day: formatInZone(time.start, timeZone, DAY),
    time: formatTimeRangeInZone(time.start, end, timeZone),
  };
}

export function optionText(label: OptionLabel): string {
  return label.time ? i18n.t('poll.optionLabel', '{{day}}, {{time}}', { day: label.day, time: label.time }) : label.day;
}

export function instantLabel(instant: Date, timeZone: string): string {
  return formatInZone(instant, timeZone, { ...DAY, hour: 'numeric', minute: '2-digit' });
}

export function yesText(count: number): string {
  return i18n.t('poll.yesCount', '{{n}} yes', { count, n: formatNumber(count) });
}

export function ifNeedBeText(count: number): string {
  return i18n.t('poll.ifNeedBeCount', '{{n}} if need be', { count, n: formatNumber(count) });
}

export function scoreText(yes: number, ifNeedBe: number): string {
  return i18n.t('poll.windowScore', '{{yes}}, {{ifNeedBe}}', { yes: yesText(yes), ifNeedBe: ifNeedBeText(ifNeedBe) });
}

const FULL_DAY: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };

export function finalLabel(time: OptionTime, timeZone: string): string {
  if (time.kind === 'allDay') return formatLocalDate(formatLocalDateValue(time.date), FULL_DAY);
  const day = formatInZone(time.start, timeZone, FULL_DAY);
  if (time.duration <= 0)
    return optionText({ day, time: formatInZone(time.start, timeZone, { hour: 'numeric', minute: '2-digit' }) });
  return optionText({
    day,
    time: formatTimeRangeInZone(time.start, new Date(time.start.getTime() + time.duration), timeZone),
  });
}
