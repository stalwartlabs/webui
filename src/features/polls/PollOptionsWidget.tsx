/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheck, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmbeddedObjectEditor } from '@/components/forms/widgets/EmbeddedObjectWidget';
import { useDateTimeZone, useFormContext } from '@/components/forms/formContext';
import { useNow } from '@/hooks/useNow';
import { isRecord } from '@/lib/embeddedSchema';
import {
  formatDurationUnits,
  formatLocalDate,
  formatLocalDateRange,
  formatLocalTime,
  formatNumber,
} from '@/lib/format';
import { gridKeyTarget, textDirection, type GridCell } from '@/lib/gridKeys';
import {
  formatLocalDateValue,
  localTimeFromMinutes,
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
  type LocalDate,
} from '@/lib/localDateTime';
import { localeWeekdayOrder } from '@/lib/scheduleFormat';
import { buildNewObjectValue } from '@/lib/schemaResolver';
import { cn } from '@/lib/utils';
import { WEEKDAYS } from '@/lib/weeklySchedule';
import {
  addDays,
  browserTimeZone,
  dayNumber,
  isoUtc,
  sameDay,
  startOfWeek,
  wallClock,
  zonedToUtc,
} from '@/lib/zonedTime';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeMap } from '@/types/schema';
import { optionLabel, optionText } from './format';
import { usePollOutcome } from './outcome';
import { carryWhen, clockMinutes, optionCovering, pollOptions, wallTimeExists, type PollOptionView } from './model';

const OPTION_OBJECT = 'x:PollOption';
const STEP_MINUTES = 30;
const ROWS = MINUTES_PER_DAY / STEP_MINUTES;
const ROW_HEIGHT = 20;
const FIRST_VISIBLE_HOUR = 8;
const FIRST_VISIBLE_ROW = FIRST_VISIBLE_HOUR * (MINUTES_PER_HOUR / STEP_MINUTES);
const MS_PER_MINUTE = 60_000;
const DURATIONS = [30, 60, 90, 120].map((minutes) => minutes * MS_PER_MINUTE);
const DEFAULT_DURATION = DURATIONS[1];
const MAX_WEEK_JUMPS = 6;

interface Drag {
  day: number;
  from: number;
  to: number;
}

function nextKey(map: Record<string, unknown>): string {
  let index = Object.keys(map).length;
  while (Object.hasOwn(map, `o${index}`)) index++;
  return `o${index}`;
}

interface Placed {
  option: PollOptionView;
  day: number;
  top: number;
  height: number;
  lane: number;
}

function placeOptions(options: readonly PollOptionView[], days: readonly LocalDate[], timeZone: string): Placed[] {
  const first = dayNumber(days[0]);
  const placed: Placed[] = [];
  const laneEnds: number[][] = days.map(() => []);
  for (const option of options) {
    if (option.time?.kind !== 'slot') continue;
    const start = wallClock(option.time.start, timeZone);
    const day = dayNumber(start.date) - first;
    if (day < 0 || day >= days.length) continue;
    const minutes = Math.max(STEP_MINUTES, Math.round(option.time.duration / MS_PER_MINUTE));
    const end = Math.min(MINUTES_PER_DAY, start.minutes + minutes);
    const ends = laneEnds[day];
    let lane = ends.findIndex((laneEnd) => laneEnd <= start.minutes);
    if (lane < 0) lane = ends.length;
    ends[lane] = end;
    placed.push({
      option,
      day,
      top: (start.minutes / STEP_MINUTES) * ROW_HEIGHT,
      height: ((end - start.minutes) / STEP_MINUTES) * ROW_HEIGHT,
      lane,
    });
  }
  return placed;
}

