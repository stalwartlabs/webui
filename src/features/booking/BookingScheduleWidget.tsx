/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, CalendarOff, ChevronLeft, ChevronRight, Plane, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldRow } from '@/components/forms/FieldRow';
import { EmbeddedObjectEditor } from '@/components/forms/widgets/EmbeddedObjectWidget';
import { LocalTimeInput } from '@/components/forms/widgets/LocalTimeInput';
import {
  DateTimeZoneContext,
  EnclosingSchemaContext,
  EnclosingValueContext,
  PanelContext,
  useFormContext,
  useFormValues,
} from '@/components/forms/formContext';
import { useNow } from '@/hooks/useNow';
import { useRovingGrid } from '@/hooks/useRovingGrid';
import { embeddedEntries, isEditableEntry, isRecord, resolveEmbedded } from '@/lib/embeddedSchema';
import { formatList, formatLocalDate, formatLocalTimeRange, formatWeekday } from '@/lib/format';
import type { LocalDate } from '@/lib/localDateTime';
import { localeWeekdayOrder } from '@/lib/scheduleFormat';
import { cn } from '@/lib/utils';
import { WEEKDAYS } from '@/lib/weeklySchedule';
import { dayNumber, isoUtc, sameDay, wallClock, weekdayIndexOf, zonedToUtc } from '@/lib/zonedTime';
import { useOwnerTimeZone, zoneLabel } from '@/hooks/useOwnerTimeZone';
import { resolveAccountId } from '@/services/jmap/client';
import { useAuthStore } from '@/stores/authStore';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeObject } from '@/types/schema';
import {
  dateKey,
  listEntries,
  monthGrid,
  nextListKey,
  parseOverrides,
  parseTimeOff,
  shiftMonth,
  timeOffDays,
  weeklyOpenDays,
  type DateOverride,
  type TimeOff,
} from './model';

const HEADER_FIELDS: ReadonlySet<string> = new Set(['timeZone', 'weeklyHours']);
const TIME_OFF_OBJECT = 'x:BookingTimeOff';
const PROFILE = 'x:BookingProfile';
const EFFECTIVE_TIME_ZONE = 'effectiveTimeZone';
const DEFAULT_OPEN = { start: '09:00', end: '17:00' };

function intervalsText(override: DateOverride, closed: string): string {
  if (override.intervals.length === 0) return closed;
  return formatList(
    override.intervals.map((interval) => formatLocalTimeRange(interval.start, interval.end)),
    'unit',
  );
}

export function BookingScheduleWidget({ type, value, onChange, readOnly }: WidgetProps<FieldTypeObject>) {
  const { schema } = useFormContext();
  const schedule = isRecord(value) ? value : {};
  const resolved = resolveEmbedded(schema, type.objectName, schedule);
  const entries = resolved ? embeddedEntries(resolved, isEditableEntry) : [];
  const header = entries.filter(({ formField }) => HEADER_FIELDS.has(formField.name));
  const set = (name: string, next: unknown) => onChange({ ...schedule, [name]: next });

  return (
    <PanelContext value={true}>
      <div className="space-y-1" data-slot="booking-schedule">
        <EnclosingSchemaContext value={resolved?.schemaName ?? type.objectName}>
          <EnclosingValueContext value={schedule}>
            <div className="divide-y divide-border">
              {header.map(({ formField, field }) => (
                <FieldRow
                  key={formField.name}
                  field={field}
                  formField={formField}
                  value={schedule[formField.name]}
                  onChange={(next) => set(formField.name, next)}
                  readOnly={readOnly}
                />
              ))}
            </div>
          </EnclosingValueContext>
        </EnclosingSchemaContext>
        <ExceptionsCalendar schedule={schedule} onChange={set} readOnly={readOnly} />
      </div>
    </PanelContext>
  );
}

interface ExceptionsCalendarProps {
  schedule: Record<string, unknown>;
  onChange: (name: string, value: unknown) => void;
  readOnly: boolean;
}

