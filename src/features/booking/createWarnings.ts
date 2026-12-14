/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { TFunction } from 'i18next';
import type { FieldErrors, FieldValues } from '@/components/forms/formLogic';
import { isActiveBooking } from './model';

export type CreateWarning = 'past' | 'overlap' | 'unavailable';

export const WARNINGS_FIELD = 'x-createWarnings';
export const CONFIRMED_FIELD = 'x-createWarningsConfirmed';
export const NOTIFY_FIELD = 'notifyBooker';

export interface Interval {
  start: number;
  end: number;
}

export interface OtherBooking extends Interval {
  status: string;
}

export interface WarningInput {
  slot: Interval;
  now: number;
  others: readonly OtherBooking[] | null;
  available: boolean | null;
}

export function overlapsAny(slot: Interval, others: readonly OtherBooking[]): boolean {
  return others.some((other) => isActiveBooking(other.status) && other.start < slot.end && other.end > slot.start);
}

export function createWarnings({ slot, now, others, available }: WarningInput): CreateWarning[] {
  const warnings: CreateWarning[] = [];
  if (slot.start < now) warnings.push('past');
  const overlap = others !== null && overlapsAny(slot, others);
  if (overlap) warnings.push('overlap');
  else if (slot.start >= now && available === false) warnings.push('unavailable');
  return warnings;
}

export function warningSignature(slot: Interval | null, warnings: readonly CreateWarning[]): string | null {
  return slot && warnings.length > 0 ? `${slot.start}-${slot.end}:${warnings.join(',')}` : null;
}

export function validateBookingCreate(data: FieldValues, t: TFunction): FieldErrors {
  const pending = data[WARNINGS_FIELD];
  if (typeof pending !== 'string' || pending === '' || data[CONFIRMED_FIELD] === pending) return {};
  return {
    start: t('booking.confirmWarnings', 'Check the warnings above and confirm to create the booking anyway.'),
  };
}

export function notifyBookerDefault(slot: Interval | null, now: number, choice: boolean | null): boolean {
  return choice ?? !(slot !== null && slot.start < now);
}
