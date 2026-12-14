/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { TFunction } from 'i18next';
import { formatNumber } from '@/lib/format';
import type { FieldTypeNumber } from '@/types/schema';

export interface NumberBounds {
  min: number | null;
  max: number | null;
}

export function numberBounds(type: FieldTypeNumber): NumberBounds {
  const floor = type.format === 'unsignedInteger' || type.format === 'size' || type.format === 'duration' ? 0 : null;
  const min = type.min ?? null;
  return { min: floor === null ? min : Math.max(min ?? floor, floor), max: type.max ?? null };
}

export function isOutOfRange(value: unknown, type: FieldTypeNumber): boolean {
  if (typeof value !== 'number') return false;
  const { min, max } = numberBounds(type);
  return (min !== null && value < min) || (max !== null && value > max);
}

export function rangeMessage(t: TFunction, bounds: NumberBounds, format: (value: number) => string = formatNumber) {
  const { min, max } = bounds;
  if (min !== null && max !== null) {
    return t('form.numberBetween', 'Enter a number from {{min}} to {{max}}.', { min: format(min), max: format(max) });
  }
  if (min !== null) return t('form.numberAtLeast', 'Enter {{min}} or more.', { min: format(min) });
  if (max !== null) return t('form.numberAtMost', 'Enter {{max}} or less.', { max: format(max) });
  return t('form.numberOutOfRange', 'Enter a number within the allowed range.');
}
