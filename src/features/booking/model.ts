/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { recordRights, RIGHTS_PROPERTY } from '@/lib/recordRights';
import { isRecord } from '@/lib/embeddedSchema';
import { formatLocalDateValue, parseLocalDate, parseLocalTime, type LocalDate } from '@/lib/localDateTime';
import { nextSlotKey, parseSlot, slotEntries, WEEKDAYS } from '@/lib/weeklySchedule';
import { addDays, dayNumber, isoUtc, MS_PER_DAY, wallClock } from '@/lib/zonedTime';

export interface Interval {
  start: number;
  end: number;
}

export interface DateOverride {
  key: string;
  date: LocalDate;
  intervals: Interval[];
}

export interface TimeOff {
  key: string;
  start: Date;
  end: Date;
  note: string | null;
}

export function listEntries(value: unknown): [string, Record<string, unknown>][] {
  return slotEntries(value).map(([key, item]) => [key, isRecord(item) ? item : {}]);
}

export function nextListKey(value: unknown): string {
  return nextSlotKey(slotEntries(value));
}

export function parseIntervals(value: unknown): Interval[] {
  return listEntries(value).flatMap(([, item]) => {
    const start = parseLocalTime(item.start);
    const end = parseLocalTime(item.end);
    return start !== null && end !== null ? [{ start, end }] : [];
  });
}

export function parseOverrides(value: unknown): DateOverride[] {
  return listEntries(value).flatMap(([key, item]) => {
    const date = parseLocalDate(item.date);
    return date ? [{ key, date, intervals: parseIntervals(item.intervals) }] : [];
  });
}

function instant(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseTimeOff(value: unknown): TimeOff[] {
  return listEntries(value).flatMap(([key, item]) => {
    const start = instant(item.start);
    const end = instant(item.end);
    if (!start || !end) return [];
    return [{ key, start, end, note: typeof item.note === 'string' && item.note !== '' ? item.note : null }];
  });
}

export function timeOffDays(entry: TimeOff, timeZone: string): [number, number] {
  const first = dayNumber(wallClock(entry.start, timeZone).date);
  const endClock = wallClock(entry.end, timeZone);
  const last = dayNumber(endClock.date) - (endClock.minutes === 0 ? 1 : 0);
  return [first, Math.max(first, last)];
}

export function weeklyOpenDays(value: unknown): Set<number> {
  const open = new Set<number>();
  for (const [, item] of slotEntries(value)) {
    for (const day of parseSlot(item).days) open.add(WEEKDAYS.indexOf(day));
  }
  return open;
}

export function monthGrid(month: LocalDate, firstWeekday: number): LocalDate[] {
  const first: LocalDate = { year: month.year, month: month.month, day: 1 };
  const weekday = (new Date(Date.UTC(first.year, first.month - 1, 1)).getUTCDay() + 6) % 7;
  const start = addDays(first, -((weekday - firstWeekday + 7) % 7));
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function selectionInMonth(selected: LocalDate | null, month: LocalDate, firstWeekday: number): LocalDate | null {
  if (!selected) return null;
  const days = monthGrid(month, firstWeekday);
  const first = dayNumber(days[0]);
  const day = dayNumber(selected);
  return day >= first && day < first + days.length ? selected : null;
}

export function shiftMonth(month: LocalDate, delta: number): LocalDate {
  const index = month.year * 12 + month.month - 1 + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1, day: 1 };
}

export function dateKey(date: LocalDate): string {
  return formatLocalDateValue(date);
}

export const CHOICE_KINDS: ReadonlySet<string> = new Set(['singleChoice', 'multipleChoice', 'dropdown']);
export const TEXT_KINDS: ReadonlySet<string> = new Set([
  'shortText',
  'longText',
  'number',
  'phone',
  'email',
  'url',
  'address',
]);

export function questionFieldVisible(name: string, kind: string): boolean {
  if (name === 'options') return CHOICE_KINDS.has(kind);
  if (name === 'placeholder') return TEXT_KINDS.has(kind);
  return true;
}

export function reorderList(value: unknown, order: readonly string[]): Record<string, unknown> {
  const items = isRecord(value) ? value : {};
  return Object.fromEntries(order.map((key, index) => [String(index), items[key]]));
}

export function choiceList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  return isRecord(value) ? Object.keys(value).filter((key) => value[key] === true) : [];
}