function ExceptionsCalendar({ schedule, onChange, readOnly }: ExceptionsCalendarProps) {
  const { t } = useTranslation();
  const now = useNow();
  const formValues = useFormValues();
  const formOwner = formValues?.accountId;
  const effective =
    formValues && Object.hasOwn(formValues, EFFECTIVE_TIME_ZONE) ? formValues[EFFECTIVE_TIME_ZONE] : undefined;
  const { accountId: formAccount } = useFormContext();
  const targetAccount = useAuthStore((state) => formAccount ?? resolveAccountId(PROFILE, state));
  const resolvedZone = useOwnerTimeZone(
    schedule.timeZone,
    typeof formOwner === 'string' && formOwner ? formOwner : targetAccount,
    effective === undefined ? undefined : (effective ?? null),
  );
  const timeZone = resolvedZone.zone;
  const today = wallClock(now, timeZone).date;
  const [month, setMonth] = useState<LocalDate>({ ...today, day: 1 });
  const [selected, setSelected] = useState<LocalDate | null>(null);
  const firstWeekday = WEEKDAYS.indexOf(localeWeekdayOrder()[0]);
  const days = monthGrid(month, firstWeekday);
  const overrides = parseOverrides(schedule.dateOverrides);
  const timeOff = parseTimeOff(schedule.timeOff);
  const openDays = weeklyOpenDays(schedule.weeklyHours);
  const overrideByDay = new Map(overrides.map((override) => [dayNumber(override.date), override]));
  const offRanges = timeOff.map((entry) => ({ entry, days: timeOffDays(entry, timeZone) }));
  const offOn = (day: number) => offRanges.filter(({ days: [first, last] }) => day >= first && day <= last);
  const closedLabel = t('booking.closed', 'Closed');
  const focusDay = selected ?? today;
  const { ref: gridRef, ...roving } = useRovingGrid<HTMLDivElement>(
    days.length,
    7,
    days.findIndex((day) => sameDay(day, focusDay)),
    (delta) => setMonth(shiftMonth(month, delta)),
  );

  return (
    <div className="space-y-3 py-4" data-slot="schedule-calendar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-[13.5px] font-semibold">{t('booking.exceptions', 'Date overrides and time off')}</h4>
          <p className="text-xs text-muted-foreground">
            {t('booking.exceptionsHint', 'Pick a day to change its hours or to block time. Times in {{zone}}.', {
              zone: zoneLabel(resolvedZone, t),
            })}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => setMonth(shiftMonth(month, -1))}
            aria-label={t('booking.previousMonth', 'Previous month')}
          >
            <ChevronLeft className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
          <span className="min-w-32 text-center text-sm font-semibold" aria-live="polite" data-slot="month-label">
            {formatLocalDate(dateKey(month), { month: 'long', year: 'numeric' })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => setMonth(shiftMonth(month, 1))}
            aria-label={t('booking.nextMonth', 'Next month')}
          >
            <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div
          className="self-start overflow-hidden rounded-xl border border-border bg-card"
          role="group"
          aria-label={t('booking.exceptions', 'Date overrides and time off')}
        >
          <div
            aria-hidden="true"
            className="grid grid-cols-7 border-b border-border bg-muted text-center text-[11px] font-semibold uppercase tracking-wider text-dim"
          >
            {localeWeekdayOrder().map((weekday) => (
              <span key={weekday} className="py-1.5">
                {formatWeekday(weekday, 'short')}
              </span>
            ))}
          </div>
          <div ref={gridRef} className="grid grid-cols-7">
            {days.map((day, index) => {
              const number = dayNumber(day);
              const override = overrideByDay.get(number);
              const off = offOn(number);
              const inMonth = day.month === month.month;
              const open = openDays.has(weekdayIndexOf(day));
              return (
                <button
                  key={number}
                  type="button"
                  data-date={dateKey(day)}
                  tabIndex={roving.tabIndex(index)}
                  onFocus={() => roving.onFocus(index)}
                  onKeyDown={(e) => roving.onKeyDown(e, index)}
                  aria-pressed={selected !== null && sameDay(selected, day)}
                  onClick={() => setSelected(day)}
                  className={cn(
                    'flex min-h-16 flex-col items-stretch gap-0.5 border-b border-r border-border/60 p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    !inMonth && 'text-dim',
                    open && !override && 'bg-success-soft/40',
                    selected && sameDay(selected, day) && 'bg-highlight text-highlight-foreground',
                  )}
                >
                  <span
                    className={cn('text-xs font-semibold', sameDay(day, today) && 'text-brand-text')}
                    aria-hidden="true"
                  >
                    {day.day}
                  </span>
                  <span className="sr-only">{formatLocalDate(dateKey(day), { dateStyle: 'full' })}</span>
                  {override && (
                    <span
                      data-kind="override"
                      title={intervalsText(override, closedLabel)}
                      className={cn(
                        'truncate rounded px-1 text-[10.5px] font-medium',
                        override.intervals.length === 0
                          ? 'bg-muted-strong text-muted-foreground'
                          : 'bg-info-soft text-info',
                      )}
                    >
                      {override.intervals.length === 0 ? (
                        closedLabel
                      ) : (
                        <>
                          <span aria-hidden="true">{t('booking.customHours', 'Custom')}</span>
                          <span className="sr-only">{intervalsText(override, closedLabel)}</span>
                        </>
                      )}
                    </span>
                  )}
                  {off.length > 0 && (
                    <span
                      data-kind="timeOff"
                      className="truncate rounded bg-destructive-soft px-1 text-[10.5px] font-medium text-destructive"
                    >
                      {off[0].entry.note ?? t('booking.timeOff', 'Time off')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <DayPanel
          day={selected}
          schedule={schedule}
          override={selected ? (overrideByDay.get(dayNumber(selected)) ?? null) : null}
          timeOff={selected ? offOn(dayNumber(selected)).map(({ entry }) => entry) : []}
          timeZone={timeZone}
          zoneText={zoneLabel(resolvedZone, t)}
          onChange={onChange}
          readOnly={readOnly}
        />
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-success-soft" />
          {t('booking.legendWeekly', 'Weekly hours')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-info-soft" />
          {t('booking.legendOverride', 'Different hours')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-destructive-soft" />
          {t('booking.legendTimeOff', 'Time off')}
        </span>
      </div>
    </div>
  );
}

interface DayPanelProps {
  day: LocalDate | null;
  schedule: Record<string, unknown>;
  override: DateOverride | null;
  timeOff: TimeOff[];
  timeZone: string;
  zoneText: string;
  onChange: (name: string, value: unknown) => void;
  readOnly: boolean;
}

function DayPanel({ day, schedule, override, timeOff, timeZone, zoneText, onChange, readOnly }: DayPanelProps) {
  const { t } = useTranslation();
  const headingId = useId();
  if (!day) {
    return (
      <div className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
        {t('booking.pickDay', 'Pick a day in the calendar.')}
      </div>
    );
  }
  const overrides = isRecord(schedule.dateOverrides) ? schedule.dateOverrides : {};
  const offList = isRecord(schedule.timeOff) ? schedule.timeOff : {};

  const addOverride = (closed: boolean) =>
    onChange('dateOverrides', {
      ...overrides,
      [nextListKey(overrides)]: { date: dateKey(day), intervals: closed ? {} : { '0': DEFAULT_OPEN } },
    });
  const removeEntry = (name: string, list: Record<string, unknown>, key: string) => {
    const next = { ...list };
    delete next[key];
    onChange(name, next);
  };
  const addTimeOff = () => {
    const start = zonedToUtc(day, 0, timeZone);
    const end = zonedToUtc(day, 24 * 60, timeZone);
    onChange('timeOff', {
      ...offList,
      [nextListKey(offList)]: { start: isoUtc(start), end: isoUtc(end), note: null },
    });
  };

  return (
    <DateTimeZoneContext value={{ zone: timeZone, label: zoneText }}>
      <section className="space-y-3 rounded-xl bg-muted p-3" data-slot="day-panel" aria-labelledby={headingId}>
        <h5 id={headingId} className="text-sm font-semibold" aria-live="polite">
          {formatLocalDate(dateKey(day), { dateStyle: 'full' })}
        </h5>
        {override ? (
          <div className="space-y-2 rounded-lg bg-card p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">{t('booking.dateOverride', 'Hours on this day')}</span>
              {!readOnly && (
                <Button
                  type="button"
                  variant="ghost-danger"
                  size="icon-sm"
                  onClick={() => removeEntry('dateOverrides', overrides, override.key)}
                  aria-label={t('booking.removeOverride', 'Use the weekly hours on this day')}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </div>
            <OverrideHours
              value={overrides[override.key]}
              onChange={(next) => onChange('dateOverrides', { ...overrides, [override.key]: next })}
              readOnly={readOnly}
            />
          </div>
        ) : (
          !readOnly && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => addOverride(false)}>
                <CalendarClock aria-hidden="true" />
                {t('booking.addOverride', 'Different hours')}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => addOverride(true)}>
                <CalendarOff aria-hidden="true" />
                {t('booking.closeDay', 'Closed all day')}
              </Button>
            </div>
          )
        )}
        {timeOff.map((entry) => (
          <div key={entry.key} className="space-y-2 rounded-lg bg-card p-2" data-slot="time-off">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">{t('booking.timeOff', 'Time off')}</span>
              {!readOnly && (
                <Button
                  type="button"
                  variant="ghost-danger"
                  size="icon-sm"
                  onClick={() => removeEntry('timeOff', offList, entry.key)}
                  aria-label={t('booking.removeTimeOff', 'Remove this time off')}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </div>
            <EmbeddedObjectEditor
              bare
              objectName={TIME_OFF_OBJECT}
              value={offList[entry.key]}
              onChange={(next) => onChange('timeOff', { ...offList, [entry.key]: next })}
              readOnly={readOnly}
            />
          </div>
        ))}
        {!readOnly && (
          <Button type="button" size="sm" variant="outline" onClick={addTimeOff}>
            <Plane aria-hidden="true" />
            {t('booking.addTimeOff', 'Add time off')}
          </Button>
        )}
      </section>
    </DateTimeZoneContext>
  );
}

interface OverrideHoursProps {
  value: unknown;
  onChange: (value: Record<string, unknown>) => void;
  readOnly: boolean;
}

function OverrideHours({ value, onChange, readOnly }: OverrideHoursProps) {
  const { t } = useTranslation();
  const baseId = useId();
  const record = isRecord(value) ? value : {};
  const intervals = isRecord(record.intervals) ? record.intervals : {};
  const rows = listEntries(intervals);
  const setIntervals = (next: Record<string, unknown>) => onChange({ ...record, intervals: next });
  const setEdge = (key: string, edge: 'start' | 'end', time: string | null) =>
    setIntervals({ ...intervals, [key]: { ...(isRecord(intervals[key]) ? intervals[key] : {}), [edge]: time } });
  const remove = (key: string) => {
    const next = { ...intervals };
    delete next[key];
    setIntervals(next);
  };

  return (
    <div className="space-y-2" data-slot="override-hours">
      {rows.length === 0 && (
        <p className="text-sm font-medium" data-slot="closed-all-day">
          {t('booking.closedAllDay', 'Closed all day: nobody can book on this day.')}
        </p>
      )}
      {rows.map(([key, interval], index) => (
        <div key={key} className="flex flex-wrap items-center gap-2" role="group" aria-labelledby={`${baseId}-${key}`}>
          <span id={`${baseId}-${key}`} className="sr-only">
            {t('booking.hoursRow', 'Hours {{n}}', { n: index + 1 })}
          </span>
          <LocalTimeInput
            aria-label={t('booking.hoursFrom', 'From')}
            value={typeof interval.start === 'string' ? interval.start : null}
            onChange={(time) => setEdge(key, 'start', time)}
            disabled={readOnly}
          />
          <span aria-hidden="true">-</span>
          <LocalTimeInput
            aria-label={t('booking.hoursTo', 'To')}
            value={typeof interval.end === 'string' ? interval.end : null}
            onChange={(time) => setEdge(key, 'end', time)}
            allowEndOfDay
            disabled={readOnly}
          />
          {!readOnly && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => remove(key)}
              aria-label={t('booking.removeHours', 'Remove these hours')}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setIntervals({ ...intervals, [nextListKey(intervals)]: DEFAULT_OPEN })}
        >
          <Plus aria-hidden="true" />
          {t('booking.addHours', 'Add hours')}
        </Button>
      )}
    </div>
  );
}
