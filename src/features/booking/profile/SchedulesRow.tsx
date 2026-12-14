/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ChevronRight, Plus, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldError, FieldLabel } from '@/components/forms/FieldRow';
import { FieldScopeProvider } from '@/components/forms/FormProvider';
import { FieldControl } from '@/components/forms/widgets/FieldControl';
import { fieldIds, useFormContext } from '@/components/forms/formContext';
import { validMapKey } from '@/components/forms/formLogic';
import type { FieldRenderProps } from '@/components/forms/useDynamicForm';
import { isRecord } from '@/lib/embeddedSchema';
import { formatList } from '@/lib/format';
import { localeWeekdayOrder, formatSlot } from '@/lib/scheduleFormat';
import { buildNewObjectValue } from '@/lib/schemaResolver';
import { cn } from '@/lib/utils';
import { useJmapList } from '@/data/objects';
import { useResolvedAccountId } from '@/hooks/useAccountId';
import { useAuthStore } from '@/stores/authStore';
import { pagesUsingSchedule } from '../model';
import { parseSlot, slotEntries } from '@/lib/weeklySchedule';
import type { Field, FieldType } from '@/types/schema';

const DEFAULT_SCHEDULE = 'defaultSchedule';

type ScheduleChange = 'remove' | 'default';
const SAME_DAY = 'sameDay';
const BOOKING_PAGE = 'x:BookingPage';
const PAGE_PROPERTIES = ['id', 'name', 'accountId', 'kind', 'availability', 'hosts'];
const PAGE_STALE_TIME = 60_000;

function scheduleSummary(t: TFunction, schedule: unknown): string {
  const value = isRecord(schedule) ? schedule : {};
  const order = localeWeekdayOrder();
  const slots = slotEntries(value.weeklyHours).map(([, slot]) => formatSlot(t, parseSlot(slot), order, SAME_DAY));
  const hours = slots.length > 0 ? formatList(slots, 'unit') : t('booking.scheduleNoHours', 'No weekly hours');
  return typeof value.timeZone === 'string' && value.timeZone !== '' ? `${hours} (${value.timeZone})` : hours;
}

