/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/useNow';
import { formatDurationUnits, formatLocalDate, formatLocalTime, formatNumber } from '@/lib/format';
import { formatLocalDateValue, localTimeFromMinutes } from '@/lib/localDateTime';
import { gridKeyTarget, textDirection } from '@/lib/gridKeys';
import { cn } from '@/lib/utils';
import { isoUtc } from '@/lib/zonedTime';
import type { FinalizeTarget } from './FinalizeDialog';
import { instantLabel, optionLabel, optionText, scoreText } from './format';
import {
  bestGridStarts,
  gridCellMask,
  gridCellStart,
  gridLayout,
  tallyGrid,
  windowScore,
  windowVoters,
  type GridLayout,
  type GridStart,
  type GridTally,
  type Participant,
} from './model';

const BEST_STARTS = 5;
const DAYS_PER_PAGE = 7;
const HEAT_STEPS = 4;
const HEAT_CLASSES = ['bg-card', 'bg-success/15', 'bg-success/35', 'bg-success/60', 'bg-success/85'];

interface GridResultsProps {
  grid: Record<string, unknown>;
  participants: Participant[];
  revision: number;
  timeZone: string;
  finalizable: boolean;
  locked: boolean;
  onFinalize: (target: FinalizeTarget) => void;
}

function heatClass(yes: number, voters: number): string {
  if (voters === 0 || yes === 0) return HEAT_CLASSES[0];
  return HEAT_CLASSES[Math.max(1, Math.ceil((yes / voters) * HEAT_STEPS))];
}

function offsetLabel(offset: number): string {
  return formatLocalTime(localTimeFromMinutes(Math.floor(offset / 60)));
}

