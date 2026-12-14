/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { EnumVariantFilter } from '@/extensions/types';

export const ENUM_VARIANT_FILTERS: readonly EnumVariantFilter[] = [
  { enumName: 'Permission', keep: (variant, { hasPermission }) => hasPermission(variant.name) },
];

const BY_ENUM: ReadonlyMap<string, EnumVariantFilter> = new Map(
  ENUM_VARIANT_FILTERS.map((filter) => [filter.enumName, filter]),
);

export function enumVariantFilter(enumName: string): EnumVariantFilter | undefined {
  return BY_ENUM.get(enumName);
}
