/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FloatingActionBar, FloatingActionDivider, FloatingActionDot } from '@/components/common/FloatingActionBar';
import { useCanAccess } from '@/hooks/usePermissions';
import { recordRights } from '@/lib/recordRights';
import { coerceLabel } from '@/lib/objectOptions';
import { TENANT_PROPERTY } from '@/lib/schemaResolver';
import { CreatedValuesDialog } from '@/components/forms/CreatedValuesDialog';
import { FormProvider } from '@/components/forms/FormProvider';
import { EnclosingSchemaContext } from '@/components/forms/formContext';
import { FormSections } from '@/components/forms/FormSections';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { formFieldLabels } from '@/components/forms/formLogic';
import { useDynamicForm, type DynamicFormModel, type DynamicFormOptions } from '@/components/forms/useDynamicForm';
import type { FormProviderProps } from '@/extensions/types';
import type { SectionCollapse } from '@/components/forms/FormSections';
import {
  collapsibleSections,
  errorSection,
  sectionOpenByDefault,
  sectionStoreKey,
} from '@/components/forms/sectionState';
import { useFormSectionStore } from '@/stores/formSectionStore';
import { withDestroyContentsNotice } from '@/lib/destroyContents';
import { cn } from '@/lib/utils';
import { resolveAccountId } from '@/services/jmap/client';
import { useAuthStore } from '@/stores/authStore';
import { pickActiveSection, type SectionBox } from '@/components/forms/sectionIndex';

const SECTION_INDEX_MIN = 3;
const PANEL_BEFORE = 'panel-before';
const PANEL_AFTER = 'panel-after';

