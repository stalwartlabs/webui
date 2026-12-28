/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarFallback, ZonedCalendar } from '@/components/forms/widgets/DateTimeWidget';
import { EmbeddedObjectEditor } from '@/components/forms/widgets/EmbeddedObjectWidget';
import { isRecord } from '@/lib/embeddedSchema';
import { formatDurationUnits, formatList, formatLocalDate, formatLocalTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { browserTimeZone } from '@/lib/zonedTime';
import {
  FieldScopeContext,
  useDateTimeZone,
  useFieldScope,
  useFormContext,
  useFormValues,
} from '@/components/forms/formContext';
import {
  formatLocalDateValue,
  localDateFromCalendarDate,
  localDateToCalendarDate,
  localTimeFromMinutes,
  parseLocalDate,
} from '@/lib/localDateTime';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeObject } from '@/types/schema';
import { clockChangeDays, gridCellExists, gridLayout } from './model';
import { usePollOutcome } from './outcome';

const GRID_VARIANT = 'Grid';
const PREVIEW_ROWS = 12;
const PREVIEW_DAYS = 14;

export function PollKindWidget({
  type,
  value,
  onChange,
  readOnly: fieldReadOnly,
  control,
}: WidgetProps<FieldTypeObject>) {
  const { t } = useTranslation();
  const finalized = usePollOutcome() !== null;
  const readOnly = fieldReadOnly || finalized;
  const kind = isRecord(value) ? value : {};
  const { baseline } = useFormContext();
  const scope = useFieldScope();
  const zone = useDateTimeZone();
  const savedZone = isRecord(baseline) ? baseline.timeZone : null;
  const currentZone = useFormValues()?.timeZone ?? null;
  const zoneChanged = (savedZone ?? null) !== currentZone && zone !== null;
  const ownerZone = t('poll.ownerZone', "the owner's time zone");
  const zoneNames = {
    from: typeof savedZone === 'string' ? savedZone : ownerZone,
    to: typeof currentZone === 'string' ? currentZone : ownerZone,
  };
  return (
    <div className="space-y-3">
      {zoneChanged && (
        <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning" role="status" data-slot="zone-changed">
          {kind['@type'] === GRID_VARIANT
            ? t(
                'poll.zoneChangedGrid',
                'The poll time zone changes from {{from}} to {{to}}. Grid hours are clock times, so once saved they cover different moments.',
                zoneNames,
              )
            : t(
                'poll.zoneChanged',
                'The poll time zone changes from {{from}} to {{to}}. Proposed times keep their exact moment, so they now show at the clock times of the new zone.',
                zoneNames,
              )}
        </p>
      )}
      {finalized && (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground" data-slot="options-final">
          {kind['@type'] === GRID_VARIANT
            ? t('poll.optionsFinalGrid', 'A time has been chosen, so the grid can no longer change.')
            : t(
                'poll.optionsFinal',
                'A time has been chosen, so the proposed times can no longer change. The chosen time is marked.',
              )}
        </p>
      )}
      <FieldScopeContext value={{ ...scope, readOnly: scope.readOnly || readOnly }}>
        <EmbeddedObjectEditor
          objectName={type.objectName}
          control={control}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
        />
      </FieldScopeContext>
      {kind['@type'] === GRID_VARIANT && (
        <GridWindowEditor grid={kind} onChange={(next) => onChange({ ...kind, ...next })} readOnly={readOnly} />
      )}
    </div>
  );
}

interface GridWindowEditorProps {
  grid: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  readOnly: boolean;
}

