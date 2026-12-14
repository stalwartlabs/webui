/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Users, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ListError, ListMessage, ListSpinner } from '@/components/lists/ListStates';
import { DelegationRefusal } from '@/components/lists/DelegationRefusal';
import { isRefusal, useReportRefusal } from '@/components/lists/refusal';
import { useDelegatedAccountName } from '@/hooks/useAccountId';
import { useJmapList } from '@/data/objects';
import { zoneLabel } from '@/hooks/useOwnerTimeZone';
import { useNow } from '@/hooks/useNow';
import { useRovingGrid } from '@/hooks/useRovingGrid';
import { usePermissionCheckers } from '@/hooks/usePermissions';
import { formatInZone, formatLocalDate, formatNumber, formatTimeRangeInZone, formatWeekday } from '@/lib/format';
import { errorMessage } from '@/lib/jmapErrors';
import { localeWeekdayOrder } from '@/lib/scheduleFormat';
import { cn } from '@/lib/utils';
import { WEEKDAYS } from '@/lib/weeklySchedule';
import { addDays, browserTimeZone, dayNumber, isoUtc, sameDay, wallClock, zonedToUtc } from '@/lib/zonedTime';
import { useAuthStore } from '@/stores/authStore';
import { useSchemaStore } from '@/stores/schemaStore';
import type { ListViewProps } from '@/extensions/types';
import type { LocalDate } from '@/lib/localDateTime';
import type { Schema } from '@/types/schema';
import { BookingActionDialog } from './BookingActionDialog';
import { StatusBadge } from './BookingStatusBadge';
import {
  agendaQuery,
  BOOKING,
  BOOKING_PROPERTIES,
  BOOKING_STATUS_STYLE,
  dateKey,
  groupByDay,
  hiddenFromUpcoming,
  hostActions,
  inAgendaRange,
  monthGrid,
  parseBooking,
  rangeQuery,
  selectionInMonth,
  shiftMonth,
  startedInProgress,
  type AgendaRange,
  type BookingAction,
  type BookingItem,
  type BookingQuery,
} from './model';

const TIME: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
const BOOKING_PAGE = 'x:BookingPage';
const PAGE_PROPERTIES = ['id', 'name'];
const PAGE_STALE_TIME = 5 * 60_000;
const MINUTE_MS = 60_000;
const COUNT_PROPERTIES = ['id'];
const AWAITING_APPROVAL = 'awaitingApproval';

interface BookingsTuning {
  keepPrevious?: boolean;
  enabled?: boolean;
  keep?: (booking: BookingItem) => boolean;
}

function useBookings(
  { filter, sort }: BookingQuery,
  { keepPrevious = false, enabled = true, keep }: BookingsTuning = {},
) {
  const limit = useAuthStore((s) => s.maxObjectsInGet);
  const query = useJmapList(
    BOOKING,
    { filter, sort, limit, calculateTotal: true, properties: BOOKING_PROPERTIES },
    { keepPrevious, enabled },
  );
  const fetched = (query.data?.list ?? []).flatMap((raw) => {
    const booking = parseBooking(raw);
    return booking ? [booking] : [];
  });
  const bookings = keep ? fetched.filter(keep) : fetched;
  const total = (query.data?.total ?? fetched.length) - (fetched.length - bookings.length);
  return { query, fetched, bookings, total, truncated: total > bookings.length, limit };
}

function useBookingCount(filter: Record<string, unknown>, enabled = true): number {
  const query = useJmapList(
    BOOKING,
    { filter, limit: 1, calculateTotal: true, properties: COUNT_PROPERTIES },
    { enabled },
  );
  return query.data?.total ?? 0;
}

interface BookingContext {
  schema: Schema;
  timeZone: string;
  zoneText: string;
  pageName: (id: string | null) => string | null;
  now: number;
  editable: boolean;
  hrefFor: (id: string) => string | null;
  onAction: (action: BookingAction) => void;
}

