/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { TFunction } from 'i18next';
import { calculateJmapPatch } from '@/lib/jmapPatch';
import { deepMerge, resolveForm, resolveObject, type ResolvedView } from '@/lib/schemaResolver';
import { SECRET_MASK } from '@/lib/jmapUtils';
import { embeddedEntries, isRecord, resolveEmbedded } from '@/lib/embeddedSchema';
import { isMissingValue, isRequiredField, isUnchangedSecret } from '@/lib/fieldRules';
import { parseLocalDate, parseLocalTime } from '@/lib/localDateTime';
import { isEmailAddress } from '@/lib/setEntries';
import { resolveWidget, widgetTraits } from '@/extensions/widgets';
import type { ValidationScope, WidgetValidation } from '@/extensions/types';
import type { BlobUpload } from '@/services/jmap/client';
import type { JmapSetError, ValidationError } from '@/types/jmap';
import type {
  Field,
  FieldType,
  Fields,
  FieldTypeObject,
  FieldTypeObjectList,
  Form,
  FormField,
  MapValueType,
  ScalarType,
  Schema,
  StringFormat,
} from '@/types/schema';
import type { FormMode } from '@/components/forms/formContext';

const PRIMARY_KEY_VIOLATION = 'primaryKeyViolation';

export type FieldValues = Record<string, unknown>;
export type FieldErrors = Record<string, string>;

export function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!valuesEqual(a[i], b[i])) return false;
    return true;
  }
  const ar = a as Record<string, unknown>;
  const br = b as Record<string, unknown>;
  const aKeys = Object.keys(ar);
  if (aKeys.length !== Object.keys(br).length) return false;
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(br, key) || !valuesEqual(ar[key], br[key])) return false;
  }
  return true;
}

export function changedKeys(original: FieldValues, current: FieldValues): Set<string> {
  const changed = new Set<string>();
  for (const key of new Set([...Object.keys(original), ...Object.keys(current)])) {
    if (!valuesEqual(original[key], current[key])) changed.add(key);
  }
  return changed;
}

export function isRequiredEligible(type: FieldType): boolean {
  switch (type.type) {
    case 'string':
    case 'number':
    case 'utcDateTime':
    case 'enum':
    case 'blobId':
    case 'objectId':
      return true;
    default:
      return false;
  }
}

function isNullable(type: FieldType): boolean {
  return 'nullable' in type && !!type.nullable;
}

export function requiredMarker(field: Field, readOnly: boolean): 'required' | 'optional' | null {
  if (readOnly || field.update === 'serverSet' || !isRequiredEligible(field.type)) return null;
  return isNullable(field.type) ? 'optional' : 'required';
}

function itemCount(value: unknown): number {
  return isRecord(value) ? Object.keys(value).length : 0;
}

function isMissingNestedValue(schema: Schema, field: Field, value: unknown): boolean {
  if (field.update === 'serverSet') return false;
  if (isRequiredField(field) && isMissingValue(value)) return true;
  const { type } = field;
  switch (type.type) {
    case 'object':
      return hasMissingNested(schema, type.objectName, value);
    case 'objectList':
      return (
        (type.minItems != null && itemCount(value) < type.minItems) ||
        (isRecord(value) && Object.values(value).some((item) => hasMissingNested(schema, type.objectName, item)))
      );
    case 'set':
      return type.minItems != null && itemCount(value) < type.minItems;
    default:
      return false;
  }
}

export function missingNestedFields(schema: Schema, objectName: string, value: unknown): string[] {
  if (!isRecord(value)) return [];
  const resolved = resolveEmbedded(schema, objectName, value);
  if (!resolved) return [];
  return embeddedEntries(resolved)
    .filter(({ formField, field }) => isMissingNestedValue(schema, field, value[formField.name]))
    .map(({ formField }) => formField.name);
}