interface DynamicFormProps extends DynamicFormOptions {
  viewName: string;
  objectId: string | null;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function useFormTitle(model: DynamicFormModel): string {
  const { t } = useTranslation();
  const { resolved, mode, isSingleton, state, parentForm, variantForm } = model;
  if (!resolved) return '';
  const titleForm = parentForm ?? variantForm;
  if (isSingleton) return titleForm?.title ?? resolved.object.objectType.description;
  const name = resolved.list?.singularName ?? resolved.object.objectType.description;
  if (mode === 'create') return t('form.createTitle', 'Create {{name}}', { name });
  const labelProperty = resolved.list?.labelProperty;
  const value = labelProperty ? coerceLabel(state.data[labelProperty], '') : '';
  return value
    ? t('form.editTitleWithValue', 'Edit {{name}}: {{value}}', { name, value })
    : t('form.editTitle', 'Edit {{name}}', { name });
}

const WIDE_QUERY = '(min-width: 80rem)';

function subscribeWide(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function isWide(): boolean {
  return window.matchMedia(WIDE_QUERY).matches;
}

const USER_SCROLL_EVENTS = ['wheel', 'touchmove', 'keydown'] as const;

interface IndexEntry {
  key: string;
  title: string;
}

function useActiveSection(ids: readonly string[]) {
  const pinned = useRef<string | null>(null);
  const [state, setState] = useState<{ active: string | undefined; present: ReadonlySet<string> }>(() => ({
    active: ids[0],
    present: new Set(ids),
  }));
  const key = ids.join('|');
  useEffect(() => {
    if (!key) return;
    const list = key.split('|');
    let frame = 0;
    const measure = () => {
      const boxes: SectionBox[] = [];
      for (const id of list) {
        const element = document.getElementById(id);
        if (element && element.getClientRects().length > 0) {
          boxes.push({ id, top: element.getBoundingClientRect().top });
        }
      }
      const root = document.scrollingElement;
      const atBottom = !!root && root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
      const active = pickActiveSection(boxes, { height: window.innerHeight, atBottom, pinned: pinned.current });
      const present = new Set(boxes.map((box) => box.id));
      setState((prev) =>
        prev.active === active && prev.present.size === present.size && [...present].every((id) => prev.present.has(id))
          ? prev
          : { active, present },
      );
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const release = () => {
      if (!pinned.current) return;
      pinned.current = null;
      update();
    };
    const resize = new ResizeObserver(update);
    for (const id of list) {
      const element = document.getElementById(id);
      if (element) resize.observe(element);
    }
    document.addEventListener('scroll', update, { capture: true, passive: true });
    window.addEventListener('resize', update);
    for (const event of USER_SCROLL_EVENTS) window.addEventListener(event, release, { passive: true });
    update();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener('scroll', update, { capture: true });
      window.removeEventListener('resize', update);
      for (const event of USER_SCROLL_EVENTS) window.removeEventListener(event, release);
    };
  }, [key]);
  const pin = (id: string) => {
    pinned.current = id;
    setState((prev) => (prev.active === id ? prev : { ...prev, active: id }));
  };
  return { ...state, pin };
}

function SectionIndex({
  entries,
  sectionId,
  onJump,
}: {
  entries: readonly IndexEntry[];
  sectionId: (key: string) => string;
  onJump: (key: string) => void;
}) {
  const { t } = useTranslation();
  const { active, present, pin } = useActiveSection(entries.map((entry) => sectionId(entry.key)));
  return (
    <nav
      aria-label={t('form.sectionIndex', 'Form sections')}
      className="sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col gap-0.5 overflow-y-auto pt-1"
    >
      {entries.map((entry) => {
        const id = sectionId(entry.key);
        if (!present.has(id)) return null;
        return (
          <button
            key={entry.key}
            type="button"
            aria-current={active === id ? 'location' : undefined}
            onClick={() => {
              pin(id);
              onJump(entry.key);
            }}
            className={cn(
              'rounded-[10px] px-3 py-1.5 text-left text-[13px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground',
              active === id &&
                'bg-highlight font-semibold text-highlight-foreground hover:bg-highlight hover:text-highlight-foreground',
            )}
          >
            {entry.title}
          </button>
        );
      })}
    </nav>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center p-12 text-muted-foreground" role="status">
      <Loader2 className="mr-2 h-6 w-6 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

function PassThrough({ children }: FormProviderProps) {
  return children;
}

export function DynamicForm({
  viewName,
  objectId,
  accountId,
  fieldOverrides,
  createValues,
  showCreatedValues,
  missingMessage,
}: DynamicFormProps) {
  const { t } = useTranslation();
  const canUpdate = useCanAccess(viewName, 'Update');
  const canDestroy = useCanAccess(viewName, 'Destroy');
  const model = useDynamicForm(viewName, objectId, {
    accountId,
    fieldOverrides,
    createValues,
    showCreatedValues,
    missingMessage,
  });
  const { schema, resolved, mode, isSingleton, state, isDirty, saving, loading, loadError } = model;
  const requestAccount = useAuthStore(
    (s) => accountId ?? (resolved ? resolveAccountId(resolved.object.objectName, s) : null),
  );
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [pendingInput, setPendingInput] = useState(false);
  const title = useFormTitle(model);
  const sectionPrefix = useId();
  const sectionId = (key: string) => `${sectionPrefix}-section-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`;
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const saveRef = useRef(model.save);
  const jumpRef = useRef<string | null>(null);
  const { fieldErrors, errorsId } = state;
  const storedOpen = useFormSectionStore((s) => s.open);
  const storeOpen = useFormSectionStore((s) => s.setOpen);
  const [acknowledged, setAcknowledged] = useState(0);
  const sections = model.sections;
  const collapsible = collapsibleSections(sections);
  const [errorAnchor, setErrorAnchor] = useState<{ id: number; key: string | null }>({ id: 0, key: null });
  if (errorAnchor.id !== errorsId) setErrorAnchor({ id: errorsId, key: errorSection(sections, fieldErrors) });
  const forced = errorsId !== acknowledged && errorAnchor.id === errorsId ? errorAnchor.key : null;
  const sectionById = new Map(sections.map((section) => [section.key, section]));
  const isOpen = (key: string) => {
    const section = sectionById.get(key);
    if (!section || key === forced) return true;
    return storedOpen[sectionStoreKey(viewName, section)] ?? sectionOpenByDefault(sections, key);
  };
  const setSectionOpen = (key: string, open: boolean) => {
    const section = sectionById.get(key);
    if (section) storeOpen(sectionStoreKey(viewName, section), open);
    setAcknowledged(errorsId);
  };
  const collapse: SectionCollapse | undefined = collapsible
    ? { isOpen, onToggle: (key) => setSectionOpen(key, !isOpen(key)) }
    : undefined;

  useEffect(() => {
    const root = rootRef.current;
    if (!root || errorsId === 0) return;
    const visible = (el: HTMLElement) => !el.closest('[hidden]');
    const target =
      Array.from(root.querySelectorAll<HTMLElement>('[aria-invalid="true"], [data-slot="field-error"]')).find(
        visible,
      ) ?? root.querySelector<HTMLElement>('[role="alert"]');
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (target.matches('input, textarea, select, button, [tabindex]')) target.focus({ preventScroll: true });
  }, [errorsId]);

  useEffect(() => {
    const key = jumpRef.current;
    if (!key) return;
    jumpRef.current = null;
    const section = document.getElementById(sectionId(key));
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    section?.focus({ preventScroll: true });
  });

  useLayoutEffect(() => {
    saveRef.current = model.save;
  });

  const save = () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && fieldsRef.current?.contains(active)) flushSync(() => active.blur());
    void saveRef.current();
  };

  if (!schema || !resolved) return <Loading label={t('form.loadingSchema', 'Loading schema...')} />;
  if (loading) return <Loading label={t('form.loadingData', 'Loading data...')} />;

  const isCreate = mode === 'create';
  const rights = recordRights(state.original);
  const readOnly = !isCreate && (!canUpdate || !rights.mayUpdate);
  const canDelete = !isCreate && !isSingleton && canDestroy && rights.mayDestroy;
  const hasChanges = isDirty || pendingInput;
  const showEditActions = isCreate || hasChanges || saving;
  const subtitle = (model.parentForm ?? model.variantForm)?.subtitle;
  const errorText = state.generalError ?? loadError;
  const header = (
    <div className="flex items-start gap-3.5 px-1 pb-1 pt-3">
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        className="shrink-0"
        onClick={model.goBack}
        aria-label={t('common.back', 'Back')}
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </Button>
      <div className="min-w-0 flex-1 pt-1">
        <h1 className="page-title break-words">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
  );

  if (model.loadFailed) {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        {header}
        <div className="rounded-xl bg-destructive-soft p-4" role="alert">
          <p className="whitespace-pre-line text-sm text-destructive">{loadError}</p>
        </div>
        <Button type="button" variant="outline" onClick={model.retryLoad}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          {t('common.retry', 'Retry')}
        </Button>
      </div>
    );
  }
  const deleteLabel = (
    resolved.list?.singularName ??
    resolved.object.objectType.description ??
    t('form.item', 'item')
  ).toLowerCase();
  const sch = resolved.resolvedSchema;
  const tenantValue = state.data[TENANT_PROPERTY];
  const { before: Before, after: After, provider: Provider = PassThrough, panelTitles } = model.extension ?? {};
  const indexEntries: IndexEntry[] = [
    ...(Before && panelTitles?.before ? [{ key: PANEL_BEFORE, title: panelTitles.before(t) }] : []),
    ...model.sections.flatMap((section) => (section.title ? [{ key: section.key, title: section.title }] : [])),
    ...(After && panelTitles?.after ? [{ key: PANEL_AFTER, title: panelTitles.after(t) }] : []),
  ];
  const showIndex = indexEntries.length >= SECTION_INDEX_MIN;
  const panelProps = {
    viewName,
    objectName: resolved.object.objectName,
    objectId: isCreate || isSingleton ? null : objectId,
    data: state.original,
    draft: state.data,
    dirty: state.dirty.size > 0,
    readOnly,
    accountId,
  };

  return (
    <div ref={rootRef} className={cn('mx-auto space-y-5', showIndex ? 'max-w-6xl' : 'max-w-5xl')}>
      {header}

      {errorText && (
        <div className="rounded-xl bg-destructive-soft p-4" role="alert">
          <p className="whitespace-pre-line text-sm text-destructive">{errorText}</p>
        </div>
      )}

      <div className={cn(showIndex && 'xl:grid xl:grid-cols-[11rem_minmax(0,1fr)] xl:items-start xl:gap-6')}>
        {showIndex && wide && (
          <SectionIndex
            entries={indexEntries}
            sectionId={sectionId}
            onJump={(key) => {
              jumpRef.current = key;
              if (collapsible && !isOpen(key)) setSectionOpen(key, true);
              else {
                const section = document.getElementById(sectionId(key));
                section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                section?.focus({ preventScroll: true });
                jumpRef.current = null;
              }
            }}
          />
        )}
        <div
          ref={fieldsRef}
          className="space-y-3.5"
          onInput={(e) => {
            if (!pendingInput && e.target instanceof Node && e.currentTarget.contains(e.target)) setPendingInput(true);
          }}
          onBlur={() => {
            if (pendingInput) setPendingInput(false);
          }}
        >
          <FormProvider
            schema={schema}
            mode={mode}
            readOnly={readOnly}
            recordLabel={model.recordLabel}
            baseline={state.original}
            tenantId={typeof tenantValue === 'string' ? tenantValue : null}
            accountId={requestAccount}
          >
            {Before && (
              <div id={sectionId(PANEL_BEFORE)} tabIndex={-1} className="scroll-mt-20 outline-none empty:hidden">
                <Before {...panelProps} />
              </div>
            )}
            <Provider data={state.data} objectId={panelProps.objectId} accountId={accountId}>
              <EnclosingSchemaContext value={model.schemaName}>
                <FormSections
                  sections={model.sections}
                  sectionId={sectionId}
                  data={state.data}
                  errors={state.fieldErrors}
                  readOnly={readOnly}
                  onFieldChange={model.setField}
                  onFieldBlur={model.checkField}
                  renderers={model.fieldOverrides.render}
                  collapse={collapse}
                  variant={
                    sch.type === 'multiple'
                      ? { variants: sch.variants, value: state.variant, onChange: model.setVariant }
                      : undefined
                  }
                />
              </EnclosingSchemaContext>
            </Provider>
            {After && (
              <div id={sectionId(PANEL_AFTER)} tabIndex={-1} className="scroll-mt-20 outline-none empty:hidden">
                <After {...panelProps} />
              </div>
            )}
          </FormProvider>
        </div>
      </div>

      {(showEditActions || canDelete) && (
        <FloatingActionBar label={t('form.actions', 'Form actions')}>
          {canDelete && (
            <>
              <Button
                type="button"
                variant="ink-danger"
                size="sm"
                disabled={saving}
                onClick={() => setDeleteConfirmOpen(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span className="max-sm:sr-only">{t('common.delete', 'Delete')}</span>
              </Button>
              {showEditActions && <FloatingActionDivider />}
            </>
          )}
          {showEditActions && !readOnly && (
            <span
              className={cn(
                'flex items-center gap-2 px-2 text-[13px] text-ink-muted max-sm:hidden',
                !hasChanges && 'invisible',
              )}
            >
              <FloatingActionDot />
              {t('form.unsavedChangesLabel', 'Unsaved changes')}
            </span>
          )}
          {showEditActions && (
            <Button type="button" variant="ink" size="sm" onClick={model.cancel} disabled={saving}>
              {t('common.cancel', 'Cancel')}
            </Button>
          )}
          {showEditActions && !readOnly && (
            <Button
              type="button"
              size="sm"
              className="shadow-none"
              onClick={save}
              disabled={saving || (!isCreate && !hasChanges)}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4" aria-hidden="true" />
              )}
              {isCreate ? t('common.create', 'Create') : t('common.save', 'Save')}
            </Button>
          )}
        </FloatingActionBar>
      )}

      <UnsavedChangesDialog blocker={model.guard.blocker} />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        variant="destructive"
        title={t('form.deleteTitle', 'Delete {{name}}?', { name: capitalize(deleteLabel) })}
        description={withDestroyContentsNotice(
          t('form.deleteDescription', 'This action cannot be undone. This will permanently delete this {{name}}.', {
            name: deleteLabel,
          }),
          resolved.object.objectName,
        )}
        confirmLabel={t('common.delete', 'Delete')}
        onConfirm={model.remove}
      />

      <CreatedValuesDialog
        values={state.created?.values ?? null}
        links={state.created?.links ?? null}
        labels={formFieldLabels(model.parentForm, model.variantForm)}
        onContinue={model.continueAfterCreate}
      />
    </div>
  );
}

export default DynamicForm;