export function GridResults({
  grid,
  participants,
  revision,
  timeZone,
  finalizable,
  locked,
  onFinalize,
}: GridResultsProps) {
  const { t } = useTranslation();
  const now = useNow();
  const [selected, setSelected] = useState<number | null>(null);
  const layout = useMemo(() => gridLayout(grid), [grid]);
  const tally = useMemo(
    () => (layout ? tallyGrid(layout, participants, revision) : null),
    [layout, participants, revision],
  );
  const mask = useMemo(() => (layout ? gridCellMask(layout, timeZone) : null), [layout, timeZone]);
  const best = useMemo(
    () =>
      layout && tally && mask
        ? bestGridStarts(
            layout,
            tally,
            BEST_STARTS,
            (index) => mask[index] === 1 && gridCellStart(layout, index, timeZone).getTime() > now,
          )
        : [],
    [layout, tally, mask, timeZone, now],
  );
  if (!layout || !tally || !mask) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('poll.gridIncomplete', 'The availability grid is not complete.')}
      </p>
    );
  }
  const exists = (index: number) => mask[index] === 1;
  const bestIndexes = new Set(best.filter((start) => start.yes === best[0]?.yes).map((start) => start.index));
  const voters = tally.voters.length;
  const selectedScore = selected === null || !exists(selected) ? null : windowScore(layout, tally, selected);
  const passed = (index: number) => gridCellStart(layout, index, timeZone).getTime() <= now;
  const lockedHint = locked ? t('poll.saveFirst', 'Save your changes before choosing a time.') : undefined;

  const finalize = (start: GridStart) => {
    const instant = gridCellStart(layout, start.index, timeZone);
    onFinalize({
      choice: { start: isoUtc(instant), duration: layout.meetingDuration },
      label: optionText(optionLabel({ kind: 'slot', start: instant, duration: layout.meetingDuration }, timeZone)),
      floating: false,
      invitees: new Set(windowVoters(layout, tally, start.index)),
      yes: start.yes,
    });
  };

  const chooseButton = (start: GridStart, label: string, variant: 'default' | 'outline') => {
    const isPast = passed(start.index);
    return (
      <Button
        type="button"
        size="sm"
        variant={variant}
        disabled={isPast || locked}
        title={isPast ? t('poll.optionPassed', 'This time has passed') : lockedHint}
        onClick={() => finalize(start)}
      >
        {label}
      </Button>
    );
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <HeatMap
        layout={layout}
        tally={tally}
        mask={mask}
        voters={voters}
        best={bestIndexes}
        selected={selected}
        onSelect={setSelected}
      />
      <div className="space-y-3">
        <h3 className="text-[13.5px] font-semibold">{t('poll.bestStarts', 'Best start times')}</h3>
        {best.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {voters === 0
              ? t('poll.noAvailability', 'Nobody has marked availability yet.')
              : t('poll.noUpcomingAvailability', 'No upcoming start time has availability.')}
          </p>
        )}
        <ol className="space-y-1.5">
          {best.map((start) => (
            <li key={start.index} className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2">
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {instantLabel(gridCellStart(layout, start.index, timeZone), timeZone)}
                </span>
                <span className="block text-xs text-muted-foreground">{scoreText(start.yes, start.ifNeedBe)}</span>
              </div>
              {finalizable && chooseButton(start, t('poll.choose', 'Choose'), 'outline')}
            </li>
          ))}
        </ol>
        {selected !== null && (
          <div className="space-y-2 rounded-xl bg-highlight px-3 py-2 text-highlight-foreground" aria-live="polite">
            <p className="text-sm font-semibold">{instantLabel(gridCellStart(layout, selected, timeZone), timeZone)}</p>
            {!exists(selected) ? (
              <p className="text-xs">
                {t('poll.cellMissing', 'This time does not exist on this day because the clocks change.')}
              </p>
            ) : selectedScore ? (
              <>
                <p className="text-xs">{scoreText(selectedScore.yes, selectedScore.ifNeedBe)}</p>
                {finalizable && chooseButton(selectedScore, t('poll.chooseSelected', 'Choose this start'), 'default')}
              </>
            ) : (
              <p className="text-xs" data-slot="window-overflow">
                {t('poll.windowOverflow', 'A {{duration}} meeting starting here would run past the end of the day.', {
                  duration: formatDurationUnits(layout.meetingDuration),
                })}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface HeatMapProps {
  layout: GridLayout;
  tally: GridTally;
  mask: Uint8Array;
  voters: number;
  best: ReadonlySet<number>;
  selected: number | null;
  onSelect: (index: number) => void;
}

function HeatMap({ layout, tally, mask, voters, best, selected, onSelect }: HeatMapProps) {
  const { t } = useTranslation();
  const tableRef = useRef<HTMLTableElement>(null);
  const [page, setPage] = useState(0);
  const [active, setActive] = useState(0);
  const perDay = layout.offsets.length;
  const pages = Math.ceil(layout.days.length / DAYS_PER_PAGE);
  const firstDay = Math.min(page, pages - 1) * DAYS_PER_PAGE;
  const shown = layout.days.slice(firstDay, firstDay + DAYS_PER_PAGE);
  const firstCell = firstDay * perDay;
  const lastCell = (firstDay + shown.length) * perDay - 1;
  const focusable = active >= firstCell && active <= lastCell ? active : firstCell;
  const inSelection = (index: number) =>
    selected !== null &&
    Math.floor(index / perDay) === Math.floor(selected / perDay) &&
    index >= selected &&
    index < selected + layout.meetingCells;

  const moveTo = (index: number) => {
    setActive(index);
    tableRef.current?.querySelector<HTMLButtonElement>(`[data-cell="${index}"]`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const cell = { row: index % perDay, column: Math.floor(index / perDay) - firstDay };
    const next = gridKeyTarget(event.key, cell, perDay, shown.length, textDirection(event.currentTarget));
    if (!next) return;
    event.preventDefault();
    moveTo((firstDay + next.column) * perDay + next.row);
  };

  return (
    <div className="space-y-2">
      {pages > 1 && (
        <div className="flex items-center justify-between gap-2" data-slot="heat-map-pager">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={firstDay === 0}
            onClick={() => setPage(firstDay / DAYS_PER_PAGE - 1)}
            aria-label={t('poll.earlierDays', 'Earlier days')}
          >
            <ChevronLeft className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {t('poll.dayRange', 'Days {{from}} to {{to}} of {{total}}', {
              from: formatNumber(firstDay + 1),
              to: formatNumber(firstDay + shown.length),
              total: formatNumber(layout.days.length),
            })}
          </span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={firstDay + DAYS_PER_PAGE >= layout.days.length}
            onClick={() => setPage(firstDay / DAYS_PER_PAGE + 1)}
            aria-label={t('poll.laterDays', 'Later days')}
          >
            <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table ref={tableRef} className="border-separate border-spacing-0.5 text-xs">
          <caption className="sr-only">{t('poll.heatMapCaption', 'Participants available per time cell')}</caption>
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                {t('poll.time', 'Time')}
              </th>
              {shown.map((day) => (
                <th
                  key={formatLocalDateValue(day)}
                  scope="col"
                  className="min-w-14 px-1 pb-1 text-center font-semibold"
                >
                  {formatLocalDate(formatLocalDateValue(day), { weekday: 'short', day: 'numeric', month: 'short' })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {layout.offsets.map((offset, row) => (
              <tr key={offset}>
                <th scope="row" className="whitespace-nowrap pr-2 text-right font-normal text-muted-foreground">
                  {offsetLabel(offset)}
                </th>
                {shown.map((day, column) => {
                  const index = (firstDay + column) * perDay + row;
                  const yes = tally.yes[index];
                  const ifNeedBe = tally.ifNeedBe[index];
                  const real = mask[index] === 1;
                  return (
                    <td key={formatLocalDateValue(day)} className="p-0">
                      <button
                        type="button"
                        data-cell={index}
                        tabIndex={index === focusable ? 0 : -1}
                        aria-pressed={selected === index}
                        data-missing={real ? undefined : true}
                        aria-label={t('poll.cellLabel', '{{day}} {{time}}: {{score}}', {
                          day: formatLocalDate(formatLocalDateValue(day)),
                          time: offsetLabel(offset),
                          score: real
                            ? scoreText(yes, ifNeedBe)
                            : t('poll.cellMissingShort', 'does not exist (clock change)'),
                        })}
                        onClick={() => {
                          setActive(index);
                          onSelect(index);
                        }}
                        onKeyDown={(event) => onKeyDown(event, index)}
                        className={cn(
                          'relative flex h-6 w-full min-w-14 items-center justify-center rounded text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          real
                            ? heatClass(yes, voters)
                            : 'bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,var(--color-border)_4px,var(--color-border)_5px)] text-dim',
                          yes === 0 && ifNeedBe > 0 && 'bg-warning-soft',
                          inSelection(index) && 'ring-2 ring-primary',
                        )}
                      >
                        {yes > 0 ? formatNumber(yes) : ''}
                        {best.has(index) && (
                          <Star className="absolute right-0.5 top-0.5 h-2.5 w-2.5 text-success" aria-hidden="true" />
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