function GridWindowEditor({ grid, onChange, readOnly }: GridWindowEditorProps) {
  const { t } = useTranslation();
  const start = parseLocalDate(grid.startDate);
  const end = parseLocalDate(grid.endDate);
  const from = start ? localDateToCalendarDate(start) : undefined;
  const to = end ? localDateToCalendarDate(end) : undefined;
  const layout = gridLayout(grid);
  const zone = useDateTimeZone();
  const timeZone = zone?.zone ?? browserTimeZone();
  const shownDays = layout ? layout.days.slice(0, PREVIEW_DAYS) : [];
  const changes = layout ? clockChangeDays(layout, timeZone) : [];

  return (
    <div className="grid gap-4 rounded-xl bg-muted p-3 lg:grid-cols-[auto_minmax(0,1fr)]" data-slot="grid-window">
      <div className="rounded-xl bg-card">
        <Suspense fallback={<CalendarFallback />}>
          <ZonedCalendar
            timeZone={timeZone}
            mode="range"
            disabled={readOnly}
            selected={{ from, to }}
            defaultMonth={from}
            onSelect={(range) => {
              if (!range?.from) return;
              const first = formatLocalDateValue(localDateFromCalendarDate(range.from));
              const last = range.to ? formatLocalDateValue(localDateFromCalendarDate(range.to)) : first;
              onChange({ startDate: first, endDate: last });
            }}
          />
        </Suspense>
      </div>
      <div className="min-w-0 space-y-3">
        <h4 className="text-[13.5px] font-semibold">{t('poll.gridPreview', 'Grid preview')}</h4>
        {layout ? (
          <>
            <p className="text-sm text-muted-foreground" data-slot="grid-summary">
              {typeof grid.meetingDuration === 'number' && grid.meetingDuration > 0
                ? t(
                    'poll.gridSummary',
                    '{{days}} days, {{cells}} cells of {{cell}} per day, {{total}} cells in total. Meetings last {{meeting}}.',
                    {
                      count: layout.days.length,
                      days: formatNumber(layout.days.length),
                      cells: formatNumber(layout.offsets.length),
                      cell: formatDurationUnits(layout.cellSeconds * 1_000),
                      total: formatNumber(layout.cellCount),
                      meeting: formatDurationUnits(layout.meetingDuration),
                    },
                  )
                : t(
                    'poll.gridSummaryNoMeeting',
                    '{{days}} days, {{cells}} cells of {{cell}} per day, {{total}} cells in total. No meeting length is set, so suggested times are one cell long.',
                    {
                      count: layout.days.length,
                      days: formatNumber(layout.days.length),
                      cells: formatNumber(layout.offsets.length),
                      cell: formatDurationUnits(layout.cellSeconds * 1_000),
                      total: formatNumber(layout.cellCount),
                    },
                  )}
            </p>
            {changes.length > 0 && (
              <p className="text-xs text-warning" data-slot="grid-clock-change">
                {t(
                  'poll.gridClockChange',
                  'The clocks change on {{dates}}: some times on those days are skipped or repeat, and are shown hatched.',
                  {
                    dates: formatList(
                      changes.map((day) =>
                        formatLocalDate(formatLocalDateValue(day), { day: 'numeric', month: 'short' }),
                      ),
                    ),
                  },
                )}
              </p>
            )}
            <div className="overflow-x-auto" aria-hidden="true">
              <div
                className="grid gap-0.5"
                style={{ gridTemplateColumns: `4rem repeat(${shownDays.length}, minmax(1.25rem, 1fr))` }}
              >
                <span />
                {shownDays.map((day) => (
                  <span
                    key={`h${formatLocalDateValue(day)}`}
                    className="truncate text-center text-[10px] font-semibold leading-3 text-muted-foreground"
                  >
                    {formatLocalDate(formatLocalDateValue(day), { weekday: 'narrow', day: 'numeric' })}
                  </span>
                ))}
                {layout.offsets.slice(0, PREVIEW_ROWS).map((offset, row) => [
                  <span
                    key={`t${offset}`}
                    className="whitespace-nowrap pr-1 text-right text-[10px] leading-3 text-muted-foreground"
                  >
                    {formatLocalTime(localTimeFromMinutes(Math.floor(offset / 60)))}
                  </span>,
                  ...shownDays.map((day, column) => (
                    <span
                      key={`${formatLocalDateValue(day)}-${offset}`}
                      className={cn(
                        'h-3 rounded-sm shadow-tile',
                        gridCellExists(layout, column * layout.offsets.length + row, timeZone)
                          ? 'bg-card'
                          : 'bg-[repeating-linear-gradient(45deg,transparent,transparent_2px,var(--color-border)_2px,var(--color-border)_3px)]',
                      )}
                    />
                  )),
                ])}
              </div>
            </div>
            {(layout.offsets.length > PREVIEW_ROWS || layout.days.length > PREVIEW_DAYS) && (
              <p className="text-xs text-muted-foreground" data-slot="grid-preview-truncated">
                {t('poll.gridPreviewTruncated', 'The preview shows the first {{rows}} rows and {{days}} days.', {
                  rows: formatNumber(Math.min(PREVIEW_ROWS, layout.offsets.length)),
                  days: formatNumber(shownDays.length),
                })}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('poll.gridIncomplete', 'The availability grid is not complete.')}
          </p>
        )}
      </div>
    </div>
  );
}
