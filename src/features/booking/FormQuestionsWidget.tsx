/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, CalendarDays, ChevronDown, ChevronRight, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldRow } from '@/components/forms/FieldRow';
import { FieldScopeProvider } from '@/components/forms/FormProvider';
import {
  EnclosingSchemaContext,
  EnclosingValueContext,
  PanelContext,
  useFormContext,
} from '@/components/forms/formContext';
import { embeddedEntries, isEditableEntry, isRecord, resolveEmbedded } from '@/lib/embeddedSchema';
import { formatNumber } from '@/lib/format';
import { buildNewObjectValue, getEnumVariant } from '@/lib/schemaResolver';
import { cn } from '@/lib/utils';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeObjectList } from '@/types/schema';
import {
  choiceList,
  CHOICE_KINDS,
  listEntries,
  nextListKey,
  nextQuestionKey,
  questionFieldVisible,
  questionIssues,
  reorderList,
  type QuestionIssue,
} from './model';

const NO_ISSUES: ReadonlyMap<string, QuestionIssue[]> = new Map();

const KIND_ENUM = 'FormQuestionKind';

function kindOf(question: Record<string, unknown>): string {
  return typeof question.kind === 'string' ? question.kind : 'shortText';
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function FormQuestionsWidget({ type, value, onChange, readOnly, error }: WidgetProps<FieldTypeObjectList>) {
  const { t } = useTranslation();
  const { schema } = useFormContext();
  const [open, setOpen] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [seenError, setSeenError] = useState(error);
  const issues = error ? questionIssues(value) : NO_ISSUES;
  if (error !== seenError) {
    setSeenError(error);
    const first = issues.keys().next();
    if (!first.done) setOpen(first.value);
  }
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const entries = listEntries(value);
  const order = entries.map(([key]) => key);
  const items = isRecord(value) ? value : {};
  const canAdd = type.maxItems == null || entries.length < type.maxItems;
  const canRemove = type.minItems == null || entries.length > type.minItems;
  const labelOf = (question: Record<string, unknown>) =>
    text(question.label) || text(question.key) || t('booking.untitledQuestion', 'Untitled question');

  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= order.length || to >= order.length) return;
    const next = arrayMove(order, from, to);
    onChange(reorderList(value, next));
    if (open !== null) setOpen(String(next.indexOf(open)));
  };

  const add = () => {
    const key = nextListKey(value);
    const question = {
      ...buildNewObjectValue(schema, type.objectName),
      key: nextQuestionKey(entries.map(([, item]) => item)),
    };
    onChange({ ...items, [key]: question });
    setOpen(key);
  };

  const remove = (key: string) => {
    const next = order.filter((item) => item !== key);
    onChange(reorderList(value, next));
    if (open === key) setOpen(null);
    else if (open !== null) setOpen(String(next.indexOf(open)));
  };

  const nameOf = (id: string | number) => {
    const question = entries.find(([key]) => key === String(id))?.[1];
    return question ? labelOf(question) : String(id);
  };
  const positionOf = (id: string | number) => formatNumber(order.indexOf(String(id)) + 1);
  const total = formatNumber(order.length);
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      t('booking.dndPicked', 'Picked up {{name}}, position {{position}} of {{total}}.', {
        name: nameOf(active.id),
        position: positionOf(active.id),
        total,
      }),
    onDragOver: ({ active, over }) =>
      over
        ? t('booking.dndOver', '{{name}} moved to position {{position}} of {{total}}.', {
            name: nameOf(active.id),
            position: positionOf(over.id),
            total,
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? t('booking.dndDropped', '{{name}} dropped at position {{position}} of {{total}}.', {
            name: nameOf(active.id),
            position: positionOf(over.id),
            total,
          })
        : undefined,
    onDragCancel: ({ active }) =>
      t('booking.dndCancelled', 'Reordering cancelled, {{name}} returned to its position.', {
        name: nameOf(active.id),
      }),
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) move(order.indexOf(String(active.id)), order.indexOf(String(over.id)));
  };

  return (
    <div className="space-y-3" data-slot="form-questions">
      <div
        role="group"
        aria-label={t('booking.questionsView', 'Show')}
        className="inline-flex gap-0.5 rounded-full bg-muted p-1 min-[1400px]:hidden"
      >
        {[
          { preview: false, label: t('booking.questionList', 'Questions') },
          { preview: true, label: t('booking.questionsPreview', 'Preview') },
        ].map((option) => (
          <button
            key={String(option.preview)}
            type="button"
            aria-pressed={showPreview === option.preview}
            onClick={() => setShowPreview(option.preview)}
            className={cn(
              'inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
              showPreview === option.preview && 'bg-card text-foreground shadow-tile',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 min-[1400px]:grid-cols-[minmax(0,1fr)_20rem]">
        <div className={cn('min-w-0 space-y-2', showPreview && 'hidden min-[1400px]:block')}>
          {entries.length === 0 && (
            <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
              {t('booking.noQuestions', 'Visitors are only asked for their name and email address.')}
            </p>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
            accessibility={{
              announcements,
              screenReaderInstructions: {
                draggable: t(
                  'booking.dndInstructions',
                  'To reorder a question, press Space or Enter to pick it up, use the arrow keys to move it, then press Space or Enter again to drop it, or Escape to cancel.',
                ),
              },
            }}
          >
            <SortableContext items={order} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2" aria-label={t('booking.questionList', 'Questions')}>
                {entries.map(([key, question], index) => (
                  <QuestionRow
                    key={key}
                    itemKey={key}
                    question={question}
                    label={labelOf(question)}
                    kindLabel={getEnumVariant(schema, KIND_ENUM, kindOf(question))?.label ?? kindOf(question)}
                    objectName={type.objectName}
                    index={index}
                    count={entries.length}
                    open={open === key}
                    issues={issues.get(key) ?? []}
                    readOnly={readOnly}
                    canRemove={canRemove}
                    onToggle={() => setOpen(open === key ? null : key)}
                    onMove={move}
                    onRemove={() => remove(key)}
                    onChange={(next) => onChange({ ...items, [key]: next })}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
          {!readOnly && canAdd && (
            <Button type="button" variant="secondary" size="sm" onClick={add}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('booking.addQuestion', 'Add question')}
            </Button>
          )}
        </div>
        <QuestionsPreview
          questions={entries.map(([, question]) => question)}
          labelOf={labelOf}
          className={cn(!showPreview && 'hidden min-[1400px]:block')}
        />
      </div>
    </div>
  );
}

interface QuestionRowProps {
  itemKey: string;
  question: Record<string, unknown>;
  label: string;
  kindLabel: string;
  objectName: string;
  index: number;
  count: number;
  open: boolean;
  issues: readonly QuestionIssue[];
  readOnly: boolean;
  canRemove: boolean;
  onToggle: () => void;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  onChange: (value: Record<string, unknown>) => void;
}

function QuestionRow({
  itemKey,
  question,
  label,
  kindLabel,
  objectName,
  index,
  count,
  open,
  issues,
  readOnly,
  canRemove,
  onToggle,
  onMove,
  onRemove,
  onChange,
}: QuestionRowProps) {
  const { t } = useTranslation();
  const bodyId = useId();
  const issueText: Record<QuestionIssue, string> = {
    label: t('booking.issueLabel', 'Enter the question text.'),
    key: t('booking.issueKey', 'Enter a key for this question.'),
    duplicateKey: t('booking.issueDuplicateKey', 'Two questions use the same key; each question needs a unique key.'),
    choices: t('booking.issueChoices', 'Add at least one choice.'),
  };
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: itemKey,
    disabled: readOnly || count < 2,
    attributes: { roleDescription: t('booking.dndRole', 'sortable question') },
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-slot="form-question"
      data-question={text(question.key)}
      data-invalid={issues.length > 0 || undefined}
      className={cn(
        'overflow-hidden rounded-xl bg-muted',
        issues.length > 0 && 'ring-2 ring-destructive',
        isDragging && 'relative z-10 shadow-lg',
      )}
    >
      <div className="flex items-center gap-1 p-1.5">
        {!readOnly && count > 1 && (
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={t('booking.reorderQuestion', 'Reorder {{label}}', { label })}
            className="grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-dim hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight
            className={cn('h-4 w-4 shrink-0 text-dim transition-transform duration-200', open && 'rotate-90')}
            aria-hidden="true"
          />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[13.5px] font-semibold">{label}</span>
            <span className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted-foreground">
              <span>{kindLabel}</span>
              {question.required === true && (
                <span className="rounded bg-card px-1.5 text-[11px] font-medium">
                  {t('booking.questionRequired', 'Required')}
                </span>
              )}
              {question.hostsOnly !== false && (
                <span className="rounded bg-card px-1.5 text-[11px] font-medium">
                  {t('booking.questionPrivate', 'Private')}
                </span>
              )}
            </span>
          </span>
        </button>
        {!readOnly && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={index === 0}
              onClick={() => onMove(index, index - 1)}
              aria-label={t('booking.moveQuestionUp', 'Move {{label}} up', { label })}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={index === count - 1}
              onClick={() => onMove(index, index + 1)}
              aria-label={t('booking.moveQuestionDown', 'Move {{label}} down', { label })}
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost-danger"
              size="icon-sm"
              disabled={!canRemove}
              onClick={onRemove}
              aria-label={t('booking.removeQuestion', 'Remove {{label}}', { label })}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </>
        )}
      </div>
      {issues.length > 0 && !open && (
        <ul className="space-y-0.5 px-4 pb-2 text-xs text-destructive" data-slot="field-error">
          {issues.map((issue) => (
            <li key={issue}>{issueText[issue]}</li>
          ))}
        </ul>
      )}
      <div id={bodyId} hidden={!open} className="border-t border-border px-4">
        {open && (
          <FieldScopeProvider name={itemKey} readOnly={readOnly}>
            <QuestionEditor
              objectName={objectName}
              question={question}
              errors={issueErrors(issues, issueText)}
              readOnly={readOnly}
              onChange={onChange}
            />
          </FieldScopeProvider>
        )}
      </div>
    </li>
  );
}

const ISSUE_FIELD: Record<QuestionIssue, string> = {
  label: 'label',
  key: 'key',
  duplicateKey: 'key',
  choices: 'options',
};

function issueErrors(
  issues: readonly QuestionIssue[],
  issueText: Record<QuestionIssue, string>,
): Readonly<Record<string, string>> {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[ISSUE_FIELD[issue]] ??= issueText[issue];
  return errors;
}

interface QuestionEditorProps {
  objectName: string;
  question: Record<string, unknown>;
  errors: Readonly<Record<string, string>>;
  readOnly: boolean;
  onChange: (value: Record<string, unknown>) => void;
}

function QuestionEditor({ objectName, question, errors, readOnly, onChange }: QuestionEditorProps) {
  const { schema } = useFormContext();
  const resolved = resolveEmbedded(schema, objectName, question);
  if (!resolved) return null;
  const kind = kindOf(question);
  const entries = embeddedEntries(resolved, isEditableEntry).filter(({ formField }) =>
    questionFieldVisible(formField.name, kind),
  );
  return (
    <PanelContext value={true}>
      <EnclosingSchemaContext value={resolved.schemaName}>
        <EnclosingValueContext value={question}>
          <div className="divide-y divide-border">
            {entries.map(({ formField, field }) => (
              <FieldRow
                key={formField.name}
                field={field}
                formField={formField}
                value={question[formField.name]}
                error={errors[formField.name]}
                onChange={(next) => onChange({ ...question, [formField.name]: next })}
                readOnly={readOnly}
              />
            ))}
          </div>
        </EnclosingValueContext>
      </EnclosingSchemaContext>
    </PanelContext>
  );
}

interface QuestionsPreviewProps {
  questions: Record<string, unknown>[];
  labelOf: (question: Record<string, unknown>) => string;
  className?: string;
}

function QuestionsPreview({ questions, labelOf, className }: QuestionsPreviewProps) {
  const { t } = useTranslation();
  return (
    <section
      className={cn(
        'sticky top-20 max-h-[calc(100vh-7rem)] self-start overflow-y-auto rounded-xl bg-muted p-3',
        className,
      )}
      aria-label={t('booking.questionsPreview', 'Preview')}
      data-slot="questions-preview"
    >
      <h4 className="pb-2 text-[13.5px] font-semibold">{t('booking.questionsPreview', 'Preview')}</h4>
      <div className="space-y-4 rounded-lg bg-card p-4 shadow-tile">
        <PreviewItem label={t('booking.previewName', 'Your name')} required>
          <PreviewBox />
        </PreviewItem>
        <PreviewItem label={t('booking.previewEmail', 'Email address')} required>
          <PreviewBox />
        </PreviewItem>
        {questions.map((question, index) => (
          <PreviewItem
            key={index}
            label={labelOf(question)}
            required={question.required === true}
            help={text(question.help)}
          >
            <PreviewControl question={question} />
          </PreviewItem>
        ))}
      </div>
    </section>
  );
}

function PreviewItem({
  label,
  required,
  help,
  children,
}: {
  label: string;
  required: boolean;
  help?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5" data-slot="preview-question">
      <p className="text-[13px] font-medium">
        {label}
        {required && (
          <span className="text-destructive" aria-hidden="true">
            {' *'}
          </span>
        )}
      </p>
      {children}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

function PreviewBox({ placeholder, tall, icon }: { placeholder?: string; tall?: boolean; icon?: ReactNode }) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-2 rounded-md border border-input px-2.5 py-1.5 text-[13px] text-dim',
        tall ? 'min-h-16' : 'min-h-8',
      )}
    >
      <span className="truncate">{placeholder}</span>
      {icon}
    </div>
  );
}

function PreviewControl({ question }: { question: Record<string, unknown> }) {
  const { t } = useTranslation();
  const kind = kindOf(question);
  const placeholder = text(question.placeholder);
  const choices = choiceList(question.options);
  if (CHOICE_KINDS.has(kind)) {
    if (choices.length === 0) {
      return <p className="text-xs text-warning">{t('booking.noChoices', 'Add at least one choice.')}</p>;
    }
    if (kind === 'dropdown') {
      return <PreviewBox placeholder={choices[0]} icon={<ChevronDown className="h-4 w-4" aria-hidden="true" />} />;
    }
    return (
      <ul className="space-y-1">
        {choices.map((choice) => (
          <li key={choice} className="flex items-center gap-2 text-[13px]">
            <span
              className={cn(
                'size-3.5 shrink-0 border border-input',
                kind === 'singleChoice' ? 'rounded-full' : 'rounded',
              )}
              aria-hidden="true"
            />
            {choice}
          </li>
        ))}
      </ul>
    );
  }
  if (kind === 'checkbox') {
    return (
      <p className="flex items-center gap-2 text-[13px]">
        <span className="size-3.5 shrink-0 rounded border border-input" aria-hidden="true" />
        {t('booking.previewYes', 'Yes')}
      </p>
    );
  }
  if (kind === 'date') {
    return <PreviewBox icon={<CalendarDays className="h-4 w-4" aria-hidden="true" />} />;
  }
  return <PreviewBox placeholder={placeholder} tall={kind === 'longText' || kind === 'address'} />;
}
