/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { SECRET_MASK } from '@/lib/jmapUtils';
import type { Field, FieldType, Fields, Form, FormField, ObjectVariant, Schema, StringFormat } from '@/types/schema';

export interface EmbeddedVariant {
  name: string;
  label: string;
  explanation?: string;
  schemaName?: string;
}

export interface ResolvedEmbedded {
  objectName: string;
  schemaName: string | null;
  variants: EmbeddedVariant[] | null;
  variant: EmbeddedVariant | null;
  fields: Fields | null;
  form: Form | null;
}

export interface EmbeddedEntry {
  formField: FormField;
  field: Field;
  section?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function resolveEmbedded(schema: Schema, objectName: string, value: unknown): ResolvedEmbedded | null {
  const entry = schema.schemas[objectName];
  if (!entry) return null;
  if (entry.type === 'single') {
    return {
      objectName,
      schemaName: entry.schemaName,
      variants: null,
      variant: null,
      fields: schema.fields[entry.schemaName] ?? null,
      form: schema.forms[entry.schemaName] ?? schema.forms[objectName] ?? null,
    };
  }
  const typeName = isRecord(value) && typeof value['@type'] === 'string' ? value['@type'] : undefined;
  const variant = (typeName ? entry.variants.find((v) => v.name === typeName) : entry.variants[0]) ?? null;
  const schemaName = variant?.schemaName;
  return {
    objectName,
    schemaName: schemaName ?? null,
    variants: entry.variants,
    variant,
    fields: schemaName ? (schema.fields[schemaName] ?? null) : null,
    form: schemaName ? (schema.forms[schemaName] ?? null) : null,
  };
}

export function containsSecretMask(value: unknown): boolean {
  if (value === SECRET_MASK) return true;
  if (Array.isArray(value)) return value.some(containsSecretMask);
  if (isRecord(value)) return Object.values(value).some(containsSecretMask);
  return false;
}

export function carryOverSharedValues(
  from: Fields | null | undefined,
  to: Fields | null | undefined,
  current: unknown,
  defaults: Record<string, unknown>,
): Record<string, unknown> {
  if (!from || !to || !isRecord(current)) return defaults;
  const result = { ...defaults };
  for (const [name, field] of Object.entries(to.properties)) {
    if (name === '@type' || name === 'id' || field.update === 'serverSet') continue;
    const previous = from.properties[name];
    const value = current[name];
    if (!previous || value === undefined || containsSecretMask(value)) continue;
    if (JSON.stringify(previous.type) !== JSON.stringify(field.type)) continue;
    result[name] = value;
  }
  return result;
}

export function switchVariantValues(
  from: Fields | null | undefined,
  to: Fields | null | undefined,
  current: unknown,
  defaults: Record<string, unknown>,
  original?: unknown,
): Record<string, unknown> {
  if (isRecord(original) && defaults['@type'] !== undefined && original['@type'] === defaults['@type']) {
    return { ...original };
  }
  return carryOverSharedValues(from, to, current, defaults);
}

export function embeddedEntries(resolved: ResolvedEmbedded, include?: (field: Field) => boolean): EmbeddedEntry[] {
  const { fields, form } = resolved;
  if (!fields) return [];
  const sections = form?.sections ?? [];
  const groups = sections.map((section) => {
    const items: EmbeddedEntry[] = [];
    for (const formField of section.fields) {
      const field = fields.properties[formField.name];
      if (field && (!include || include(field))) items.push({ formField, field });
    }
    return { title: section.title, items };
  });
  const titled = groups.filter((g) => g.title && g.items.length > 0).length > 1;
  const entries: EmbeddedEntry[] = [];
  for (const { title, items } of groups) {
    items.forEach((entry, i) => entries.push(titled && title && i === 0 ? { ...entry, section: title } : entry));
  }
  if (sections.some((s) => s.fields.length > 0)) return entries;
  for (const [name, field] of Object.entries(fields.properties)) {
    if (!include || include(field)) entries.push({ formField: { name, label: name }, field });
  }
  return entries;
}

export function nestedFieldLabel(
  schema: Schema,
  fields: Fields | null | undefined,
  data: Readonly<Record<string, unknown>>,
  path: string,
): string | undefined {
  const [top, name] = path.split('/');
  if (!top || !name) return undefined;
  const type = fields && Object.hasOwn(fields.properties, top) ? fields.properties[top].type : null;
  if (type?.type !== 'object') return undefined;
  const resolved = resolveEmbedded(schema, type.objectName, data[top]);
  return resolved ? embeddedEntries(resolved).find((e) => e.formField.name === name)?.formField.label : undefined;
}

export function isEditableEntry(field: Field): boolean {
  return field.update !== 'serverSet';
}

function findVariant(schema: Schema, objectName: string, typeName: unknown): ObjectVariant | undefined {
  if (typeof typeName !== 'string') return undefined;
  const entry = schema.schemas[objectName];
  if (entry?.type !== 'multiple') return undefined;
  return entry.variants.find((v) => v.name === typeName);
}

export function variantLabel(schema: Schema, objectName: string, typeName: unknown): string | undefined {
  return findVariant(schema, objectName, typeName)?.label;
}

export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

export function isMultilineFormat(format: StringFormat): boolean {
  return format === 'text' || format === 'html' || format === 'sieve';
}

const SUMMARY_MAX_LENGTH = 80;

const NON_SUMMARY_FORMATS = new Set(['secret', 'secretText', 'text', 'html', 'sieve', 'image']);

function isSummarisable(type: FieldType): boolean {
  switch (type.type) {
    case 'string':
      return !NON_SUMMARY_FORMATS.has(type.format);
    case 'number':
    case 'utcDateTime':
    case 'enum':
    case 'objectId':
      return true;
    default:
      return false;
  }
}

export interface EmbeddedSummary {
  variantLabel?: string;
  variantExplanation?: string;
  summary?: { name: string; value: unknown; type: FieldType | null; label?: string };
}

export function embeddedSummary(schema: Schema, objectName: string, value: unknown): EmbeddedSummary {
  if (!isRecord(value)) return {};
  const resolved = resolveEmbedded(schema, objectName, value);
  const variant = findVariant(schema, objectName, value['@type']);
  const result: EmbeddedSummary = { variantLabel: variant?.label, variantExplanation: variant?.explanation };

  const candidates: NonNullable<EmbeddedSummary['summary']>[] = [];
  for (const formField of resolved?.form?.sections.flatMap((s) => s.fields) ?? []) {
    if (formField.name === '@type') continue;
    const field = resolved?.fields?.properties[formField.name];
    if (field && isSummarisable(field.type) && !isEmptyValue(value[formField.name])) {
      candidates.push({ name: formField.name, value: value[formField.name], type: field.type, label: formField.label });
    }
  }
  const pick = candidates.find((c) => c.type?.type !== 'number') ?? candidates[0];
  if (pick) {
    result.summary = pick;
    return result;
  }

  for (const [key, val] of Object.entries(value)) {
    if (key === '@type' || key === 'id') continue;
    if (typeof val === 'string' && val.length > 0 && val.length <= SUMMARY_MAX_LENGTH) {
      const field = resolved?.fields?.properties[key];
      if (field && !isSummarisable(field.type)) continue;
      result.summary = { name: key, value: val, type: field?.type ?? null };
      return result;
    }
  }
  return result;
}
