/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect, useReducer } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSchemaStore } from '@/stores/schemaStore';
import { usePermissionCheckers } from '@/hooks/usePermissions';
import { useResolvedView } from '@/hooks/useResolvedView';
import { toast } from '@/hooks/use-toast';
import {
  buildCreateDefaults,
  buildEmbeddedDefaults,
  deepMerge,
  getDisplayProperty,
  resolveForm,
  resolveVariantForm,
  type ResolvedView,
} from '@/lib/schemaResolver';
import { coerceLabel } from '@/lib/objectOptions';
import { layoutViewFor } from '@/lib/layout';
import { nestedFieldLabel, switchVariantValues } from '@/lib/embeddedSchema';
import { errorMessage, friendlySetError, validationErrorMessage } from '@/lib/jmapErrors';
import { logFormChange } from '@/lib/debug';
import { useJmapObject } from '@/data/objects';
import { useJmapSet } from '@/data/mutations';
import { SECRET_MASK } from '@/lib/jmapUtils';
import { jmapGetOne } from '@/services/jmap/client';
import { objectHasRights, RIGHTS_PROPERTY } from '@/lib/recordRights';
import {
  buildCreatePayload,
  buildSections,
  changedKeys,
  buildUpdatePatch,
  collectBlobUploads,
  collectFetchProperties,
  combineForms,
  conflictFieldErrors,
  filterAccessibleFields,
  formFieldNames,
  formValidationIssue,
  mapSetError,
  mergeFieldErrors,
  rendersNestedPath,
  validateFormat,
  validateRequired,
  validatedFieldNames,
  VARIANT_FIELD,
  withoutSectionTitles,
  type FieldErrors,
  type FieldValues,
  type FormatMessages,
} from '@/components/forms/formLogic';
import { formReducer, initialFormState, isFormDirty, type FormState } from '@/components/forms/formReducer';
import { useUnsavedChangesGuard } from '@/components/forms/useUnsavedChangesGuard';
import { resolveFormExtension } from '@/extensions/forms';
import {
  derivedValuesFor,
  NO_DERIVED_VALUES,
  withDerivedPlaceholders,
  withDerivedValues,
} from '@/extensions/derivedValues';
import type { FormExtension, FormOverrides, FormSurface } from '@/extensions/types';
import type { FormMode } from '@/components/forms/formContext';
import type { JmapSetError } from '@/types/jmap';
import type { Field, Fields, Form, FormField, Schema, StringFormat } from '@/types/schema';

export const FULL_FORM_PARAM = 'form';
export const FULL_FORM_VALUE = 'full';
const CREATE_ID = 'new-0';
const SECRET_FORMATS: ReadonlySet<StringFormat> = new Set(['secret', 'secretText']);

function createDefaults(
  schema: Schema,
  view: ResolvedView,
  variant: string | undefined,
  createValues: FieldValues | undefined,
): FieldValues {
  const defaults = buildCreateDefaults(schema, view.object, view.resolvedSchema, variant, view.list?.filtersStatic);
  const data = createValues ? deepMerge(defaults, createValues) : defaults;
  if (variant) data[VARIANT_FIELD] = variant;
  return data;
}

function initialCreateVariant(view: ResolvedView): string | undefined {
  const { resolvedSchema, list } = view;
  if (resolvedSchema.type !== 'multiple') return undefined;
  const fromFilter = list?.filtersStatic?.[VARIANT_FIELD];
  return typeof fromFilter === 'string' ? fromFilter : (resolvedSchema.variants[0]?.name ?? '');
}

function initialState(
  schema: Schema | null,
  view: ResolvedView | null,
  mode: FormMode,
  createValues: FieldValues | undefined,
): FormState {
  if (mode !== 'create' || !schema || !view) return initialFormState();
  const variant = initialCreateVariant(view);
  return initialFormState(createDefaults(schema, view, variant, createValues), variant ?? '', view);
}

function loadedVariant(view: ResolvedView, data: FieldValues): string {
  if (view.resolvedSchema.type !== 'multiple') return '';
  const type = data[VARIANT_FIELD];
  return typeof type === 'string' ? type : (view.resolvedSchema.variants[0]?.name ?? '');
}

