/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { getEnumVariant } from '@/lib/schemaResolver';
import type { Schema } from '@/types/schema';

export interface EnumLabelPlaceholder {
  objectName: string;
  field: string;
  enumField: string;
}

export const ENUM_LABEL_PLACEHOLDERS: readonly EnumLabelPlaceholder[] = [
  { objectName: 'x:PublicLink', field: 'label', enumField: 'kind' },
];

export const TRANSLATION_KEY_ENUM = 'Locale';

const MAX_PLACEHOLDER_LENGTH = 2000;

export function derivedPlaceholders(
  schema: Schema,
  schemaName: string | null,
  value: Readonly<Record<string, unknown>>,
): Record<string, string> | null {
  if (!schemaName) return null;
  let result: Record<string, string> | null = null;
  for (const rule of ENUM_LABEL_PLACEHOLDERS) {
    if (rule.objectName !== schemaName) continue;
    const type = schema.fields[schemaName]?.properties[rule.enumField]?.type;
    const current = value[rule.enumField];
    if (type?.type !== 'enum' || typeof current !== 'string') continue;
    const label = getEnumVariant(schema, type.enumName, current)?.label;
    if (label) result = { ...(result ?? {}), [rule.field]: label };
  }
  return result;
}

export function translationPlaceholders(
  inherited: Readonly<Record<string, string>>,
  enclosing: Readonly<Record<string, unknown>> | null,
): Record<string, string> {
  const result: Record<string, string> = { ...inherited };
  if (!enclosing) return result;
  for (const [name, value] of Object.entries(enclosing)) {
    if (typeof value !== 'string' || value.length > MAX_PLACEHOLDER_LENGTH || value.startsWith('data:')) continue;
    if (value.trim() === '') continue;
    result[name] = value;
  }
  return result;
}
