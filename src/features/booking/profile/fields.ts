/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { resolveForm, resolveSchema } from '@/lib/schemaResolver';
import type { Field, FormField, Schema } from '@/types/schema';
import { PROFILE_OBJECT } from './model';

export interface ProfileField {
  field: Field;
  formField: FormField;
}

export function profileFields(schema: Schema, names: readonly string[]): Map<string, ProfileField> {
  const found = new Map<string, ProfileField>();
  const resolved = resolveSchema(schema, PROFILE_OBJECT);
  if (resolved?.type !== 'single') return found;
  const properties = resolved.fields.properties;
  const form = resolveForm(schema, PROFILE_OBJECT, PROFILE_OBJECT, resolved.schemaName);
  for (const section of form?.sections ?? []) {
    for (const formField of section.fields) {
      if (names.includes(formField.name) && Object.hasOwn(properties, formField.name)) {
        found.set(formField.name, { field: properties[formField.name], formField });
      }
    }
  }
  return found;
}
