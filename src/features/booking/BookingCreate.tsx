/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect, useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FieldError, FieldLabel } from '@/components/forms/FieldRow';
import { fieldIds, useFormContext } from '@/components/forms/formContext';
import { DateTimeInput } from '@/components/forms/widgets/DateTimeWidget';
import { useJmapList } from '@/data/objects';
import { useOwnerTimeZone, zoneLabel } from '@/hooks/useOwnerTimeZone';
import { usePermissionCheckers } from '@/hooks/usePermissions';
import { isRecord } from '@/lib/embeddedSchema';
import { formatDurationUnits, formatInZone, formatNumber } from '@/lib/format';
import { useNow } from '@/hooks/useNow';
import { addDays, isoUtc, wallClock, zonedToUtc } from '@/lib/zonedTime';
import { jmapQueryAndGet } from '@/services/jmap/client';
import { jmapKeys } from '@/data/keys';
import { useAuthStore } from '@/stores/authStore';
import { FULL_FORM_PARAM, FULL_FORM_VALUE, type FieldRenderProps } from '@/components/forms/useDynamicForm';
import {
  CONFIRMED_FIELD,
  createWarnings,
  notifyBookerDefault,
  NOTIFY_FIELD,
  warningSignature,
  WARNINGS_FIELD,
  type CreateWarning,
  type Interval,
  type OtherBooking,
} from './createWarnings';
import { BOOKING } from './model';
import type { ObjectPanelProps } from '@/extensions/types';
import { useResolvedAccountId } from '@/hooks/useAccountId';

const BOOKING_PAGE = 'x:BookingPage';
const PAGE_PROPERTIES = ['id', 'name', 'accountId', 'durations', 'isTemplate', 'effectiveTimeZone', 'enable'];
const BOOKING_SLOT = 'x:BookingSlot';
const SLOT_PROPERTIES = ['id', 'start', 'end', 'seatsLeft'];
const OTHER_PROPERTIES = ['id', 'start', 'end', 'status'];
const LOOKBACK_MS = 86_400_000;

function useOtherBookings(slot: Interval | null): OtherBooking[] | null {
  const limit = useAuthStore((s) => s.maxObjectsInGet);
  const query = useJmapList(
    slot ? BOOKING : null,
    {
      filter: slot
        ? {
            startIsGreaterThanOrEqual: isoUtc(new Date(slot.start - LOOKBACK_MS)),
            startIsLessThan: isoUtc(new Date(slot.end)),
          }
        : {},
      limit,
      properties: OTHER_PROPERTIES,
    },
    { staleTime: STALE_TIME },
  );
  if (!slot || !query.data) return null;
  return query.data.list.flatMap((item) => {
    const start = typeof item.start === 'string' ? Date.parse(item.start) : Number.NaN;
    const end = typeof item.end === 'string' ? Date.parse(item.end) : Number.NaN;
    if (Number.isNaN(start) || Number.isNaN(end)) return [];
    return [{ start, end, status: typeof item.status === 'string' ? item.status : 'confirmed' }];
  });
}

interface OfferedTime {
  start: number;
  seatsLeft: number | null;
}

interface OfferedDay {
  times: OfferedTime[] | null;
  unchecked: boolean;
}

function useOfferedDay(pageId: string | null, from: number | null, length: number | null, zone: string): OfferedDay {
  const accountId = useResolvedAccountId(BOOKING_SLOT);
  const day = from !== null ? wallClock(from, zone).date : null;
  const after = day ? isoUtc(zonedToUtc(day, 0, zone)) : '';
  const before = day ? isoUtc(zonedToUtc(addDays(day, 1), 0, zone)) : '';
  const enabled = pageId !== null && accountId !== null && day !== null && length !== null && length > 0;
  const query = useQuery({
    queryKey: [...jmapKeys.object(BOOKING_SLOT, pageId ?? ''), accountId, after, length],
    enabled,
    staleTime: STALE_TIME,
    retry: false,
    queryFn: async ({ signal }) => {
      const { list } = await jmapQueryAndGet(
        BOOKING_SLOT,
        {
          filter: { pageId, duration: length, startIsGreaterThanOrEqual: after, startIsLessThan: before },
          sort: [{ property: 'start', isAscending: true }],
        },
        SLOT_PROPERTIES,
        { accountId: accountId ?? undefined, signal },
      );
      return list.flatMap((item): OfferedTime[] => {
        const start = typeof item.start === 'string' ? Date.parse(item.start) : Number.NaN;
        if (Number.isNaN(start)) return [];
        return [{ start, seatsLeft: typeof item.seatsLeft === 'number' ? item.seatsLeft : null }];
      });
    },
  });
  return { times: query.data ?? null, unchecked: enabled && query.isError };
}

