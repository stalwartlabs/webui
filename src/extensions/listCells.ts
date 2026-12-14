/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { createElement } from 'react';
import { lazyComponent } from '@/extensions/lazy';
import { objectTraits } from '@/lib/schemaResolver';
import type { Schema } from '@/types/schema';
import type { ListCellRenderer, ListOwnerColumn } from '@/extensions/types';

const BookingStatusCell = lazyComponent(
  () => import('@/features/booking/BookingStatusBadge'),
  (m) => m.BookingStatusCell,
);

const OwnerCell = lazyComponent(
  () => import('@/components/lists/OwnerCell'),
  (m) => m.OwnerCell,
);

export const LIST_CELL_RENDERERS: readonly ListCellRenderer[] = [
  { object: 'x:Booking', column: 'status', render: (props) => createElement(BookingStatusCell, props) },
];

function renderOwner(props: Parameters<ListCellRenderer['render']>[0]) {
  return createElement(OwnerCell, props);
}

export function ownerColumnFor(schema: Schema | null, objectName: string): ListOwnerColumn | null {
  const property = objectTraits(schema, objectName)?.ownerProperty;
  return property ? { property, label: (t) => t('list.owner', 'Owner') } : null;
}

export function ownerColumnProperties(schema: Schema | null, objectName: string): string[] {
  const entry = ownerColumnFor(schema, objectName);
  return entry ? [entry.property] : [];
}

export function hasSeveralOwners(entry: ListOwnerColumn | null, items: readonly Record<string, unknown>[]): boolean {
  if (!entry) return false;
  const first = items[0]?.[entry.property];
  return items.some((item) => item[entry.property] !== first);
}

export function columnRenderer(schema: Schema, objectName: string, column: string): ListCellRenderer['render'] | null {
  const fixed = LIST_CELL_RENDERERS.find((entry) => entry.object === objectName && entry.column === column)?.render;
  if (fixed) return fixed;
  return ownerColumnFor(schema, objectName)?.property === column ? renderOwner : null;
}