export interface FieldRenderProps {
  field: Field;
  formField: FormField;
  data: FieldValues;
  errors: FieldErrors;
  readOnly: boolean;
  onFieldChange: (name: string, value: unknown) => void;
}

export type FieldOverrides = FormOverrides;

function mergeOverrides(registered: FormOverrides | undefined, given: FormOverrides | undefined): FormOverrides {
  if (!registered) return given ?? {};
  if (!given) return registered;
  const validators = [registered.validate, given.validate].filter((v) => v !== undefined);
  return {
    hidden: [...(registered.hidden ?? []), ...(given.hidden ?? [])],
    hiddenWithout: { ...registered.hiddenWithout, ...given.hiddenWithout },
    hiddenWhen: { ...registered.hiddenWhen, ...given.hiddenWhen },
    untitled: [...(registered.untitled ?? []), ...(given.untitled ?? [])],
    render: { ...registered.render, ...given.render },
    conflicts: { ...registered.conflicts, ...given.conflicts },
    validate:
      validators.length > 0
        ? (data, t) => Object.assign({}, ...validators.map((validate) => validate(data, t))) as FieldErrors
        : undefined,
  };
}

export interface DynamicFormOptions {
  accountId?: string;
  fieldOverrides?: FieldOverrides;
  createValues?: FieldValues;
  showCreatedValues?: boolean;
  missingMessage?: string;
}

