/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { isRecord } from '@/lib/embeddedSchema';
import { resolveSchema } from '@/lib/schemaResolver';
import type { Fields, Schema } from '@/types/schema';

export const RIGHTS_PROPERTY = 'myRights';

export interface RecordRights {
  mayUpdate: boolean;
  mayDestroy: boolean;
  mayReply: boolean;
}

const FULL_RIGHTS: RecordRights = { mayUpdate: true, mayDestroy: true, mayReply: true };

export function hasRecordRights(fields: Fields | null | undefined): boolean {
  return !!fields && Object.hasOwn(fields.properties, RIGHTS_PROPERTY);
}

export function objectHasRights(schema: Schema | null | undefined, objectName: string): boolean {
  const resolved = schema ? resolveSchema(schema, objectName) : null;
  if (!resolved) return false;
  return resolved.type === 'single'
    ? hasRecordRights(resolved.fields)
    : resolved.variants.some((variant) => hasRecordRights(variant.fields));
}

export function recordRights(record: Readonly<Record<string, unknown>> | null | undefined): RecordRights {
  const rights = record?.[RIGHTS_PROPERTY];
  if (!isRecord(rights)) return FULL_RIGHTS;
  return {
    mayUpdate: rights.mayUpdate !== false,
    mayDestroy: rights.mayDestroy !== false,
    mayReply: rights.mayReply === true,
  };
}