export function PollOptionsWidget({ value, onChange, readOnly, type }: WidgetProps<FieldTypeMap>) {
  const { t } = useTranslation();
  const { schema } = useFormContext();
  const zoneContext = useDateTimeZone();
  const timeZone = zoneContext?.zone ?? browserTimeZone();
  const zoneText = zoneContext?.label ?? timeZone;
  const map = isRecord(value) ? value : {};
  const options = pollOptions({ options: map });
  const outcome = usePollOutcome();
  const chosen = typeof outcome?.option === 'string' ? outcome.option : null;
  const chosenText = (text: string, key: string) =>
    key === chosen ? t('poll.chosenOption', '{{option}} (chosen)', { option: text }) : text;
  const firstWeekday = WEEKDAYS.indexOf(localeWeekdayOrder()[0]);
  const today = wallClock(useNow(), timeZone).date;
  const firstOption = (
    options.find((option) => option.key === chosen) ?? options.find((option) => option.time !== null)
  )?.time;
  const anchor = firstOption
    ? firstOption.kind === 'slot'
      ? wallClock(firstOption.start, timeZone).date
      : firstOption.date
    : today;
  const [week, setWeek] = useState<{ zone: string; start: LocalDate; navigated: boolean }>(() => ({
    zone: timeZone,
    start: startOfWeek(anchor, firstWeekday),
    navigated: false,
  }));
  if (week.zone !== timeZone) {
    setWeek({ ...week, zone: timeZone, start: week.navigated ? week.start : startOfWeek(anchor, firstWeekday) });
  }
  const weekStart = week.start;
  const setWeekStart = (start: LocalDate) => setWeek({ zone: timeZone, start, navigated: true });
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const [selected, setSelected] = useState<string | null>(chosen);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [active, setActive] = useState<GridCell>({ row: FIRST_VISIBLE_ROW, column: 0 });
  const scrollRef = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const missingRows = days.map(
    (day) =>
      new Set(
        Array.from({ length: ROWS }, (_, row) => row).filter(
          (row) => !wallTimeExists(day, row * STEP_MINUTES, timeZone),
        ),
      ),
  );
  const dayTexts = days.map((day) => formatLocalDate(formatLocalDateValue(day)));
  const placed = placeOptions(options, days, timeZone);
  const canAdd = type.maxItems == null || options.length < type.maxItems;

  const earliestRow = Math.min(FIRST_VISIBLE_ROW, ...placed.map(({ top }) => Math.floor(top / ROW_HEIGHT)));
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = earliestRow * ROW_HEIGHT;
  }, [weekStart, earliestRow]);

  const add = (when: Record<string, unknown>) => {
    if (!canAdd || readOnly) return;
    setNotice(null);
    const key = nextKey(map);
    onChange({ ...map, [key]: { ...buildNewObjectValue(schema, OPTION_OBJECT), when } });
    setSelected(key);
  };

  const addSlot = (day: number, row: number, minutes: number) => {
    if (missingRows[day].has(row)) return;
    const start = zonedToUtc(days[day], row * STEP_MINUTES, timeZone);
    const existing = optionCovering(options, start, timeZone);
    if (existing) {
      setSelected(existing.key);
      setNotice(t('poll.optionExists', 'A proposed time already covers this slot; it is selected instead.'));
      return;
    }
    add({ '@type': 'Slot', start: isoUtc(start), duration: minutes });
  };

  const otherWeeks = new Map<number, { start: LocalDate; count: number }>();
  for (const option of options) {
    if (!option.time) continue;
    const date = option.time.kind === 'slot' ? wallClock(option.time.start, timeZone).date : option.time.date;
    const week = startOfWeek(date, firstWeekday);
    if (dayNumber(week) === dayNumber(weekStart)) continue;
    const entry = otherWeeks.get(dayNumber(week)) ?? { start: week, count: 0 };
    entry.count += 1;
    otherWeeks.set(dayNumber(week), entry);
  }
  const weekJumps = [...otherWeeks.entries()].sort(([a], [b]) => a - b).map(([, entry]) => entry);
  const otherCount = weekJumps.reduce((sum, entry) => sum + entry.count, 0);

  const remove = (key: string) => {
    const next = { ...map };
    delete next[key];
    onChange(next);
    setSelected(null);
  };

  const finishDrag = () => {
    if (!drag) return;
    const from = Math.min(drag.from, drag.to);
    const to = Math.max(drag.from, drag.to);
    setDrag(null);
    addSlot(drag.day, from, from === to ? duration : (to - from + 1) * STEP_MINUTES * MS_PER_MINUTE);
  };

  const startDrag = (e: PointerEvent<HTMLButtonElement>, day: number, row: number) => {
    if (readOnly || !canAdd || e.button !== 0) return;
    e.preventDefault();
    setDrag({ day, from: row, to: row });
  };

  const onSlotKeyDown = (e: KeyboardEvent<HTMLButtonElement>, cell: GridCell) => {
    const next = gridKeyTarget(e.key, cell, ROWS, days.length, textDirection(e.currentTarget));
    if (!next) return;
    e.preventDefault();
    setActive(next);
    scrollRef.current
      ?.querySelector<HTMLButtonElement>(
        `[data-day="${formatLocalDateValue(days[next.column])}"] [data-slot-time="${localTimeFromMinutes(next.row * STEP_MINUTES)}"]`,
      )
      ?.focus();
  };

  const selectedValue = selected !== null && Object.hasOwn(map, selected) ? map[selected] : null;
  const selectedTime = options.find((option) => option.key === selected)?.time ?? null;
  const clockSpan = selectedTime ? clockMinutes(selectedTime, timeZone) : null;
  const clockShift =
    selectedTime?.kind === 'slot' && clockSpan !== null && clockSpan * MS_PER_MINUTE !== selectedTime.duration
      ? clockSpan
      : null;
  const weekLabel = formatLocalDateRange(days[0], days[6], { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="space-y-3" data-slot="poll-options">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => setWeekStart(addDays(weekStart, -7))}
            aria-label={t('poll.previousWeek', 'Previous week')}
          >
            <ChevronLeft className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWeekStart(startOfWeek(today, firstWeekday))}
          >
            {t('poll.thisWeek', 'This week')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => setWeekStart(addDays(weekStart, 7))}
            aria-label={t('poll.nextWeek', 'Next week')}
          >
            <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
          <span className="ml-2 text-sm font-semibold" aria-live="polite" data-slot="week-label">
            {weekLabel}
          </span>
        </div>
        {!readOnly && (
          <div
            role="radiogroup"
            aria-label={t('poll.newOptionLength', 'Length of new times')}
            className="inline-flex gap-0.5 rounded-full bg-muted p-1"
          >
            {DURATIONS.map((ms) => (
              <button
                key={ms}
                type="button"
                role="radio"
                aria-checked={duration === ms}
                onClick={() => setDuration(ms)}
                className={cn(
                  'h-7 rounded-full px-3 text-[12.5px] font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  duration === ms && 'bg-card text-foreground shadow-tile',
                )}
              >
                {formatDurationUnits(ms)}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {readOnly
          ? t('poll.optionsTimeZone', 'Times in {{zone}}.', { zone: zoneText })
          : t('poll.optionsHint', 'Click or drag on the calendar to propose a time. Times in {{zone}}.', {
              zone: zoneText,
            })}
      </p>

      <p className="sr-only" aria-live="polite">
        {notice}
      </p>
      {notice && (
        <p className="text-xs text-warning" data-slot="options-notice">
          {notice}
        </p>
      )}
      {otherCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs" data-slot="other-weeks">
          <span className="text-muted-foreground">
            {t('poll.otherWeeks', '{{n}} proposed times in other weeks:', {
              count: otherCount,
              n: formatNumber(otherCount),
            })}
          </span>
          {weekJumps.slice(0, MAX_WEEK_JUMPS).map((entry) => (
            <Button
              key={dayNumber(entry.start)}
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setWeekStart(entry.start)}
            >
              {t('poll.weekOf', 'Week of {{date}} ({{n}})', {
                date: formatLocalDate(formatLocalDateValue(entry.start), { day: 'numeric', month: 'short' }),
                n: formatNumber(entry.count),
              })}
            </Button>
          ))}
        </div>
      )}
      <div className="overflow-x-auto overflow-y-hidden rounded-xl border border-border bg-card">
        <div className="min-w-[42rem]">
          <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-border bg-muted text-center text-xs">
            <span />
            {days.map((day, index) => {
              const allDay = options.filter(
                (option) => option.time?.kind === 'allDay' && sameDay(option.time.date, day),
              );
              return (
                <div key={index} className="space-y-1 border-l border-border px-1 py-1.5">
                  <span className={cn('block font-semibold', sameDay(day, today) && 'text-brand-text')}>
                    {formatLocalDate(formatLocalDateValue(day), { weekday: 'short', day: 'numeric' })}
                  </span>
                  {allDay.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      data-option={option.key}
                      data-chosen={option.key === chosen || undefined}
                      aria-label={chosenText(
                        t('poll.allDayOn', 'All day on {{day}}', {
                          day: formatLocalDate(formatLocalDateValue(day), { dateStyle: 'full' }),
                        }),
                        option.key,
                      )}
                      onClick={() => setSelected(option.key)}
                      className={cn(
                        'block w-full truncate rounded-md bg-primary px-1 py-0.5 text-[11px] font-semibold text-primary-foreground',
                        option.key === chosen && 'bg-success text-white',
                        selected === option.key && 'ring-2 ring-ring ring-offset-1',
                      )}
                    >
                      {t('poll.allDay', 'All day')}
                    </button>
                  ))}
                  {!readOnly && canAdd && allDay.length === 0 && (
                    <button
                      type="button"
                      onClick={() => add({ '@type': 'AllDay', date: formatLocalDateValue(day) })}
                      aria-label={t('poll.addAllDay', 'Propose all of {{day}}', {
                        day: formatLocalDate(formatLocalDateValue(day)),
                      })}
                      className="inline-flex w-full items-center justify-center gap-0.5 whitespace-nowrap rounded-md py-0.5 text-[11px] text-muted-foreground hover:bg-card hover:text-foreground"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      {t('poll.allDay', 'All day')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div
            ref={scrollRef}
            className="relative max-h-[26rem] overflow-y-auto"
            onPointerUp={finishDrag}
            onPointerLeave={() => {
              if (!drag) return;
              setDrag(null);
              setNotice(t('poll.dragCancelled', 'Drag cancelled. Release inside one day to propose a time.'));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && drag) {
                setDrag(null);
                setNotice(t('poll.dragCancelled', 'Drag cancelled. Release inside one day to propose a time.'));
              }
            }}
          >
            <div className="grid select-none grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
              <div>
                {Array.from({ length: ROWS }, (_, row) => (
                  <div
                    key={row}
                    style={{ height: ROW_HEIGHT }}
                    className="pr-1.5 text-right text-[11px] text-muted-foreground"
                  >
                    {row % 2 === 0 ? formatLocalTime(localTimeFromMinutes(row * STEP_MINUTES)) : ''}
                  </div>
                ))}
              </div>
              {days.map((day, dayIndex) => (
                <div key={dayIndex} className="relative border-l border-border" data-day={formatLocalDateValue(day)}>
                  {Array.from({ length: ROWS }, (_, row) => {
                    const dragging =
                      drag?.day === dayIndex &&
                      row >= Math.min(drag.from, drag.to) &&
                      row <= Math.max(drag.from, drag.to);
                    const time = formatLocalTime(localTimeFromMinutes(row * STEP_MINUTES));
                    const exists = !missingRows[dayIndex].has(row);
                    return (
                      <button
                        key={row}
                        type="button"
                        tabIndex={!readOnly && active.row === row && active.column === dayIndex ? 0 : -1}
                        disabled={readOnly || !canAdd || !exists}
                        data-slot-time={localTimeFromMinutes(row * STEP_MINUTES)}
                        data-missing={exists ? undefined : true}
                        title={
                          exists
                            ? undefined
                            : t('poll.slotMissing', 'This time does not exist on this day because the clocks change.')
                        }
                        aria-label={
                          exists
                            ? t('poll.addSlot', 'Propose {{day}} at {{time}}', {
                                day: dayTexts[dayIndex],
                                time,
                              })
                            : t('poll.slotMissingLabel', '{{day}} at {{time}} does not exist (clock change)', {
                                day: dayTexts[dayIndex],
                                time,
                              })
                        }
                        style={{ height: ROW_HEIGHT }}
                        onPointerDown={(e) => startDrag(e, dayIndex, row)}
                        onPointerEnter={() => drag?.day === dayIndex && setDrag({ ...drag, to: row })}
                        onFocus={() => setActive({ row, column: dayIndex })}
                        onKeyDown={(e) => onSlotKeyDown(e, { row, column: dayIndex })}
                        onClick={(e) => {
                          if (e.detail === 0) addSlot(dayIndex, row, duration);
                        }}
                        className={cn(
                          'block w-full outline-none focus-visible:bg-highlight disabled:cursor-default',
                          !exists &&
                            'bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,var(--color-border)_4px,var(--color-border)_5px)]',
                          row % 2 === 0 ? 'border-t border-border/70' : 'border-t border-dashed border-border/40',
                          !readOnly && canAdd && 'hover:bg-muted',
                          dragging && 'bg-highlight',
                        )}
                      />
                    );
                  })}
                  {placed
                    .filter((entry) => entry.day === dayIndex)
                    .map(({ option, top, height, lane }) => {
                      const label = option.time ? optionLabel(option.time, timeZone) : null;
                      return (
                        <button
                          key={option.key}
                          type="button"
                          data-option={option.key}
                          data-chosen={option.key === chosen || undefined}
                          aria-pressed={selected === option.key}
                          aria-label={chosenText(label ? optionText(label) : option.key, option.key)}
                          onClick={() => setSelected(option.key)}
                          style={{ top, height, left: `${4 + lane * 10}%` }}
                          className={cn(
                            'absolute right-1 overflow-hidden rounded-md bg-primary px-1.5 py-0.5 text-left text-[11px] font-semibold leading-tight text-primary-foreground shadow-tile outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            option.key === chosen && 'bg-success text-white',
                            selected === option.key && 'ring-2 ring-ring ring-offset-1',
                          )}
                        >
                          {label?.time}
                        </button>
                      );
                    })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {options.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t('poll.proposedTimes', 'Proposed times')}>
          {options.map((option) => {
            const label = option.time ? optionLabel(option.time, timeZone) : null;
            return (
              <li key={option.key}>
                <button
                  type="button"
                  data-chosen={option.key === chosen || undefined}
                  aria-pressed={selected === option.key}
                  onClick={() => {
                    setSelected(option.key);
                    const when = option.time;
                    if (when) {
                      const date = when.kind === 'slot' ? wallClock(when.start, timeZone).date : when.date;
                      setWeekStart(startOfWeek(date, firstWeekday));
                    }
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full bg-card px-3 py-1 text-xs font-medium shadow-tile outline-none hover:bg-muted-strong focus-visible:ring-2 focus-visible:ring-ring',
                    selected === option.key && 'bg-highlight text-highlight-foreground',
                    option.key === chosen && 'bg-success-soft text-success',
                  )}
                >
                  {option.key === chosen && (
                    <>
                      <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">{t('poll.chosenPrefix', 'Chosen:')}</span>
                    </>
                  )}
                  {label
                    ? label.time
                      ? optionText(label)
                      : t('poll.allDayOption', '{{day}}, all day', { day: label.day })
                    : option.key}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {options.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('poll.noOptions', 'This poll has no proposed times yet.')}</p>
      )}

      {selected !== null && selectedValue !== null && (
        <div className="space-y-2 rounded-xl bg-muted p-3" data-slot="option-editor">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[13.5px] font-semibold">{t('poll.editOption', 'Proposed time')}</h4>
            {!readOnly && (
              <Button type="button" variant="ghost-danger" size="sm" onClick={() => remove(selected)}>
                <Trash2 aria-hidden="true" />
                {t('poll.removeOption', 'Remove')}
              </Button>
            )}
          </div>
          {selectedTime && clockShift !== null && (
            <p className="text-xs text-muted-foreground" data-slot="dst-note">
              {t(
                'poll.dstNote',
                'This time crosses a clock change: it lasts {{length}}, but the clock moves by {{clock}}.',
                {
                  length: formatDurationUnits(selectedTime.kind === 'slot' ? selectedTime.duration : 0),
                  clock: formatDurationUnits(clockShift * MS_PER_MINUTE),
                },
              )}
            </p>
          )}
          <EmbeddedObjectEditor
            bare
            objectName={OPTION_OBJECT}
            value={selectedValue}
            onChange={(next) => {
              const before = isRecord(selectedValue) ? selectedValue.when : null;
              const fixed = isRecord(next) ? { ...next, when: carryWhen(before, next.when, timeZone) } : next;
              onChange({ ...map, [selected]: fixed });
            }}
            readOnly={readOnly}
          />
        </div>
      )}
    </div>
  );
}
