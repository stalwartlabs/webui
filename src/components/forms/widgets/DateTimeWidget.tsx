/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { lazy, Suspense, useId, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar as CalendarIcon, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDateTimeZone } from '@/components/forms/formContext';
import { LocalTimeInput } from '@/components/forms/widgets/LocalTimeInput';
import { useNow } from '@/hooks/useNow';
import { formatInZone } from '@/lib/format';
import { localDateToCalendarDate, localTimeFromMinutes, parseLocalTime, type LocalDate } from '@/lib/localDateTime';
import { cn } from '@/lib/utils';
import { browserTimeZone, isoUtc, wallClock, zonedToUtc } from '@/lib/zonedTime';
import type { ControlProps, WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeUtcDateTime } from '@/types/schema';

export const Calendar = lazy(() => import('@/components/ui/calendar').then((m) => ({ default: m.Calendar })));

type ZonedCalendarProps = ComponentProps<typeof Calendar> & { timeZone: string };

export function ZonedCalendar({ timeZone, ...props }: ZonedCalendarProps) {
  const now = useNow();
  return <Calendar {...props} today={localDateToCalendarDate(wallClock(now, timeZone).date)} />;
}

const DISPLAY: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };

export function CalendarFallback() {
  return (
    <div className="flex h-72 w-64 items-center justify-center" role="status">
      <Loader2 className="h-5 w-5 animate-spin text-brand-text" aria-hidden="true" />
    </div>
  );
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pickerDate({ year, month, day }: LocalDate): Date {
  return new Date(year, month - 1, day);
}

export interface DateTimeInputProps {
  value: unknown;
  onChange: (value: string | null) => void;
  nullable?: boolean;
  readOnly?: boolean;
  control?: ControlProps;
  zone?: string;
  zoneLabel?: string;
}

export function DateTimeInput({
  value,
  onChange,
  nullable = false,
  readOnly = false,
  control,
  zone,
  zoneLabel,
}: DateTimeInputProps) {
  const { t } = useTranslation();
  const timeLabelId = useId();
  const timeZone = zone ?? browserTimeZone();
  const selected = parseDate(value);
  const now = useNow();
  const wall = wallClock(selected ?? now, timeZone);
  const shownDay = selected ? pickerDate(wall.date) : undefined;

  const commit = (date: LocalDate, minutes: number) => onChange(isoUtc(zonedToUtc(date, minutes, timeZone)));

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              {...control}
              type="button"
              variant="field"
              disabled={readOnly}
              className={cn('flex-1 justify-start px-3 text-left', !selected && 'text-dim')}
            >
              <CalendarIcon className="text-dim" aria-hidden="true" />
              {selected ? formatInZone(selected, timeZone, DISPLAY) : t('field.pickDate', 'Pick a date')}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto overflow-hidden p-0" align="start">
            <Suspense fallback={<CalendarFallback />}>
              <ZonedCalendar
                timeZone={timeZone}
                mode="single"
                selected={shownDay}
                defaultMonth={shownDay}
                autoFocus
                onSelect={(day) => {
                  if (day)
                    commit({ year: day.getFullYear(), month: day.getMonth() + 1, day: day.getDate() }, wall.minutes);
                }}
              />
            </Suspense>
            <div className="space-y-1 border-t border-border bg-muted/60 p-3">
              <span id={timeLabelId} className="eyebrow block">
                {t('field.time', 'Time')}
              </span>
              <LocalTimeInput
                aria-labelledby={timeLabelId}
                value={selected ? localTimeFromMinutes(wall.minutes) : null}
                disabled={!selected}
                onChange={(time) => {
                  const minutes = parseLocalTime(time);
                  if (selected && minutes !== null) commit(wall.date, minutes);
                }}
              />
            </div>
          </PopoverContent>
        </Popover>
        {nullable && selected && !readOnly && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={() => onChange(null)}
            aria-label={t('common.clear', 'Clear')}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      {zoneLabel && (
        <p className="text-xs text-muted-foreground" data-slot="datetime-zone">
          {t('field.timesIn', 'Times in {{zone}}.', { zone: zoneLabel })}
        </p>
      )}
    </div>
  );
}

export function DateTimeWidget({ type, value, onChange, readOnly, control }: WidgetProps<FieldTypeUtcDateTime>) {
  const zone = useDateTimeZone();
  return (
    <DateTimeInput
      value={value}
      onChange={onChange}
      nullable={type.nullable}
      readOnly={readOnly}
      control={control}
      zone={zone?.zone}
      zoneLabel={zone?.label}
    />
  );
}
