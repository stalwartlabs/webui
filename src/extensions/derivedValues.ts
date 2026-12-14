/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { slugify } from '@/features/booking/slug';
import { isMissingValue } from '@/lib/fieldRules';
import type { FieldValues, RenderableSection } from '@/components/forms/formLogic';
import type { DerivedValue } from '@/extensions/types';
import type { Fields } from '@/types/schema';

export const NO_DERIVED_VALUES: readonly DerivedValue[] = [];

export function derivedValuesFor(fields: Fields | null): readonly DerivedValue[] {
  const rules: DerivedValue[] = [];
  for (const [target, field] of Object.entries(fields?.properties ?? {})) {
    if (field.derivedFrom) rules.push({ source: field.derivedFrom, target, derive: slugify });
  }
  return rules.length > 0 ? rules : NO_DERIVED_VALUES;
}

function derivedFor(rule: DerivedValue, data: Readonly<FieldValues>): string | null {
  if (!isMissingValue(data[rule.target])) return null;
  const value = rule.derive(data[rule.source]);
  return value === '' ? null : value;
}

export function withDerivedValues(data: FieldValues, rules: readonly DerivedValue[]): FieldValues {
  let next: FieldValues | null = null;
  for (const rule of rules) {
    const value = derivedFor(rule, data);
    if (value === null) continue;
    next ??= { ...data };
    next[rule.target] = value;
  }
  return next ?? data;
}

export function withDerivedPlaceholders(
  sections: RenderableSection[],
  data: Readonly<FieldValues>,
  rules: readonly DerivedValue[],
): RenderableSection[] {
  if (rules.length === 0) return sections;
  const placeholders = new Map<string, string>();
  for (const rule of rules) {
    const value = derivedFor(rule, data);
    if (value !== null) placeholders.set(rule.target, value);
  }
  if (placeholders.size === 0) return sections;
  return sections.map((section) => ({
    ...section,
    fields: section.fields.map((entry) => {
      const placeholder = placeholders.get(entry.formField.name);
      return placeholder === undefined ? entry : { ...entry, formField: { ...entry.formField, placeholder } };
    }),
  }));
}