export type QuestionIssue = 'label' | 'choices' | 'key' | 'duplicateKey';

function filled(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

export function questionIssues(value: unknown): Map<string, QuestionIssue[]> {
  const entries = listEntries(value);
  const keyCount = new Map<string, number>();
  for (const [, question] of entries) {
    if (filled(question.key)) keyCount.set(String(question.key), (keyCount.get(String(question.key)) ?? 0) + 1);
  }
  const issues = new Map<string, QuestionIssue[]>();
  for (const [entry, question] of entries) {
    const found: QuestionIssue[] = [];
    if (!filled(question.label)) found.push('label');
    if (!filled(question.key)) found.push('key');
    else if ((keyCount.get(String(question.key)) ?? 0) > 1) found.push('duplicateKey');
    const kind = typeof question.kind === 'string' ? question.kind : 'shortText';
    if (CHOICE_KINDS.has(kind) && choiceList(question.options).length === 0) found.push('choices');
    if (found.length > 0) issues.set(entry, found);
  }
  return issues;
}

export function nextQuestionKey(questions: readonly Record<string, unknown>[]): string {
  const used = new Set(questions.map((question) => question.key));
  let index = questions.length + 1;
  while (used.has(`q${index}`)) index += 1;
  return `q${index}`;
}

export const BOOKING = 'x:Booking';
export const BOOKING_PROPERTIES = [
  'id',
  'start',
  'end',
  'status',
  'bookerName',
  'bookerEmail',
  'guests',
  'location',
  'pageId',
  'conference',
  RIGHTS_PROPERTY,
];

export type BookingStatus =
  | 'awaitingVerification'
  | 'awaitingApproval'
  | 'confirmed'
  | 'rescheduleRequested'
  | 'declined'
  | 'cancelled'
  | 'expired';

export const BOOKING_STATUS_STYLE: Record<string, string> = {
  confirmed: 'bg-success-soft text-success',
  awaitingApproval: 'bg-warning-soft text-warning',
  awaitingVerification: 'bg-warning-soft text-warning',
  rescheduleRequested: 'bg-info-soft text-info',
  declined: 'bg-muted text-muted-foreground',
  cancelled: 'bg-muted text-muted-foreground',
  expired: 'bg-muted text-muted-foreground',
};

const HOST_CHANGEABLE: ReadonlySet<string> = new Set(['awaitingApproval', 'confirmed', 'rescheduleRequested']);

export interface BookingItem {
  id: string;
  start: Date;
  end: Date;
  status: string;
  name: string;
  email: string;
  guests: number;
  pageId: string | null;
  hostUrl: string | null;
  mayUpdate: boolean;
}

function webUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const { protocol } = new URL(value);
  return protocol === 'https:' || protocol === 'http:' ? value : null;
}

export function parseBooking(raw: Record<string, unknown>): BookingItem | null {
  const start = instant(raw.start);
  const end = instant(raw.end);
  if (typeof raw.id !== 'string' || !start || !end) return null;
  const email = typeof raw.bookerEmail === 'string' ? raw.bookerEmail : '';
  return {
    id: raw.id,
    start,
    end,
    status: typeof raw.status === 'string' ? raw.status : 'confirmed',
    name: typeof raw.bookerName === 'string' && raw.bookerName !== '' ? raw.bookerName : email,
    email,
    guests: isRecord(raw.guests) ? Object.keys(raw.guests).length : 0,
    pageId: typeof raw.pageId === 'string' ? raw.pageId : null,
    hostUrl: isRecord(raw.conference) ? webUrl(raw.conference.hostUrl) : null,
    mayUpdate: recordRights(raw).mayUpdate,
  };
}

export interface HostActions {
  approve: boolean;
  reschedule: boolean;
  askBooker: boolean;
  cancel: boolean;
}

export function canAskBooker(booking: Pick<BookingItem, 'status'>): boolean {
  return hostStatusActions(booking.status).askBooker;
}

export function hostStatusActions(status: unknown): HostActions {
  const open = typeof status === 'string' && HOST_CHANGEABLE.has(status);
  return {
    approve: open && status === 'awaitingApproval',
    reschedule: open,
    askBooker: open && status === 'confirmed',
    cancel: open,
  };
}

const NO_HOST_ACTIONS: HostActions = { approve: false, reschedule: false, askBooker: false, cancel: false };