function hasMissingNested(schema: Schema, objectName: string, value: unknown): boolean {
  if (!isRecord(value)) return false;
  const resolved = resolveEmbedded(schema, objectName, value);
  if (!resolved) return false;
  return embeddedEntries(resolved).some(({ formField, field }) =>
    isMissingNestedValue(schema, field, value[formField.name]),
  );
}

export function mergeFieldErrors(required: FieldErrors, custom: FieldErrors, format: FieldErrors): FieldErrors {
  return { ...required, ...custom, ...format };
}

export interface RequiredMessages {
  required: string;
  minItems: (count: number) => string;
}

function tooFewItems(type: FieldType, value: unknown): number | null {
  if (type.type !== 'set' && type.type !== 'objectList') return null;
  return type.minItems != null && itemCount(value) < type.minItems ? type.minItems : null;
}

export const FIELD_PATH_SEPARATOR = '/';

export function fieldPath(path: readonly string[]): string {
  return path.join(FIELD_PATH_SEPARATOR);
}

export function hasErrorsWithin(errors: Readonly<FieldErrors>, path: readonly string[]): boolean {
  const prefix = fieldPath(path) + FIELD_PATH_SEPARATOR;
  for (const key in errors) if (key.startsWith(prefix)) return true;
  return false;
}

export function withoutErrorsOf(errors: FieldErrors, name: string): FieldErrors {
  const prefix = name + FIELD_PATH_SEPARATOR;
  let next: FieldErrors | null = null;
  for (const key in errors) {
    if (key !== name && !key.startsWith(prefix)) continue;
    next ??= { ...errors };
    delete next[key];
  }
  return next ?? errors;
}

export interface NestedErrorPaths {
  container: string | null;
  opaque: ReadonlySet<string>;
}

type NestedType = FieldTypeObject | FieldTypeObjectList;

interface MissingCollector {
  schema: Schema;
  messages: RequiredMessages;
  errors: FieldErrors;
}

function rendersNestedRows(type: NestedType, container: string | null): boolean {
  if (!resolveWidget(type, container).traits.nestedRows) return false;
  return type.type === 'object' || !!widgetTraits({ type: 'object', objectName: type.objectName }).nestedRows;
}

export function rendersNestedPath(
  schema: Schema,
  fields: Fields,
  path: readonly string[],
  nested: NestedErrorPaths,
): boolean {
  const [top, ...rest] = path;
  const type = fields.properties[top]?.type;
  if (!type || nested.opaque.has(top) || (type.type !== 'object' && type.type !== 'objectList')) return false;
  if (!rendersNestedRows(type, nested.container)) return false;
  const leaf = type.type === 'objectList' ? rest.slice(1) : rest;
  if (leaf.length !== 1) return false;
  const shape = schema.schemas[type.objectName];
  const schemaNames =
    shape?.type === 'single'
      ? [shape.schemaName]
      : shape?.type === 'multiple'
        ? shape.variants.flatMap((variant) => variant.schemaName ?? [])
        : [];
  return schemaNames.some((name) => Object.hasOwn(schema.fields[name]?.properties ?? {}, leaf[0]));
}

function collectMissingInObject(
  collector: MissingCollector,
  objectName: string,
  value: unknown,
  path: readonly string[],
) {
  if (!isRecord(value)) return;
  const resolved = resolveEmbedded(collector.schema, objectName, value);
  if (!resolved) return;
  for (const { formField, field } of embeddedEntries(resolved)) {
    if (field.update === 'serverSet') continue;
    const childPath = [...path, formField.name];
    const child = value[formField.name];
    if (isRequiredField(field) && isMissingValue(child)) {
      collector.errors[fieldPath(childPath)] = collector.messages.required;
      continue;
    }
    const minItems = tooFewItems(field.type, child);
    if (minItems !== null) collector.errors[fieldPath(childPath)] = collector.messages.minItems(minItems);
    else if (field.type.type === 'object' || field.type.type === 'objectList') {
      collectMissingNested(collector, field.type, child, childPath, resolved.schemaName);
    }
  }
}