function useBookingContext({ viewName, schema, resolved }: ListViewProps) {
  const { t } = useTranslation();
  const now = useNow();
  const checkers = usePermissionCheckers();
  const section = useSchemaStore((s) => s.viewToSection)[viewName];
  const [action, setAction] = useState<BookingAction | null>(null);
  const limit = useAuthStore((s) => s.maxObjectsInGet);
  const pages = useJmapList(BOOKING_PAGE, { limit, properties: PAGE_PROPERTIES }, { staleTime: PAGE_STALE_TIME });
  const pageNames = new Map(
    (pages.data?.list ?? []).map((page) => [String(page.id), typeof page.name === 'string' ? page.name : '']),
  );
  const timeZone = browserTimeZone();
  const zoneText = zoneLabel({ zone: timeZone, source: 'browser' }, t);
  const context: BookingContext = {
    schema,
    timeZone,
    zoneText,
    pageName: (id) => (id ? (pageNames.get(id) ?? null) : null),
    now,
    editable: checkers.hasObjectPermission(resolved.object.permissionPrefix, 'Update'),
    hrefFor: (id) => (section ? `/${section}/${viewName}/${id}` : null),
    onAction: setAction,
  };
  const dialog = (
    <BookingActionDialog action={action} timeZone={timeZone} zoneText={zoneText} onClose={() => setAction(null)} />
  );
  return { context, dialog };
}

function timeRange(booking: BookingItem, timeZone: string): string {
  return formatTimeRangeInZone(booking.start, booking.end, timeZone);
}

function LoadState({ query }: { query: ReturnType<typeof useBookings>['query'] }) {
  const { t } = useTranslation();
  const refused = query.isError && isRefusal(query.error);
  const delegatedName = useDelegatedAccountName(BOOKING);
  useReportRefusal(refused);
  if (query.isPending) return <ListSpinner />;
  if (refused && delegatedName) return <DelegationRefusal name={delegatedName} />;
  if (query.isError)
    return (
      <ListError
        message={errorMessage(query.error, t('booking.loadFailed', 'Failed to load the bookings.'))}
        onRetry={() => void query.refetch()}
      />
    );
  return null;
}

function TruncatedNote({ limit, total }: { limit: number; total: number }) {
  const { t } = useTranslation();
  return (
    <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning" data-slot="bookings-truncated">
      {t('booking.truncatedOf', 'Only {{limit}} of {{total}} bookings are shown. Use the table to see them all.', {
        limit: formatNumber(limit),
        total: formatNumber(total),
      })}
    </p>
  );
}

function useSince(): number {
  const now = useNow();
  const [since] = useState(() => now - (now % MINUTE_MS));
  return since;
}

