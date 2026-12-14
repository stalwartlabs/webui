/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import {
  changedKeys,
  valuesEqual,
  withoutErrorsOf,
  type FieldErrors,
  type FieldValues,
} from '@/components/forms/formLogic';

export interface CreatedResult {
  id: string;
  values: FieldValues;
  links: FieldValues;
}

export interface FormState {
  data: FieldValues;
  original: FieldValues;
  variant: string;
  dirty: ReadonlySet<string>;
  fieldErrors: FieldErrors;
  generalError: string | null;
  errorsId: number;
  created: CreatedResult | null;
  source: unknown;
}

export type FormAction =
  | { type: 'load'; data: FieldValues; variant: string; source: unknown }
  | { type: 'setField'; name: string; value: unknown; resolve?: (data: FieldValues) => FieldErrors }
  | { type: 'checkField'; name: string; check: (data: FieldValues) => string | undefined }
  | { type: 'setVariant'; variant: string; data: FieldValues }
  | { type: 'setErrors'; generalError: string | null; fieldErrors?: FieldErrors }
  | { type: 'commit' }
  | { type: 'revert' }
  | { type: 'created'; result: CreatedResult };

const NO_ERRORS: FieldErrors = {};
const CLEAN: ReadonlySet<string> = new Set();

export function initialFormState(data: FieldValues = {}, variant = '', source: unknown = null): FormState {
  return {
    data,
    original: data,
    variant,
    dirty: CLEAN,
    fieldErrors: NO_ERRORS,
    generalError: null,
    errorsId: 0,
    created: null,
    source,
  };
}

function withoutResolved(
  errors: FieldErrors,
  before: FieldValues,
  after: FieldValues,
  resolve: (data: FieldValues) => FieldErrors,
): FieldErrors {
  const previous = resolve(before);
  const current = resolve(after);
  const resolved = Object.keys(errors).filter((key) => errors[key] === previous[key] && current[key] === undefined);
  if (resolved.length === 0) return errors;
  const next = { ...errors };
  for (const key of resolved) delete next[key];
  return next;
}

function assignField(
  state: FormState,
  name: string,
  value: unknown,
  resolve?: (data: FieldValues) => FieldErrors,
): FormState {
  const data = { ...state.data, [name]: value };
  const isChanged = !valuesEqual(state.original[name], value);
  let dirty = state.dirty;
  if (isChanged !== dirty.has(name)) {
    const next = new Set(dirty);
    if (isChanged) next.add(name);
    else next.delete(name);
    dirty = next;
  }
  const remaining = withoutErrorsOf(state.fieldErrors, name);
  const fieldErrors =
    resolve && Object.keys(remaining).length > 0 ? withoutResolved(remaining, state.data, data, resolve) : remaining;
  const generalError = Object.keys(fieldErrors).length === 0 ? null : state.generalError;
  return { ...state, data, dirty, fieldErrors, generalError };
}

export function formReducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case 'load':
      return initialFormState(action.data, action.variant, action.source);
    case 'setField':
      return assignField(state, action.name, action.value, action.resolve);
    case 'checkField': {
      const error = action.check(state.data);
      if (error === undefined || state.fieldErrors[action.name] === error) return state;
      return { ...state, fieldErrors: { ...state.fieldErrors, [action.name]: error } };
    }
    case 'setVariant':
      return {
        ...state,
        variant: action.variant,
        data: action.data,
        dirty: changedKeys(state.original, action.data),
        fieldErrors: NO_ERRORS,
      };
    case 'setErrors': {
      const fieldErrors = action.fieldErrors ?? NO_ERRORS;
      const reported = action.generalError !== null || Object.keys(fieldErrors).length > 0;
      return {
        ...state,
        generalError: action.generalError,
        fieldErrors,
        errorsId: reported ? state.errorsId + 1 : state.errorsId,
      };
    }
    case 'commit':
      return { ...state, original: state.data, dirty: CLEAN, created: null };
    case 'revert':
      return initialFormState(state.original, state.variant, null);
    case 'created':
      return { ...state, original: state.data, dirty: CLEAN, created: action.result };
  }
}

export function isFormDirty(state: FormState): boolean {
  return state.dirty.size > 0;
}