function collectMissingNested(
  collector: MissingCollector,
  type: NestedType,
  value: unknown,
  path: readonly string[],
  container: string | null,
) {
  if (!rendersNestedRows(type, container)) {
    const field: Field = { description: '', type, update: 'mutable' };
    if (isMissingNestedValue(collector.schema, field, value)) {
      collector.errors[fieldPath(path)] = collector.messages.required;
    }
    return;
  }
  if (type.type === 'object') {
    collectMissingInObject(collector, type.objectName, value, path);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, item] of Object.entries(value))
    collectMissingInObject(collector, type.objectName, item, [...path, key]);
}

export function validateRequired(
  data: FieldValues,
  fields: Fields,
  mode: FormMode,
  messages: RequiredMessages | string,
  visible?: ReadonlySet<string>,
  schema?: Schema,
  nested?: NestedErrorPaths,
): FieldErrors {
  const resolvedMessages: RequiredMessages =
    typeof messages === 'string' ? { required: messages, minItems: () => messages } : messages;
  const required = resolvedMessages.required;
  const errors: FieldErrors = {};
  for (const [name, field] of Object.entries(fields.properties)) {
    if (visible && !visible.has(name)) continue;
    const value = data[name];
    if (isRequiredField(field, mode) && isMissingValue(value)) {
      errors[name] = required;
      continue;
    }
    if (!schema || field.update === 'serverSet' || (mode === 'edit' && field.update === 'immutable')) continue;
    const { type } = field;
    const minItems = tooFewItems(type, value);
    if (minItems !== null) {
      errors[name] = resolvedMessages.minItems(minItems);
    } else if (type.type === 'object' || type.type === 'objectList') {
      if (nested && !nested.opaque.has(name)) {
        collectMissingNested({ schema, messages: resolvedMessages, errors }, type, value, [name], nested.container);
      } else if (isMissingNestedValue(schema, field, value)) {
        errors[name] = required;
      }
    }
  }
  return errors;
}

export type ValidatedFormat = Extract<StringFormat, 'localTime' | 'localDate' | 'emailAddress'>;
export type FieldRule = 'pattern' | 'reserved';
export type FormatIssue = ValidatedFormat | WidgetValidation;

export interface FormatMessages {
  localTime: string;
  localDate: string;
  emailAddress: string;
  pattern: string;
  reserved: string;
  widget: (validation: WidgetValidation) => string;
}

function invalidString(format: StringFormat, value: unknown): ValidatedFormat | null {
  if (typeof value !== 'string' || value === '') return null;
  switch (format) {
    case 'localTime':
      return parseLocalTime(value) === null ? format : null;
    case 'localDate':
      return parseLocalDate(value) === null ? format : null;
    case 'emailAddress':
      return isEmailAddress(value) ? null : format;
    default:
      return null;
  }
}

function invalidScalar(type: ScalarType | MapValueType, value: unknown, scope: ValidationScope): FormatIssue | null {
  return scope === 'field' && type.type === 'string' ? invalidString(type.format, value) : null;
}

function invalidNested(schema: Schema, objectName: string, value: unknown, scope: ValidationScope): FormatIssue | null {
  if (!isRecord(value)) return null;
  const resolved = resolveEmbedded(schema, objectName, value);
  if (!resolved) return null;
  for (const { formField, field } of embeddedEntries(resolved)) {
    if (field.update === 'serverSet') continue;
    const invalid = invalidValue(schema, field.type, value[formField.name], resolved.schemaName, scope);
    if (invalid) return invalid;
  }
  return null;
}

function widgetIssue(
  schema: Schema,
  type: FieldType,
  value: unknown,
  container: string | null,
  scope: ValidationScope,
): WidgetValidation | null {
  const validation = resolveWidget(type, container).validate;
  if (!validation || validation.scope !== scope) return null;
  return validation.isInvalid(value, { schema, type, container }) ? validation : null;
}