export interface HostActionTarget {
  status?: unknown;
  end?: unknown;
}

function endTime(end: unknown): number | null {
  if (end instanceof Date) return end.getTime();
  return instant(end)?.getTime() ?? null;
}

export function hostActions(booking: HostActionTarget, now: number): HostActions {
  const end = endTime(booking.end);
  return end === null || end > now ? hostStatusActions(booking.status) : NO_HOST_ACTIONS;
}

export type AgendaRange = 'upcoming' | 'past';

export interface BookingQuery {
  filter: Record<string, unknown>;
  sort: { property: string; isAscending: boolean }[];
}

export const IN_PROGRESS_LOOKBACK_MS = MS_PER_DAY;

export function agendaQuery(range: AgendaRange, since: number): BookingQuery {
  return range === 'upcoming'
    ? {
        filter: { startIsGreaterThanOrEqual: isoUtc(new Date(since - IN_PROGRESS_LOOKBACK_MS)) },
        sort: [{ property: 'start', isAscending: true }],
      }
    : { filter: { startIsLessThan: isoUtc(new Date(since)) }, sort: [{ property: 'start', isAscending: false }] };
}

const INACTIVE_STATUSES: ReadonlySet<string> = new Set(['declined', 'cancelled', 'expired']);

export function isActiveBooking(status: string): boolean {
  return !INACTIVE_STATUSES.has(status);
}

function showsAsUpcoming(booking: BookingItem, since: number): boolean {
  return booking.end.getTime() > since && booking.start.getTime() >= since - IN_PROGRESS_LOOKBACK_MS;
}

export function inAgendaRange(range: AgendaRange, booking: BookingItem, since: number): boolean {
  const upcoming = showsAsUpcoming(booking, since);
  return range === 'upcoming' ? upcoming && isActiveBooking(booking.status) : !upcoming;
}

export function startedInProgress(bookings: readonly BookingItem[], since: number): number {
  return bookings.filter((booking) => booking.start.getTime() < since && showsAsUpcoming(booking, since)).length;
}

export function hiddenFromUpcoming(booking: BookingItem, since: number): boolean {
  return showsAsUpcoming(booking, since) && !isActiveBooking(booking.status);
}

export function rangeQuery(from: Date, until: Date): BookingQuery {
  return {
    filter: { startIsGreaterThanOrEqual: isoUtc(from), startIsLessThan: isoUtc(until) },
    sort: [{ property: 'start', isAscending: true }],
  };
}

export function groupByDay(bookings: readonly BookingItem[], timeZone: string): [LocalDate, BookingItem[]][] {
  const groups = new Map<number, [LocalDate, BookingItem[]]>();
  for (const booking of bookings) {
    const date = wallClock(booking.start, timeZone).date;
    const day = dayNumber(date);
    const group = groups.get(day);
    if (group) group[1].push(booking);
    else groups.set(day, [date, [booking]]);
  }
  return [...groups.values()];
}

const SCHEDULES_PROPERTY = 'schedules';
const OWNER_PROPERTY = 'accountId';
const RESOURCE_KIND = 'Resource';
const STATUS_PROPERTY = 'status';
const ACCEPTED_STATUS = 'accepted';

export type ScheduleKeySource =
  | { kind: 'local'; schedules: unknown }
  | { kind: 'owner'; accountId: string }
  | { kind: 'awaitingHost' }
  | { kind: 'none' };

export interface ScheduleKeyContext {
  enclosing: Readonly<Record<string, unknown>> | null;
  formValues: Readonly<Record<string, unknown>> | null;
  selfId: string | null;
  hasProperty: (property: string) => boolean;
}

function ownerSource(id: unknown): ScheduleKeySource | null {
  return typeof id === 'string' && id ? { kind: 'owner', accountId: id } : null;
}