export function SchedulesRow({ field, formField, data, errors, readOnly, onFieldChange }: FieldRenderProps) {
  const { t } = useTranslation();
  const ctx = useFormContext();
  const ids = fieldIds(ctx.idPrefix, [formField.name]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [newName, setNewName] = useState('');
  const [confirming, setConfirming] = useState<{ name: string; change: ScheduleChange } | null>(null);
  const requestAccount = useResolvedAccountId(BOOKING_PAGE);
  const owner = ctx.accountId ?? requestAccount;
  const limit = useAuthStore((s) => s.maxObjectsInGet);
  const pages = useJmapList(
    BOOKING_PAGE,
    { limit, properties: PAGE_PROPERTIES },
    { enabled: !readOnly && owner !== null && owner === requestAccount, staleTime: PAGE_STALE_TIME },
  );
  const affected = (name: string, change: ScheduleChange) => {
    if (owner === null) return [];
    const list = pages.data?.list ?? [];
    return change === 'remove'
      ? pagesUsingSchedule(list, owner, name, name === defaultName)
      : defaultName === null
        ? []
        : pagesUsingSchedule(list, owner, null, true);
  };
  const confirmOrApply = (name: string, change: ScheduleChange, apply: () => void) => {
    if (confirming?.name !== name || confirming.change !== change) {
      if (affected(name, change).length > 0) {
        setConfirming({ name, change });
        return;
      }
    }
    setConfirming(null);
    apply();
  };
  const raw = data[formField.name];
  const schedules: Record<string, unknown> = isRecord(raw) ? raw : {};
  const names = Object.keys(schedules).sort();
  const storedDefault = data[DEFAULT_SCHEDULE];
  const defaultName = typeof storedDefault === 'string' && storedDefault !== '' ? storedDefault : null;
  const type = field.type;
  const maxItems = type.type === 'map' ? type.maxItems : undefined;
  const valueType = type.type === 'map' ? (type.valueClass as FieldType) : null;
  const valueField: Field | null = valueType ? { description: '', type: valueType, update: 'mutable' } : null;
  const trimmed = newName.trim();
  const nameIssue = trimmed !== '' && !validMapKey(field, trimmed);
  const nameIssueId = `${ids.inputId}-new-issue`;
  const canAdd = maxItems == null || names.length < maxItems;
  const error = errors[formField.name] ?? errors[DEFAULT_SCHEDULE];
  const latest = useRef(schedules);
  useLayoutEffect(() => {
    latest.current = schedules;
  });

  const commit = (next: Record<string, unknown>) => {
    latest.current = next;
    onFieldChange(formField.name, next);
  };

  const edit = (name: string, value: unknown) => {
    if (Object.hasOwn(latest.current, name)) commit({ ...latest.current, [name]: value });
  };

  const setOpen = (name: string, open: boolean) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (open) next.add(name);
      else next.delete(name);
      return next;
    });

  const add = () => {
    const current = latest.current;
    if (!validMapKey(field, trimmed) || Object.hasOwn(current, trimmed) || !canAdd || valueType?.type !== 'object') {
      return;
    }
    commit({ ...current, [trimmed]: buildNewObjectValue(ctx.schema, valueType.objectName) });
    if (defaultName === null && Object.keys(current).length === 0) onFieldChange(DEFAULT_SCHEDULE, trimmed);
    setOpen(trimmed, true);
    setNewName('');
  };

  const remove = (name: string) => {
    setConfirming(null);
    const next = { ...latest.current };
    delete next[name];
    commit(next);
    if (defaultName === name) onFieldChange(DEFAULT_SCHEDULE, null);
    setOpen(name, false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    add();
  };

  return (
    <div data-slot="profile-schedules" className="space-y-3 py-4">
      <div className="space-y-1">
        <FieldLabel id={ids.labelId} label={formField.label} marker={null} locked={false} />
        <p id={ids.descriptionId} className="text-[12.5px] leading-relaxed text-muted-foreground">
          {defaultName === null
            ? t(
                'booking.schedulesHelpNoDefault',
                'Booking pages pick one of these weekly schedules. Pages that pick none use your working hours until you mark a default.',
              )
            : t(
                'booking.schedulesHelp',
                'Booking pages pick one of these weekly schedules; pages that pick none use the default.',
              )}
        </p>
      </div>
      <ul className="space-y-1.5" aria-labelledby={ids.labelId}>
        {names.map((name) => {
          const open = expanded.has(name);
          const isDefault = name === defaultName;
          const bodyId = `${ids.inputId}-${name}`;
          const summaryId = `${bodyId}-summary`;
          return (
            <li key={name} data-schedule={name} className={cn('rounded-xl', open ? 'bg-muted' : 'bg-muted/60')}>
              <div className="flex items-start gap-2 py-1 pl-1 pr-2">
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <button
                      type="button"
                      onClick={() => setOpen(name, !open)}
                      aria-expanded={open}
                      aria-controls={bodyId}
                      aria-describedby={summaryId}
                      className="flex min-w-0 max-w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronRight
                        className={cn(
                          'h-4 w-4 shrink-0 text-dim transition-transform duration-200',
                          open && 'rotate-90',
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{name}</span>
                    </button>
                    {isDefault && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-highlight px-2 py-0.5 text-xs font-medium"
                        data-slot="default-schedule"
                      >
                        <Star className="h-3 w-3" aria-hidden="true" />
                        {t('booking.scheduleIsDefault', 'Default')}
                      </span>
                    )}
                  </div>
                  <p id={summaryId} className="pb-1.5 pl-8 pr-2 text-xs text-muted-foreground">
                    {scheduleSummary(t, schedules[name])}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 pt-0.5">
                  {!readOnly && !isDefault && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => confirmOrApply(name, 'default', () => onFieldChange(DEFAULT_SCHEDULE, name))}
                    >
                      <Star className="h-4 w-4 sm:hidden" aria-hidden="true" />
                      <span className="max-sm:sr-only">{t('booking.makeDefaultSchedule', 'Make default')}</span>
                      <span className="sr-only">{name}</span>
                    </Button>
                  )}
                  {!readOnly && (
                    <Button
                      type="button"
                      variant="ghost-danger"
                      size="icon-sm"
                      onClick={() => confirmOrApply(name, 'remove', () => remove(name))}
                      aria-label={t('booking.removeSchedule', 'Remove schedule {{name}}', { name })}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
              {confirming?.name === name && (
                <div
                  role="alert"
                  data-slot="schedule-in-use"
                  className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2 text-xs"
                >
                  <p className="min-w-0 flex-1 basis-60 text-muted-foreground">
                    {confirming.change === 'remove'
                      ? t(
                          'booking.scheduleInUse',
                          'Used by {{pages}}. Without this schedule they fall back to the default schedule or your working hours, or offer no times.',
                          { pages: formatList(affected(name, 'remove'), 'conjunction') },
                        )
                      : t('booking.defaultInUse', '{{pages}} follow the default schedule and switch to {{name}}.', {
                          pages: formatList(affected(name, 'default'), 'conjunction'),
                          name,
                        })}
                  </p>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                    {t('common.cancel', 'Cancel')}
                  </Button>
                  {confirming.change === 'remove' ? (
                    <Button type="button" variant="destructive" size="sm" onClick={() => remove(name)}>
                      {t('booking.removeScheduleAnyway', 'Remove anyway')}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => confirmOrApply(name, 'default', () => onFieldChange(DEFAULT_SCHEDULE, name))}
                    >
                      {t('booking.makeDefaultAnyway', 'Make default anyway')}
                    </Button>
                  )}
                </div>
              )}
              {open && valueType && valueField && (
                <div id={bodyId} className="border-t border-border px-2 sm:px-4">
                  <FieldScopeProvider name={name} readOnly={readOnly}>
                    <FieldControl
                      type={valueType}
                      field={valueField}
                      formField={{ name, label: name }}
                      value={schedules[name]}
                      onChange={(next) => edit(name, next)}
                      readOnly={readOnly}
                      control={{ 'aria-label': name }}
                    />
                  </FieldScopeProvider>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {names.length === 0 && (
        <p className="rounded-xl bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          {t('booking.noSchedules', 'No schedules yet. Booking pages use your working hours.')}
        </p>
      )}
      {!readOnly && canAdd && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('booking.scheduleNamePlaceholder', 'Schedule name, e.g. work')}
            aria-label={t('booking.newScheduleName', 'New schedule name')}
            aria-invalid={nameIssue || undefined}
            aria-describedby={nameIssue ? nameIssueId : undefined}
            className="min-w-0 flex-1 basis-48 sm:max-w-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={add}
            disabled={!validMapKey(field, trimmed) || Object.hasOwn(schedules, trimmed)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('booking.addSchedule', 'Add schedule')}
          </Button>
        </div>
      )}
      {!readOnly && !canAdd && maxItems != null && (
        <p className="text-xs text-muted-foreground" role="note" data-slot="schedule-limit">
          {t('booking.scheduleLimit', 'This profile has the maximum of {{max}} schedules; remove one to add another.', {
            max: maxItems,
          })}
        </p>
      )}
      {nameIssue && (
        <p id={nameIssueId} className="text-xs text-destructive">
          {field.keyMaxLength !== undefined
            ? t('booking.scheduleNameInvalid', 'Use up to {{max}} characters, without control characters.', {
                max: field.keyMaxLength,
              })
            : t('form.invalidPattern', 'This value is not in the accepted format.')}
        </p>
      )}
      <FieldError id={ids.errorId} error={error} />
    </div>
  );
}