function invalidValue(
  schema: Schema,
  type: FieldType,
  value: unknown,
  container: string | null,
  scope: ValidationScope,
): FormatIssue | null {
  const own = widgetIssue(schema, type, value, container, scope);
  if (own) return own;
  switch (type.type) {
    case 'string':
      return invalidScalar(type, value, scope);
    case 'object':
      return invalidNested(schema, type.objectName, value, scope);
    case 'objectList':
      if (!isRecord(value)) return null;
      for (const item of Object.values(value)) {
        const invalid = invalidNested(schema, type.objectName, item, scope);
        if (invalid) return invalid;
      }
      return null;
    case 'set':
      if (!isRecord(value)) return null;
      for (const key of Object.keys(value)) {
        const invalid = invalidScalar(type.class, key, scope);
        if (invalid) return invalid;
      }
      return null;
    case 'map': {
      if (!isRecord(value)) return null;
      const { keyClass, valueClass } = type;
      for (const [key, item] of Object.entries(value)) {
        const invalid =
          invalidScalar(keyClass, key, scope) ??
          (valueClass.type === 'object'
            ? invalidNested(schema, valueClass.objectName, item, scope)
            : invalidScalar(valueClass, item, scope));
        if (invalid) return invalid;
      }
      return null;
    }
    default:
      return null;
  }
}

const FIELD_PATTERNS = new Map<string, RegExp | null>();

export function fieldPattern(pattern: string): RegExp | null {
  let regex = FIELD_PATTERNS.get(pattern);
  if (regex === undefined) {
    try {
      regex = new RegExp(pattern, 'u');
    } catch {
      regex = null;
    }
    FIELD_PATTERNS.set(pattern, regex);
  }
  return regex;
}

export function fieldRuleIssue(field: Field, value: unknown): FieldRule | null {
  if (typeof value !== 'string') return null;
  const trimmed = field.trim ? value.trim() : value;
  if (trimmed === '') return null;
  const normalized = field.lowercase ? trimmed.toLowerCase() : trimmed;
  if (field.reserved?.includes(normalized.toLowerCase())) return 'reserved';
  return field.pattern && fieldPattern(field.pattern)?.test(normalized) === false ? 'pattern' : null;
}

export function validMapKey(field: Field, key: string): boolean {
  if (key === '') return false;
  if (field.keyMaxLength !== undefined && [...key].length > field.keyMaxLength) return false;
  return !field.keyPattern || fieldPattern(field.keyPattern)?.test(key) !== false;
}

function formatMessage(issue: FormatIssue, messages: FormatMessages): string {
  return typeof issue === 'string' ? messages[issue] : messages.widget(issue);
}

export function formValidationIssue(
  data: FieldValues,
  fields: Fields,
  schema: Schema,
  visible?: ReadonlySet<string>,
  container: string | null = null,
): WidgetValidation | null {
  for (const [name, field] of Object.entries(fields.properties)) {
    if (visible && !visible.has(name)) continue;
    if (field.update === 'serverSet') continue;
    const invalid = invalidValue(schema, field.type, data[name], container, 'form');
    if (invalid && typeof invalid !== 'string') return invalid;
  }
  return null;
}

interface InvalidCollector {
  schema: Schema;
  messages: FormatMessages;
  errors: FieldErrors;
}

function collectInvalidInObject(
  collector: InvalidCollector,
  objectName: string,
  value: unknown,
  path: readonly string[],
) {
  if (!isRecord(value)) return;
  const resolved = resolveEmbedded(collector.schema, objectName, value);
  if (!resolved) return;
  for (const { formField, field } of embeddedEntries(resolved)) {
    if (field.update === 'serverSet') continue;
    collectInvalid(collector, field.type, value[formField.name], [...path, formField.name], resolved.schemaName);
  }
}