const STALE_TIME = 60_000;

function pageLengths(page: Record<string, unknown> | undefined): number[] {
  if (!page || !isRecord(page.durations)) return [];
  return Object.values(page.durations).flatMap((entry) =>
    isRecord(entry) && typeof entry.length === 'number' && entry.length > 0 ? [entry.length] : [],
  );
}

function endOf(start: string | null, length: number | null): string | undefined {
  return start && length ? new Date(Date.parse(start) + length).toISOString() : undefined;
}

export function BookingWhenRow({ data, errors, readOnly, onFieldChange }: FieldRenderProps) {
  const { t } = useTranslation();
  const ctx = useFormContext();
  const limit = useAuthStore((s) => s.maxObjectsInGet);
  const pages = useJmapList(BOOKING_PAGE, { limit, properties: PAGE_PROPERTIES }, { staleTime: STALE_TIME });
  const pageList = (pages.data?.list ?? []).filter((page) => page.isTemplate !== true);
  const pageId = typeof data.pageId === 'string' ? data.pageId : '';
  const page = pageList.find((entry) => entry.id === pageId);
  const resolved = useOwnerTimeZone(page?.effectiveTimeZone ?? null, page?.accountId, page ? null : undefined);
  const lengths = pageLengths(page);
  const [chosen, setChosen] = useState<number | null>(null);
  const length = chosen !== null && lengths.includes(chosen) ? chosen : (lengths[0] ?? null);
  const start = typeof data.start === 'string' ? data.start : null;
  const end = endOf(start, length) ?? null;
  const now = useNow();
  const slot: Interval | null = start && end ? { start: Date.parse(start), end: Date.parse(end) } : null;
  const others = useOtherBookings(slot);
  const offered = useOfferedDay(
    typeof page?.id === 'string' ? page.id : null,
    slot ? slot.start : now,
    length,
    resolved.zone,
  );
  const available = slot && offered.times ? offered.times.some((time) => time.start === slot.start) : null;
  const unchecked = offered.unchecked;
  const warnings = slot ? createWarnings({ slot, now, others, available }) : [];
  const signature = warningSignature(slot, warnings);
  const stored = typeof data[WARNINGS_FIELD] === 'string' ? data[WARNINGS_FIELD] : null;
  useEffect(() => {
    if (stored !== signature) onFieldChange(WARNINGS_FIELD, signature);
  }, [stored, signature, onFieldChange]);
  const canNotify = !!ctx.schema.fields[BOOKING]?.properties[NOTIFY_FIELD];
  const [notifyChoice, setNotifyChoice] = useState<boolean | null>(null);
  const notify = notifyBookerDefault(slot, now, notifyChoice);
  const storedNotify = data[NOTIFY_FIELD];
  useEffect(() => {
    if (canNotify && storedNotify !== notify) onFieldChange(NOTIFY_FIELD, notify);
  }, [canNotify, storedNotify, notify, onFieldChange]);

  const pageIds = fieldIds(ctx.idPrefix, ['pageId']);
  const startIds = fieldIds(ctx.idPrefix, ['start']);
  const lengthIds = fieldIds(ctx.idPrefix, ['length']);
  const notifyId = `${startIds.inputId}-notify`;
  const warningsId = `${startIds.inputId}-warnings`;
  const startDescribedBy = [signature ? warningsId : null, errors.start ? startIds.errorId : null]
    .filter(Boolean)
    .join(' ');

  const apply = (nextStart: string | null, nextLength: number | null) => {
    onFieldChange('start', nextStart);
    onFieldChange('end', endOf(nextStart, nextLength));
  };

  return (
    <>
      <div data-slot="field-row" className="field-grid py-4">
        <div className="min-w-0 space-y-1 @xl:pt-2">
          <FieldLabel
            id={pageIds.labelId}
            htmlFor={pageIds.inputId}
            label={t('booking.page', 'Booking page')}
            marker="required"
            locked={false}
          />
          <p id={pageIds.descriptionId} className="text-[12.5px] leading-relaxed text-muted-foreground">
            {t('booking.pageHelp', 'The page sets the hosts, the meeting lengths and the questions.')}
          </p>
        </div>
        <div className="min-w-0 space-y-2">
          <Select
            value={pageId}
            disabled={readOnly}
            onValueChange={(next) => {
              onFieldChange('pageId', next);
              setChosen(null);
              onFieldChange('end', endOf(start, pageLengths(pageList.find((entry) => entry.id === next))[0] ?? null));
            }}
          >
            <SelectTrigger
              id={pageIds.inputId}
              className="w-full max-w-md"
              aria-labelledby={pageIds.labelId}
              aria-describedby={pageIds.descriptionId}
              aria-invalid={errors.pageId ? true : undefined}
            >
              <SelectValue
                placeholder={
                  pages.isPending ? t('common.loading', 'Loading...') : t('booking.choosePage', 'Choose a page')
                }
              />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {pageList.map((entry) => (
                <SelectItem key={String(entry.id)} value={String(entry.id)}>
                  {typeof entry.name === 'string' && entry.name ? entry.name : String(entry.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {pages.isSuccess && pageList.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('booking.noPages', 'There are no booking pages yet.')}</p>
          )}
          <FieldError id={pageIds.errorId} error={errors.pageId} />
        </div>
      </div>

      <div data-slot="field-row" className="field-grid py-4">
        <div className="min-w-0 space-y-1 @xl:pt-2">
          <FieldLabel
            id={startIds.labelId}
            htmlFor={startIds.inputId}
            label={t('booking.startLabel', 'Date and time')}
            marker="required"
            locked={false}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <DateTimeInput
            value={start}
            readOnly={readOnly || !page}
            zone={resolved.zone}
            zoneLabel={zoneLabel(resolved, t)}
            onChange={(next) => apply(next, length)}
            control={{
              id: startIds.inputId,
              'aria-labelledby': startIds.labelId,
              'aria-invalid': errors.start ? true : undefined,
              'aria-describedby': startDescribedBy || undefined,
            }}
          />
          {!page && (
            <p className="text-xs text-muted-foreground">{t('booking.pageFirst', 'Choose the booking page first.')}</p>
          )}
          {page && offered.times && (
            <OfferedTimes
              times={offered.times}
              selected={slot ? slot.start : null}
              zone={resolved.zone}
              readOnly={readOnly}
              onPick={(time) => apply(isoUtc(new Date(time)), length)}
            />
          )}
          <div role="status" data-slot="create-warnings-region">
            {signature && (
              <CreateWarnings
                id={warningsId}
                warnings={warnings}
                confirmed={data[CONFIRMED_FIELD] === signature}
                readOnly={readOnly}
                onConfirm={(confirmed) => onFieldChange(CONFIRMED_FIELD, confirmed ? signature : null)}
              />
            )}
            {unchecked && slot && slot.start >= now && !warnings.includes('overlap') && (
              <p className="text-xs text-muted-foreground" data-slot="availability-unchecked">
                {t('booking.availabilityUnchecked', "The page's availability could not be checked for this time.")}
              </p>
            )}
          </div>
          {canNotify && (
            <div className="flex items-center gap-2 pt-1" data-slot="notify-booker">
              <Checkbox
                id={notifyId}
                checked={notify}
                disabled={readOnly}
                onCheckedChange={(checked) => setNotifyChoice(checked === true)}
              />
              <Label htmlFor={notifyId} className="text-sm font-medium">
                {t('booking.notifyBooker', 'Send confirmation email to the booker')}
              </Label>
            </div>
          )}
          <FieldError id={startIds.errorId} error={errors.start} />
        </div>
      </div>

      <div data-slot="field-row" className="field-grid py-4">
        <div className="min-w-0 space-y-1 @xl:pt-2">
          <span id={lengthIds.labelId} className="text-[13.5px] font-semibold leading-snug">
            {t('booking.length', 'Length')}
          </span>
        </div>
        <div className="min-w-0 space-y-2">
          {lengths.length > 0 ? (
            <div
              role="radiogroup"
              aria-labelledby={lengthIds.labelId}
              className="inline-flex flex-wrap gap-0.5 rounded-full bg-muted p-1"
            >
              {lengths.map((ms) => (
                <button
                  key={ms}
                  type="button"
                  role="radio"
                  aria-checked={length === ms}
                  disabled={readOnly}
                  onClick={() => {
                    setChosen(ms);
                    apply(start, ms);
                  }}
                  className={
                    length === ms
                      ? 'h-7 rounded-full bg-card px-3 text-[12.5px] font-medium text-foreground shadow-tile outline-none focus-visible:ring-2 focus-visible:ring-ring'
                      : 'h-7 rounded-full px-3 text-[12.5px] font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  }
                >
                  {formatDurationUnits(ms)}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t('booking.lengthFromPage', 'Follows the lengths the booking page offers.')}
            </p>
          )}
          {end && (
            <p className="text-xs text-muted-foreground" data-slot="booking-end">
              {t('booking.endsAt', 'Ends at {{time}}.', {
                time: formatInZone(end, resolved.zone, { dateStyle: 'medium', timeStyle: 'short' }),
              })}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function OfferedTimes({
  times,
  selected,
  zone,
  readOnly,
  onPick,
}: {
  times: readonly OfferedTime[];
  selected: number | null;
  zone: string;
  readOnly: boolean;
  onPick: (start: number) => void;
}) {
  const { t } = useTranslation();
  if (times.length === 0) {
    return (
      <p className="text-xs text-muted-foreground" data-slot="offered-times-none">
        {t('booking.noOfferedTimes', 'The page offers no times on this day.')}
      </p>
    );
  }
  return (
    <div className="space-y-1.5" data-slot="offered-times">
      <p className="text-xs text-muted-foreground">{t('booking.offeredTimes', 'Times the page offers on this day:')}</p>
      <div className="flex flex-wrap gap-1.5">
        {times.map((time) => (
          <button
            key={time.start}
            type="button"
            disabled={readOnly}
            aria-pressed={selected === time.start}
            onClick={() => onPick(time.start)}
            className={
              selected === time.start
                ? 'h-7 rounded-full bg-primary px-3 text-[12.5px] font-medium text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
                : 'h-7 rounded-full bg-muted px-3 text-[12.5px] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
            }
          >
            {formatInZone(time.start, zone, { timeStyle: 'short' })}
            {time.seatsLeft !== null &&
              ` · ${t('booking.seatsLeft', '{{n}} seats left', { count: time.seatsLeft, n: formatNumber(time.seatsLeft) })}`}
          </button>
        ))}
      </div>
    </div>
  );
}

function CreateWarnings({
  id: regionId,
  warnings,
  confirmed,
  readOnly,
  onConfirm,
}: {
  id: string;
  warnings: readonly CreateWarning[];
  confirmed: boolean;
  readOnly: boolean;
  onConfirm: (confirmed: boolean) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const text: Record<CreateWarning, string> = {
    past: t('booking.warnPast', 'This time is in the past.'),
    overlap: t('booking.warnOverlap', 'Overlaps another booking.'),
    unavailable: t('booking.warnUnavailable', "Outside the page's availability."),
  };
  return (
    <div className="space-y-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning" data-slot="create-warnings">
      <ul id={regionId} className="space-y-1">
        {warnings.map((warning) => (
          <li key={warning} data-warning={warning} className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {text[warning]}
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          checked={confirmed}
          disabled={readOnly}
          onCheckedChange={(checked) => onConfirm(checked === true)}
        />
        <Label htmlFor={id} className="text-sm font-medium text-foreground">
          {t('booking.createAnyway', 'Create the booking anyway')}
        </Label>
      </div>
    </div>
  );
}

export function BookingCreateIntro({ draft }: ObjectPanelProps) {
  const { t } = useTranslation();
  const { canGet } = usePermissionCheckers();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted px-4 py-3 text-sm">
      <p className="text-muted-foreground" data-slot="create-intro">
        {draft[NOTIFY_FIELD] === false
          ? t(
              'booking.createIntroSilent',
              'The booking is confirmed right away. No confirmation email is sent to the booker.',
            )
          : t(
              'booking.createIntro',
              'The booking is confirmed right away and the booker gets the usual confirmation email.',
            )}
      </p>
      {canGet('sysAccount') && (
        <Link
          to={{ search: `?${FULL_FORM_PARAM}=${FULL_FORM_VALUE}` }}
          className="font-medium text-brand-text underline-offset-2 hover:underline"
        >
          {t('booking.fullForm', 'Show all fields')}
        </Link>
      )}
    </div>
  );
}