export function useDynamicForm(
  viewName: string,
  objectId: string | null,
  {
    accountId,
    fieldOverrides: givenOverrides,
    createValues,
    showCreatedValues = true,
    missingMessage,
  }: DynamicFormOptions = {},
) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const schema = useSchemaStore((s) => s.schema);
  const viewToSection = useSchemaStore((s) => s.viewToSection);
  const { canGet } = usePermissionCheckers();
  const resolved = useResolvedView(viewName);
  const mode: FormMode = objectId === null ? 'create' : 'edit';
  const isSingleton = resolved?.object.objectType.type === 'singleton';
  const objectName = resolved?.object.objectName;
  const surface: FormSurface = isSingleton ? 'singleton' : mode;
  const [searchParams] = useSearchParams();
  const registered = resolveFormExtension(viewName, objectName, surface);
  const extension: FormExtension | null =
    registered?.skippable && searchParams.get(FULL_FORM_PARAM) === FULL_FORM_VALUE ? null : registered;
  const fieldOverrides = mergeOverrides(extension?.overrides, givenOverrides);

  const [state, dispatch] = useReducer(formReducer, null, () => initialState(schema, resolved, mode, createValues));
  const isDirty = isFormDirty(state);

  if (mode === 'create' && schema && resolved && state.source !== resolved) {
    const variant = initialCreateVariant(resolved);
    dispatch({
      type: 'load',
      data: createDefaults(schema, resolved, variant, createValues),
      variant: variant ?? '',
      source: resolved,
    });
  }

  const objectQuery = useJmapObject(
    objectName,
    mode === 'create' ? null : objectId,
    schema && resolved
      ? [
          ...collectFetchProperties(schema, resolved, viewName),
          ...(extension?.fetch ?? []),
          ...(objectHasRights(schema, resolved.object.objectName) ? [RIGHTS_PROPERTY] : []),
        ]
      : ['id'],
    { staleTime: 0, refetchOnMount: 'always', accountId },
  );
  if (objectQuery.data && objectQuery.data !== state.source && !isDirty && resolved) {
    dispatch({
      type: 'load',
      data: { ...objectQuery.data },
      variant: loadedVariant(resolved, objectQuery.data),
      source: objectQuery.data,
    });
  }

  useEffect(() => {
    logFormChange(`${viewName}${objectId ? ` (${objectId})` : ' (new)'}`, state.data);
  }, [state.data, viewName, objectId]);

  const setMutation = useJmapSet(objectName);
  const saving = setMutation.isPending;
  const guard = useUnsavedChangesGuard(isDirty && !saving);

  const sch = resolved?.resolvedSchema ?? null;
  const variant = sch?.type === 'multiple' ? sch.variants.find((v) => v.name === state.variant) : undefined;
  const schemaName = !sch ? null : sch.type === 'single' ? sch.schemaName : (variant?.schemaName ?? null);
  const rawFields: Fields | null = !sch ? null : sch.type === 'single' ? sch.fields : (variant?.fields ?? null);
  const fields = schema ? filterAccessibleFields(rawFields, schema, canGet, schemaName) : null;

  let parentForm: Form | null = null;
  let variantForm: Form | null = null;
  if (schema && resolved && sch) {
    if (sch.type === 'single') {
      variantForm = resolveForm(schema, viewName, resolved.object.objectName, sch.schemaName);
    } else {
      parentForm = schema.forms[viewName] ?? schema.forms[resolved.object.objectName] ?? null;
      variantForm = variant
        ? resolveVariantForm(schema, viewName, resolved.object.objectName, variant.schemaName)
        : null;
    }
  }
  const form = sch?.type === 'multiple' ? combineForms(parentForm, variantForm) : variantForm;
  const hidden = new Set(fieldOverrides.hidden);
  for (const [name, prefix] of Object.entries(fieldOverrides.hiddenWithout ?? {})) {
    if (!canGet(prefix)) hidden.add(name);
  }
  for (const [name, when] of Object.entries(fieldOverrides.hiddenWhen ?? {})) {
    if (when(state.data)) hidden.add(name);
  }
  const derived = mode === 'create' ? derivedValuesFor(fields) : NO_DERIVED_VALUES;
  const sections = withDerivedPlaceholders(
    withoutSectionTitles(buildSections(form, fields, mode, hidden), fieldOverrides.untitled),
    state.data,
    derived,
  );

  const loading = mode === 'edit' && objectQuery.fetchStatus !== 'idle' && !objectQuery.isFetchedAfterMount;
  const loadError =
    mode === 'create'
      ? null
      : objectQuery.isError
        ? errorMessage(objectQuery.error, t('form.failedToLoadData', 'Failed to load data.'))
        : objectQuery.isSuccess && !objectQuery.data
          ? (missingMessage ?? t('form.objectNotFound', 'Object not found.'))
          : null;
  const loadFailed = mode === 'edit' && loadError !== null && !objectQuery.data;
  const retryLoad = () => void objectQuery.refetch();

  const labelProperty = schema ? (resolved?.list?.labelProperty ?? getDisplayProperty(schema, viewName)) : undefined;
  const recordLabel = labelProperty ? coerceLabel(state.data[labelProperty], '') : '';

  const listView = schema ? layoutViewFor(schema, viewToSection, viewName) : null;
  const listPath = listView ? `/${viewToSection[listView]}/${listView}` : '/';
  const leaveToList = () => {
    guard.allowNextNavigation();
    navigate(listPath);
  };
  const goBack = () => {
    if (hasHistory()) navigate(-1);
    else navigate(isSingleton ? '/' : listPath);
  };
  const cancel = () => {
    if (isSingleton && !hasHistory()) dispatch({ type: 'revert' });
    else goBack();
  };

  const applySetError = (error: JmapSetError) => {
    const known = new Set(Object.keys(fields?.properties ?? {}));
    for (const name of hidden) known.delete(name);
    const { general, fieldErrors } = mapSetError(error, known, {
      general: friendlySetError(error),
      invalidValue: t('form.invalidValue', 'Invalid value.'),
      validation: validationErrorMessage,
      propertyLabel: schema ? (property) => nestedFieldLabel(schema, fields, state.data, property) : undefined,
      rendersPath:
        schema && fields
          ? (path) =>
              rendersNestedPath(schema, fields, path, {
                container: schemaName,
                opaque: new Set(Object.keys(fieldOverrides.render ?? {})),
              })
          : undefined,
    });
    const conflicts = conflictFieldErrors(error, fieldOverrides.conflicts, t);
    dispatch({
      type: 'setErrors',
      generalError:
        Object.keys(conflicts).length > 0 ? t('form.correctErrorsBelow', 'Please correct the errors below.') : general,
      fieldErrors: { ...fieldErrors, ...conflicts },
    });
  };

  const notConfirmed = () =>
    dispatch({ type: 'setErrors', generalError: t('form.notConfirmed', 'The server did not confirm the change.') });

  const setField = (name: string, value: unknown) => {
    const validate = fieldOverrides.validate;
    dispatch({ type: 'setField', name, value, resolve: validate ? (data) => validate(data, t) : undefined });
  };

  const formatMessages: FormatMessages = {
    localTime: t('form.invalidLocalTime', 'Enter a valid time.'),
    localDate: t('form.invalidLocalDate', 'Enter a valid date as YYYY-MM-DD.'),
    emailAddress: t('form.invalidEmail', 'Enter a valid email address.'),
    pattern: t('form.invalidPattern', 'This value is not in the accepted format.'),
    reserved: t('form.reservedValue', 'This value is reserved; choose another one.'),
    widget: (validation) => validation.message(t),
  };

  const scalarFormatMessages: FormatMessages = { ...formatMessages, widget: () => '' };

  const checkField = (name: string) => {
    const validate = fieldOverrides.validate;
    const field = fields?.properties[name];
    const check = (data: FieldValues) =>
      validate?.(data, t)[name] ??
      (schema && field
        ? validateFormat(data, { properties: { [name]: field } }, schema, scalarFormatMessages)[name] || undefined
        : undefined);
    dispatch({ type: 'checkField', name, check });
  };

  const setVariant = (next: string) => {
    if (!schema || !resolved || resolved.resolvedSchema.type !== 'multiple') return;
    const { variants } = resolved.resolvedSchema;
    const defaults =
      mode === 'create'
        ? createDefaults(schema, resolved, next, createValues)
        : buildEmbeddedDefaults(schema, resolved.object.objectName, {}, next);
    const data = switchVariantValues(
      variants.find((v) => v.name === state.variant)?.fields,
      variants.find((v) => v.name === next)?.fields,
      state.data,
      defaults,
      mode === 'edit' ? state.original : undefined,
    );
    dispatch({ type: 'setVariant', variant: next, data });
  };

  const save = async () => {
    if (!resolved || saving) return;
    const data = withDerivedValues(state.data, derived);
    for (const name of changedKeys(state.data, data)) dispatch({ type: 'setField', name, value: data[name] });
    if (fields) {
      const visibleNames = validatedFieldNames(formFieldNames(parentForm, variantForm), fields, hidden);
      const nested = { container: schemaName, opaque: new Set(Object.keys(fieldOverrides.render ?? {})) };
      const errors = mergeFieldErrors(
        validateRequired(
          data,
          fields,
          mode,
          {
            required: t('form.required', 'This field is required.'),
            minItems: (count) => t('form.minItems', 'Add at least {{count}} entries.', { count }),
          },
          visibleNames,
          schema ?? undefined,
          nested,
        ),
        fieldOverrides.validate?.(data, t) ?? {},
        schema ? validateFormat(data, fields, schema, formatMessages, visibleNames, schemaName, nested) : {},
      );
      if (Object.keys(errors).length > 0) {
        dispatch({
          type: 'setErrors',
          generalError: t('form.correctErrorsBelow', 'Please correct the errors below.'),
          fieldErrors: errors,
        });
        return;
      }
    }
    const formIssue = fields && schema ? formValidationIssue(data, fields, schema, undefined, schemaName) : null;
    if (formIssue) {
      dispatch({ type: 'setErrors', generalError: formIssue.message(t) });
      return;
    }
    dispatch({ type: 'setErrors', generalError: null });

    try {
      if (mode === 'create') {
        const { blobs, payload } = collectBlobUploads(
          buildCreatePayload(data, fields, {
            filtersStatic: resolved.list?.filtersStatic,
            variant: resolved.resolvedSchema.type === 'multiple' ? state.variant : undefined,
          }),
          fields,
        );
        const result = await setMutation.mutateAsync({ create: { [CREATE_ID]: payload }, blobs, accountId });
        const created = result.created?.[CREATE_ID];
        if (created) {
          const extras = showCreatedValues ? generatedSecrets(created, fields) : {};
          const id = String(created.id);
          const links = showCreatedValues
            ? await createdLinks(resolved.object.objectName, id, extension?.createdLinks, accountId)
            : {};
          if (showCreatedValues && (Object.keys(extras).length > 0 || Object.keys(links).length > 0)) {
            dispatch({ type: 'created', result: { id, values: extras, links } });
          } else {
            toast({ title: t('form.createdSuccess', 'Created successfully'), variant: 'success' });
            dispatch({ type: 'commit' });
            leaveToList();
          }
        } else if (result.notCreated?.[CREATE_ID]) {
          applySetError(result.notCreated[CREATE_ID]);
        } else {
          notConfirmed();
        }
        return;
      }

      const patch = buildUpdatePatch(state.original, data, fields);
      if (Object.keys(patch).length === 0) {
        toast({ title: t('form.noChangesToSave', 'No changes to save'), variant: 'default' });
        return;
      }
      const { blobs, payload } = collectBlobUploads(patch, fields, state.original);
      const updateId = objectId!;
      const result = await setMutation.mutateAsync({ update: { [updateId]: payload }, blobs, accountId });
      if (result.updated && updateId in result.updated) {
        toast({ title: t('form.savedSuccess', 'Saved successfully'), variant: 'success' });
        dispatch({ type: 'commit' });
        if (!isSingleton) leaveToList();
      } else if (result.notUpdated?.[updateId]) {
        applySetError(result.notUpdated[updateId]);
      } else {
        notConfirmed();
      }
    } catch (err) {
      dispatch({ type: 'setErrors', generalError: errorMessage(err, t('form.failedToSave', 'Failed to save.')) });
    }
  };

  const remove = async () => {
    if (!resolved || !objectId) return;
    dispatch({ type: 'setErrors', generalError: null });
    try {
      const result = await setMutation.mutateAsync({ destroy: [objectId], accountId });
      if (result.destroyed?.includes(objectId)) {
        const label = resolved.list?.singularName ?? resolved.object.objectType.description;
        toast({
          title: t('form.deletedSuccess', '{{name}} deleted successfully', {
            name: label.charAt(0).toUpperCase() + label.slice(1),
          }),
          variant: 'success',
        });
        dispatch({ type: 'commit' });
        leaveToList();
      } else if (result.notDestroyed?.[objectId]) {
        dispatch({ type: 'setErrors', generalError: friendlySetError(result.notDestroyed[objectId]) });
      } else {
        notConfirmed();
      }
    } catch (err) {
      dispatch({ type: 'setErrors', generalError: errorMessage(err, t('form.failedToDelete', 'Failed to delete.')) });
    }
  };

  const continueAfterCreate = () => {
    dispatch({ type: 'commit' });
    leaveToList();
  };

  return {
    schema,
    resolved,
    mode,
    isSingleton,
    state,
    isDirty,
    saving,
    loading,
    loadError,
    loadFailed,
    retryLoad,
    fields,
    parentForm,
    variantForm,
    form,
    sections,
    schemaName,
    extension,
    fieldOverrides,
    recordLabel,
    guard,
    setField,
    checkField,
    setVariant,
    save,
    remove,
    continueAfterCreate,
    goBack,
    cancel,
  };
}

function generatedSecrets(created: Readonly<FieldValues>, fields: Fields | null): FieldValues {
  const secrets: FieldValues = {};
  for (const [name, value] of Object.entries(created)) {
    const type = fields?.properties[name]?.type;
    if (
      type?.type === 'string' &&
      SECRET_FORMATS.has(type.format) &&
      typeof value === 'string' &&
      value !== '' &&
      value !== SECRET_MASK
    ) {
      secrets[name] = value;
    }
  }
  return secrets;
}

async function createdLinks(
  objectName: string,
  id: string,
  properties: readonly string[] | undefined,
  accountId: string | undefined,
): Promise<FieldValues> {
  const links: FieldValues = {};
  if (!properties?.length) return links;
  const record = await jmapGetOne(objectName, id, ['id', ...properties], { accountId }).catch(() => null);
  for (const name of properties) {
    const value = record?.[name];
    if (typeof value === 'string' && value !== '') links[name] = value;
  }
  return links;
}

function hasHistory(): boolean {
  const state: unknown = window.history.state;
  return (
    typeof state === 'object' && state !== null && 'idx' in state && typeof state.idx === 'number' && state.idx > 0
  );
}

export type DynamicFormModel = ReturnType<typeof useDynamicForm>;
