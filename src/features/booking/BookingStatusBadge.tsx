/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { EmptyValue } from '@/components/values/ScalarValues';
import { getEnumVariant } from '@/lib/schemaResolver';
import { cn } from '@/lib/utils';
import type { ListCellProps } from '@/extensions/types';
import type { Schema } from '@/types/schema';
import { BOOKING_STATUS_STYLE } from './model';

export function StatusBadge({ schema, status }: { schema: Schema; status: string }) {
  const variant = getEnumVariant(schema, 'BookingStatus', status);
  return (
    <span
      className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', BOOKING_STATUS_STYLE[status] ?? 'bg-muted')}
      title={variant?.explanation}
      data-status={status}
    >
      {variant?.label ?? status}
    </span>
  );
}

export function BookingStatusCell({ schema, value }: ListCellProps) {
  if (typeof value !== 'string' || value === '') return <EmptyValue variant="compact" />;
  return <StatusBadge schema={schema} status={value} />;
}