function collectInvalid(
  collector: InvalidCollector,
  type: FieldType,
  value: unknown,
  path: readonly string[],
  container: string | null,
) {
  const { schema } = collector;
  const descends =
    (type.type === 'object' || type.type === 'objectList') &&
    rendersNestedRows(type, container) &&
    !widgetIssue(schema, type, value, container, 'field');
  if (!descends) {
    const invalid = invalidValue(schema, type, value, container, 'field');
    if (invalid) collector.errors[fieldPath(path)] = formatMessage(invalid, collector.messages);
    return;
  }
  if (type.type === 'object') {
    collectInvalidInObject(collector, type.objectName, value, path);
    return;
  }
  if (type.type !== 'objectList' || !isRecord(value)) return;
  for (const [key, item] of Object.entries(value))
    collectInvalidInObject(collector, type.objectName, item, [...path, key]);
}

export function validateFormat(
  data: FieldValues,
  fields: Fields,
  schema: Schema,
  messages: FormatMessages,
  visible?: ReadonlySet<string>,
  container: string | null = null,
  nested?: NestedErrorPaths,
): FieldErrors {
  const errors: FieldErrors = {};
  const collector: InvalidCollector = { schema, messages, errors };
  for (const [name, field] of Object.entries(fields.properties)) {
    if (visible && !visible.has(name)) continue;
    if (field.update === 'serverSet') continue;
    const rule = fieldRuleIssue(field, data[name]);
    if (rule) {
      errors[name] = (rule === 'pattern' && field.patternHint) || messages[rule];
      continue;
    }
    if (nested && !nested.opaque.has(name)) {
      collectInvalid(collector, field.type, data[name], [name], nested.container);
      continue;
    }
    const invalid = invalidValue(schema, field.type, data[name], container, 'field');
    if (invalid) errors[name] = formatMessage(invalid, messages);
  }
  return errors;
}

export function buildCreatePayload(
  data: FieldValues,
  fields: Fields | null,
  options: { filtersStatic?: Record<string, unknown>; variant?: string } = {},
): FieldValues {
  const validKeys = new Set<string>(['@type', ...Object.keys(fields?.properties ?? {})]);
  const base: FieldValues = {};
  for (const [key, value] of Object.entries(options.filtersStatic ?? {})) {
    if (validKeys.has(key)) base[key] = value;
  }
  const input: FieldValues = {};
  if (options.variant) input['@type'] = options.variant;
  for (const [name, field] of Object.entries(fields?.properties ?? {})) {
    if (field.update === 'serverSet' || !(name in data)) continue;
    if (isUnchangedSecret(field, data[name])) continue;
    input[name] = data[name];
  }
  return deepMerge(base, input);
}

function withoutMaskedSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutMaskedSecrets);
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    if (nested !== SECRET_MASK) result[key] = withoutMaskedSecrets(nested);
  }
  return result;
}

export function buildUpdatePatch(original: FieldValues, data: FieldValues, fields: Fields | null): FieldValues {
  const patch: FieldValues = {};
  if (original[VARIANT_FIELD] !== data[VARIANT_FIELD]) {
    for (const [key, value] of Object.entries(data)) {
      if (key === 'id') continue;
      const field = fields?.properties[key];
      if (field?.update === 'serverSet') continue;
      if (field && isUnchangedSecret(field, value)) continue;
      patch[key] = value === undefined ? null : withoutMaskedSecrets(value);
    }
    return patch;
  }
  for (const [key, value] of Object.entries(calculateJmapPatch(original, data))) {
    const field = fields?.properties[key.split('/')[0]];
    if (field && (field.update === 'immutable' || field.update === 'serverSet')) continue;
    if (field && isUnchangedSecret(field, value)) continue;
    if (key.includes('/') && value === SECRET_MASK) continue;
    patch[key] = withoutMaskedSecrets(value);
  }
  return patch;
}

export function collectBlobUploads(
  payload: FieldValues,
  fields: Fields | null,
  original?: FieldValues,
): { blobs: Record<string, BlobUpload>; payload: FieldValues } {
  const blobs: Record<string, BlobUpload> = {};
  if (!fields) return { blobs, payload };
  const next: FieldValues = { ...payload };
  let index = 0;
  for (const [key, value] of Object.entries(payload)) {
    if (fields.properties[key.split('/')[0]]?.type.type !== 'blobId') continue;
    if (typeof value !== 'string' || !value) continue;
    if (original && value === original[key]) continue;
    const tag = `temp-blob-${index++}`;
    blobs[tag] = { data: value };
    next[key] = `#${tag}`;
  }
  return { blobs, payload: next };
}