export function BookingAgendaView(props: ListViewProps) {
  const { t } = useTranslation();
  const since = useSince();
  const [range, setRange] = useState<AgendaRange>('upcoming');
  const upcoming = useBookings(agendaQuery('upcoming', since), {
    keep: (booking) => inAgendaRange('upcoming', booking, since),
  });
  const pastQuery = agendaQuery('past', since);
  const past = useBookings(pastQuery, {
    enabled: range === 'past',
    keep: (booking) => inAgendaRange('past', booking, since),
  });
  const pastCount = useBookingCount(pastQuery.filter);
  const pastTotal = past.query.data ? past.total : Math.max(0, pastCount - startedInProgress(upcoming.fetched, since));
  const upcomingData = upcoming.query.data;
  const upcomingComplete =
    upcomingData !== undefined && upcomingData.total !== null && upcomingData.total <= upcomingData.list.length;
  const awaitingCount = useBookingCount(
    { status: AWAITING_APPROVAL, startIsGreaterThanOrEqual: isoUtc(new Date(since)) },
    upcomingData !== undefined && !upcomingComplete,
  );
  const awaiting = upcomingComplete
    ? upcoming.fetched.filter((booking) => booking.status === AWAITING_APPROVAL && booking.start.getTime() >= since)
        .length
    : awaitingCount;
  const { context, dialog } = useBookingContext(props);
  const shown = range === 'past' ? past : upcoming;
  if (shown.query.isPending || shown.query.isError) return <LoadState query={shown.query} />;

  const groups = groupByDay(shown.bookings, context.timeZone);
  const inactive = range === 'upcoming' ? upcoming.fetched.filter((booking) => hiddenFromUpcoming(booking, since)) : [];

  return (
    <div className="space-y-3" data-slot="booking-agenda">
      <ZoneNote text={context.zoneText} />
      <div
        role="group"
        aria-label={t('booking.agendaRange', 'Bookings to show')}
        className="inline-flex gap-0.5 rounded-full bg-muted p-1"
      >
        {[
          {
            range: 'upcoming' as const,
            label: t('booking.upcoming', 'Upcoming ({{n}})', {
              count: upcoming.total,
              n: formatNumber(upcoming.total),
            }),
          },
          {
            range: 'past' as const,
            label: t('booking.past', 'Past ({{n}})', { count: pastTotal, n: formatNumber(pastTotal) }),
          },
        ].map((option) => (
          <button
            key={option.range}
            type="button"
            aria-pressed={range === option.range}
            onClick={() => setRange(option.range)}
            className={cn(
              'inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
              range === option.range && 'bg-card text-foreground shadow-tile',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      {range === 'upcoming' && awaiting > 0 && (
        <p className="text-sm font-medium text-warning" data-slot="bookings-awaiting">
          {t('booking.awaitingCount', '{{n}} upcoming bookings need your approval.', {
            count: awaiting,
            n: formatNumber(awaiting),
          })}
        </p>
      )}
      {shown.truncated && <TruncatedNote limit={shown.limit} total={shown.total} />}
      {inactive.length > 0 && (
        <p className="text-xs text-muted-foreground" data-slot="bookings-inactive">
          {t(
            'booking.inactiveHidden',
            '{{n}} cancelled, declined or expired bookings are not listed here; the calendar and the table show every booking.',
            { count: inactive.length, n: formatNumber(inactive.length) },
          )}
        </p>
      )}
      {groups.length === 0 ? (
        <ListMessage>
          {range === 'past'
            ? t('booking.noPast', 'No past bookings.')
            : t('booking.noUpcoming', 'No upcoming bookings.')}
        </ListMessage>
      ) : (
        <div className="space-y-4">
          {groups.map(([date, items]) => (
            <section key={dateKey(date)} aria-label={formatLocalDate(dateKey(date), { dateStyle: 'full' })}>
              <h2 className="section-title px-1 pb-1.5">{formatLocalDate(dateKey(date), { dateStyle: 'full' })}</h2>
              <ul className="tile divide-y divide-border overflow-hidden p-0">
                {items.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} context={context} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {dialog}
    </div>
  );
}

function ZoneNote({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <p className="text-xs text-muted-foreground" data-slot="bookings-zone">
      {t('booking.timesIn', 'Times in {{zone}}.', { zone: text })}
    </p>
  );
}

function BookingRow({
  booking,
  context,
  compact = false,
}: {
  booking: BookingItem;
  context: BookingContext;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const href = context.hrefFor(booking.id);
  const joinUrl =
    booking.hostUrl !== null && booking.status === 'confirmed' && booking.end.getTime() > context.now
      ? booking.hostUrl
      : null;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-booking={booking.id}>
      <span
        className={cn(
          'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums',
          compact ? 'w-full' : 'w-full sm:w-44',
        )}
      >
        <bdi>{timeRange(booking, context.timeZone)}</bdi>
      </span>
      <div className="min-w-0 flex-1">
        {href ? (
          <Link
            to={href}
            className="block truncate text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <bdi>{booking.name}</bdi>
          </Link>
        ) : (
          <span className="block truncate text-sm font-semibold">
            <bdi>{booking.name}</bdi>
          </span>
        )}
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <bdi className="truncate">{booking.email}</bdi>
          {context.pageName(booking.pageId) && (
            <span className="truncate" data-slot="booking-page">
              <bdi>{context.pageName(booking.pageId)}</bdi>
            </span>
          )}
          {booking.guests > 0 && (
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden="true" />
              {formatNumber(booking.guests)}
            </span>
          )}
          {joinUrl && (
            <a
              href={joinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-slot="booking-host-link"
            >
              <Video className="h-3 w-3" aria-hidden="true" />
              {t('booking.joinAsHost', 'Join as host')}
            </a>
          )}
        </span>
      </div>
      <div className={cn('flex flex-wrap items-center gap-2', compact ? 'basis-full' : 'max-sm:basis-full')}>
        <StatusBadge schema={context.schema} status={booking.status} />
        <BookingActions booking={booking} context={context} />
      </div>
    </li>
  );
}

function BookingActions({ booking, context }: { booking: BookingItem; context: BookingContext }) {
  const { t } = useTranslation();
  const allowed = hostActions(booking, context.now);
  if (!context.editable || !booking.mayUpdate || !(allowed.approve || allowed.reschedule || allowed.cancel))
    return null;
  const act = (kind: BookingAction['kind']) => context.onAction({ kind, booking });
  return (
    <div className="flex flex-wrap gap-1.5 max-sm:grid max-sm:w-full max-sm:grid-cols-2" data-slot="booking-actions">
      {allowed.approve && (
        <>
          <Button
            type="button"
            size="sm"
            onClick={() => act('approve')}
            aria-label={t('booking.approveFor', 'Approve the booking of {{name}}', { name: booking.name })}
          >
            {t('booking.approve', 'Approve')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => act('decline')}
            aria-label={t('booking.declineFor', 'Decline the booking of {{name}}', { name: booking.name })}
          >
            {t('booking.decline', 'Decline')}
          </Button>
        </>
      )}
      {allowed.reschedule && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => act('reschedule')}
          aria-label={t('booking.rescheduleFor', 'Reschedule the booking of {{name}}', { name: booking.name })}
        >
          {t('booking.reschedule', 'Reschedule')}
        </Button>
      )}
      {allowed.cancel && (
        <Button
          type="button"
          size="sm"
          variant="ghost-danger"
          onClick={() => act('cancel')}
          aria-label={t('booking.cancelFor', 'Cancel the booking of {{name}}', { name: booking.name })}
        >
          {t('booking.cancel', 'Cancel')}
        </Button>
      )}
    </div>
  );
}

export function BookingCalendarView(props: ListViewProps) {
  const { t } = useTranslation();
  const { context, dialog } = useBookingContext(props);
  const today = wallClock(context.now, context.timeZone).date;
  const [month, setMonth] = useState<LocalDate>({ ...today, day: 1 });
  const [selected, setSelected] = useState<LocalDate | null>(null);
  const dayPanel = useRef<HTMLElement>(null);
  const selectedKey = selected ? dateKey(selected) : null;
  useEffect(() => {
    if (selectedKey) dayPanel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedKey]);
  const firstWeekday = WEEKDAYS.indexOf(localeWeekdayOrder()[0]);
  const days = monthGrid(month, firstWeekday);
  const showMonth = (next: LocalDate) => {
    setMonth(next);
    setSelected(selectionInMonth(selected, next, firstWeekday));
  };
  const { query, bookings, truncated, total, limit } = useBookings(
    rangeQuery(
      zonedToUtc(days[0], 0, context.timeZone),
      zonedToUtc(addDays(days[days.length - 1], 1), 0, context.timeZone),
    ),
    { keepPrevious: true },
  );
  const focusDay = selected ?? today;
  const { ref: gridRef, ...roving } = useRovingGrid<HTMLDivElement>(
    days.length,
    7,
    days.findIndex((day) => sameDay(day, focusDay)),
  );
  const state = <LoadState query={query} />;
  if (query.isPending || query.isError) return state;

  const byDay = new Map(groupByDay(bookings, context.timeZone).map(([date, items]) => [dayNumber(date), items]));
  const selectedItems = selected ? (byDay.get(dayNumber(selected)) ?? []) : [];

  return (
    <div className="space-y-3" data-slot="booking-calendar">
      <ZoneNote text={context.zoneText} />
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => showMonth(shiftMonth(month, -1))}
          aria-label={t('booking.previousMonth', 'Previous month')}
        >
          <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        </Button>
        <span className="min-w-36 text-center text-sm font-semibold" aria-live="polite" data-slot="month-label">
          {formatLocalDate(dateKey(month), { month: 'long', year: 'numeric' })}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => showMonth(shiftMonth(month, 1))}
          aria-label={t('booking.nextMonth', 'Next month')}
        >
          <ChevronRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => showMonth({ ...today, day: 1 })}>
          {t('booking.today', 'Today')}
        </Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div
          role="group"
          aria-label={t('booking.calendarLabel', 'Bookings by day')}
          className="tile self-start overflow-hidden p-0"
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
              const items = byDay.get(dayNumber(day)) ?? [];
              const isSelected = selected !== null && sameDay(selected, day);
              return (
                <button
                  key={dateKey(day)}
                  type="button"
                  data-date={dateKey(day)}
                  tabIndex={roving.tabIndex(index)}
                  onFocus={() => roving.onFocus(index)}
                  onKeyDown={(e) => roving.onKeyDown(e, index)}
                  aria-pressed={isSelected}
                  onClick={() => setSelected(day)}
                  className={cn(
                    'flex min-h-24 flex-col items-stretch gap-0.5 border-b border-r border-border/60 p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    day.month !== month.month && 'bg-muted/40 text-dim',
                    isSelected && 'bg-highlight text-highlight-foreground',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn('text-xs font-semibold', sameDay(day, today) && 'text-brand-text')}
                  >
                    {day.day}
                  </span>
                  <span className="sr-only">
                    {t('booking.dayWithCount', '{{date}}: {{n}} bookings', {
                      date: formatLocalDate(dateKey(day), { dateStyle: 'full' }),
                      count: items.length,
                      n: formatNumber(items.length),
                    })}
                  </span>
                  {items.slice(0, 3).map((booking) => (
                    <span
                      key={booking.id}
                      aria-hidden="true"
                      data-booking={booking.id}
                      className={cn(
                        'truncate rounded px-1 text-[10.5px] font-medium max-sm:h-1.5 max-sm:px-0',
                        BOOKING_STATUS_STYLE[booking.status] ?? 'bg-muted',
                      )}
                    >
                      <span className="max-sm:hidden">
                        <bdi>{booking.name}</bdi> <bdi>{formatInZone(booking.start, context.timeZone, TIME)}</bdi>
                      </span>
                    </span>
                  ))}
                  {items.length > 3 && (
                    <span aria-hidden="true" className="whitespace-nowrap px-1 text-[10.5px] text-muted-foreground">
                      <span className="max-sm:hidden">
                        {t('booking.more', '+{{n}} more', {
                          count: items.length - 3,
                          n: formatNumber(items.length - 3),
                        })}
                      </span>
                      <span className="sm:hidden">
                        {t('booking.moreShort', '+{{n}}', { n: formatNumber(items.length - 3) })}
                      </span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <section
          ref={dayPanel}
          className="scroll-mt-4 self-start rounded-xl bg-muted p-3"
          aria-label={t('booking.dayBookings', 'Bookings on the selected day')}
          data-slot="day-bookings"
        >
          {selected ? (
            <>
              <h2 className="pb-2 text-[13.5px] font-semibold">
                {formatLocalDate(dateKey(selected), { dateStyle: 'full' })}
              </h2>
              {selectedItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('booking.noBookingsDay', 'No bookings on this day.')}
                </p>
              ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-lg bg-card">
                  {selectedItems.map((booking) => (
                    <BookingRow key={booking.id} booking={booking} context={context} compact />
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t('booking.pickBookingDay', 'Pick a day to see its bookings.')}
            </p>
          )}
        </section>
      </div>
      {truncated && <TruncatedNote limit={limit} total={total} />}
      {dialog}
    </div>
  );
}