export function scheduleKeySource({
  enclosing,
  formValues,
  selfId,
  hasProperty,
}: ScheduleKeyContext): ScheduleKeySource {
  if (hasProperty(SCHEDULES_PROPERTY)) return { kind: 'local', schedules: enclosing?.[SCHEDULES_PROPERTY] };
  if (hasProperty(OWNER_PROPERTY)) {
    const owner = ownerSource(enclosing?.[OWNER_PROPERTY]);
    if (owner?.kind !== 'owner') return { kind: 'none' };
    if (!hasProperty(STATUS_PROPERTY)) return owner;
    const status = enclosing?.[STATUS_PROPERTY];
    const pageOwner = formValues?.[OWNER_PROPERTY] ?? selfId;
    const acceptsOnSave = status == null && (owner.accountId === selfId || owner.accountId === pageOwner);
    return status === ACCEPTED_STATUS || acceptsOnSave ? owner : { kind: 'awaitingHost' };
  }
  return ownerSource(formValues?.[OWNER_PROPERTY]) ?? ownerSource(selfId) ?? { kind: 'none' };
}

export function pageOwnerId(
  formValues: Readonly<Record<string, unknown>> | null,
  selfId: string | null,
): string | null {
  const owner = formValues?.[OWNER_PROPERTY];
  return typeof owner === 'string' && owner ? owner : selfId;
}

export function scheduleNameList(value: unknown): string[] | null {
  if (Array.isArray(value)) return value.filter((name): name is string => typeof name === 'string').sort();
  return isRecord(value) ? Object.keys(value).sort() : null;
}

function namedSchedule(value: unknown): string | null {
  return isRecord(value) && typeof value.schedule === 'string' && value.schedule !== '' ? value.schedule : null;
}

function ownerHostSchedules(page: Readonly<Record<string, unknown>>, ownerId: string): (string | null)[] {
  const hosts = isRecord(page.hosts) ? Object.values(page.hosts) : [];
  if (hosts.length === 0) {
    const resourcePage = isRecord(page.kind) && page.kind['@type'] === RESOURCE_KIND;
    return page[OWNER_PROPERTY] === ownerId && !resourcePage ? [null] : [];
  }
  return hosts.filter((host) => isRecord(host) && host.accountId === ownerId).map(namedSchedule);
}

export function pagesUsingSchedule(
  pages: readonly Readonly<Record<string, unknown>>[],
  ownerId: string,
  name: string | null,
  isDefault: boolean,
): string[] {
  return pages
    .filter((page) => {
      const pageSchedule = page[OWNER_PROPERTY] === ownerId ? namedSchedule(page.availability) : null;
      return ownerHostSchedules(page, ownerId).some((hostSchedule) => {
        const effective = hostSchedule ?? pageSchedule;
        return effective === name || (effective === null && isDefault);
      });
    })
    .map((page) => (typeof page.name === 'string' && page.name !== '' ? page.name : String(page.id)));
}

export type ScheduleNamesOrigin = 'local' | 'form' | 'delegate' | 'profile' | 'none';

export function scheduleNamesOrigin(
  source: ScheduleKeySource,
  pageOwner: boolean,
  formHasNames: boolean,
  delegated: boolean,
): ScheduleNamesOrigin {
  if (source.kind === 'local') return 'local';
  if (source.kind !== 'owner') return 'none';
  if (pageOwner && formHasNames) return 'form';
  if (delegated) return 'delegate';
  return 'profile';
}

export function scheduleProfileAccount(source: ScheduleKeySource): string | null {
  return source.kind === 'owner' ? source.accountId : null;
}

export interface BookingAction {
  kind: 'approve' | 'decline' | 'cancel' | 'reschedule';
  booking: BookingItem;
}

export function sendsHostMessage(kind: BookingAction['kind'], askBooker: boolean): boolean {
  return kind === 'decline' || kind === 'cancel' || (kind === 'reschedule' && askBooker);
}

export function patchFor(
  action: BookingAction,
  message: string | null,
  start: Date | null,
  askBooker: boolean,
): Record<string, unknown> | null {
  switch (action.kind) {
    case 'approve':
      return { status: 'confirmed' };
    case 'decline':
      return { status: 'declined', hostMessage: message };
    case 'cancel':
      return { status: 'cancelled', hostMessage: message };
    case 'reschedule': {
      if (askBooker) return { status: 'rescheduleRequested', hostMessage: message };
      if (!start) return null;
      const length = action.booking.end.getTime() - action.booking.start.getTime();
      return { start: isoUtc(start), end: isoUtc(new Date(start.getTime() + length)) };
    }
  }
}

export function movesNowhere(action: BookingAction, start: Date | null, askBooker: boolean): boolean {
  return action.kind === 'reschedule' && !askBooker && start?.getTime() === action.booking.start.getTime();
}