export interface SetErrorMessages {
  general: string;
  invalidValue: string;
  validation: (ve: ValidationError) => string;
  propertyLabel?: (property: string) => string | undefined;
  rendersPath?: (path: readonly string[]) => boolean;
}

export function mapSetError(
  error: JmapSetError,
  knownFields: ReadonlySet<string>,
  messages: SetErrorMessages,
): { general: string; fieldErrors: FieldErrors } {
  const fieldErrors: FieldErrors = {};
  const extra: string[] = [];
  const validated = new Set(error.validationErrors?.map((ve) => ve.property));
  const labels: string[] = [];
  for (const prop of error.properties ?? []) {
    const top = prop.split('/')[0];
    if (top && knownFields.has(top)) {
      const message = error.description ?? messages.invalidValue;
      if (prop !== top && messages.rendersPath?.(prop.split(FIELD_PATH_SEPARATOR))) {
        fieldErrors[prop] = message;
        continue;
      }
      const label = prop !== top ? messages.propertyLabel?.(prop) : undefined;
      if (label) labels.push(label);
      fieldErrors[top] = label ? `${label}: ${message}` : message;
    } else if (!validated.has(prop)) extra.push(`${prop}: ${messages.invalidValue}`);
  }
  for (const ve of error.validationErrors ?? []) {
    if (!ve.property) continue;
    const top = ve.property.split('/')[0];
    if (knownFields.has(top)) {
      fieldErrors[top] = messages.validation(ve);
    } else {
      extra.push(`${ve.property}: ${ve.value && ve.value.length > 0 ? ve.value : ve.type}`);
    }
  }
  const general = labels.length > 0 ? `${messages.general} (${labels.join(', ')})` : messages.general;
  return { general: [general, ...extra].join('\n'), fieldErrors };
}

export function conflictFieldErrors(
  error: JmapSetError,
  conflicts: Readonly<Record<string, (t: TFunction) => string>> | undefined,
  t: TFunction,
): FieldErrors {
  const errors: FieldErrors = {};
  if (error.type !== PRIMARY_KEY_VIOLATION || !conflicts) return errors;
  for (const property of error.properties ?? []) {
    if (Object.hasOwn(conflicts, property)) errors[property] = conflicts[property](t);
  }
  return errors;
}

export function combineForms(parent: Form | null, variant: Form | null): Form | null {
  const sections = [...(parent?.sections ?? []), ...(variant?.sections ?? [])];
  if (sections.length === 0) return null;
  return {
    title: parent?.title ?? variant?.title,
    subtitle: parent?.subtitle ?? variant?.subtitle,
    sections,
  };
}

export function validatedFieldNames(
  formNames: ReadonlySet<string>,
  fields: Fields,
  hidden: ReadonlySet<string>,
): ReadonlySet<string> | undefined {
  if (hidden.size === 0) return formNames.size > 0 ? formNames : undefined;
  const names = new Set(formNames.size > 0 ? formNames : Object.keys(fields.properties));
  for (const name of hidden) names.delete(name);
  return names;
}

export function formFieldNames(...forms: (Form | null | undefined)[]): Set<string> {
  const names = new Set<string>();
  for (const form of forms) {
    for (const section of form?.sections ?? []) {
      for (const ff of section.fields) names.add(ff.name);
    }
  }
  return names;
}

export function formFieldLabels(...forms: (Form | null | undefined)[]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const form of forms) {
    for (const section of form?.sections ?? []) {
      for (const ff of section.fields) labels.set(ff.name, ff.label);
    }
  }
  return labels;
}

export function referencedObjectNames(type: FieldType): string[] {
  switch (type.type) {
    case 'objectId':
    case 'object':
    case 'objectList':
      return [type.objectName];
    case 'set':
      return type.class.type === 'objectId' ? [type.class.objectName] : [];
    case 'map': {
      const names: string[] = [];
      if (type.keyClass.type === 'objectId') names.push(type.keyClass.objectName);
      if (type.valueClass.type === 'object') names.push(type.valueClass.objectName);
      return names;
    }
    default:
      return [];
  }
}

export function filterAccessibleFields(
  fields: Fields | null,
  schema: Schema,
  canGet: (permissionPrefix: string) => boolean,
  container: string | null = null,
): Fields | null {
  if (!fields) return null;
  const properties: Record<string, Field> = {};
  for (const [name, field] of Object.entries(fields.properties)) {
    const blocked =
      !widgetTraits(field.type, container).ownAccessCheck &&
      referencedObjectNames(field.type).some((objectName) => {
        const resolved = resolveObject(schema, objectName);
        return resolved ? !canGet(resolved.permissionPrefix) : false;
      });
    if (!blocked) properties[name] = field;
  }
  return { ...fields, properties };
}

export const VARIANT_FIELD = '@type';

export interface RenderableField {
  formField: FormField;
  field: Field | null;
}

export interface RenderableSection {
  key: string;
  title?: string;
  fields: RenderableField[];
}

const NO_HIDDEN_FIELDS: ReadonlySet<string> = new Set();

export function buildSections(
  form: Form | null,
  fields: Fields | null,
  mode: FormMode,
  hidden: ReadonlySet<string> = NO_HIDDEN_FIELDS,
): RenderableSection[] {
  const visible = (field: Field) =>
    mode === 'create' ? field.update !== 'serverSet' : !widgetTraits(field.type).createOnly;
  if (!form) {
    if (!fields) return [];
    const all = Object.entries(fields.properties)
      .filter(([name, field]) => !hidden.has(name) && visible(field))
      .map(([name, field]) => ({ formField: { name, label: name }, field }));
    return all.length > 0 ? [{ key: 'section-0', fields: all }] : [];
  }
  const sections: RenderableSection[] = [];
  form.sections.forEach((section, index) => {
    const rendered: RenderableField[] = [];
    for (const ff of section.fields) {
      if (ff.name === VARIANT_FIELD) {
        rendered.push({ formField: ff, field: null });
        continue;
      }
      if (hidden.has(ff.name)) continue;
      const field = fields?.properties[ff.name];
      if (field && visible(field)) rendered.push({ formField: ff, field });
    }
    if (rendered.length > 0) sections.push({ key: `section-${index}`, title: section.title, fields: rendered });
  });
  return sections;
}

export function withoutSectionTitles(
  sections: RenderableSection[],
  fieldNames: readonly string[] | undefined,
): RenderableSection[] {
  if (!fieldNames || fieldNames.length === 0) return sections;
  return sections.map((section) =>
    section.title && section.fields.some(({ formField }) => fieldNames.includes(formField.name))
      ? { ...section, title: undefined }
      : section,
  );
}

export function collectFetchProperties(schema: Schema, view: ResolvedView, viewName: string): string[] {
  const { object, resolvedSchema } = view;
  const names = new Set<string>(['id']);
  const add = (form: Form | null | undefined) => {
    for (const section of form?.sections ?? []) {
      for (const ff of section.fields) {
        if (ff.name && ff.name !== VARIANT_FIELD) names.add(ff.name);
      }
    }
  };
  if (resolvedSchema.type === 'multiple') {
    names.add(VARIANT_FIELD);
    add(schema.forms[viewName] ?? schema.forms[object.objectName]);
    for (const variant of resolvedSchema.variants) {
      if (variant.schemaName) add(schema.forms[variant.schemaName]);
    }
  } else {
    const form = resolveForm(schema, viewName, object.objectName, resolvedSchema.schemaName);
    if (form) add(form);
    else for (const name of Object.keys(resolvedSchema.fields.properties)) names.add(name);
  }
  return Array.from(names);
}
