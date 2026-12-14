/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { isRecord } from '@/lib/embeddedSchema';
import {
  formatLocalDateValue,
  MINUTES_PER_DAY,
  parseLocalDate,
  parseLocalTime,
  type LocalDate,
} from '@/lib/localDateTime';
import { addDays, dayNumber, isoUtc, MS_PER_DAY, wallClock, zonedToUtc } from '@/lib/zonedTime';

export type Answer = 'yes' | 'ifNeedBe' | 'no';
export type Cell = Answer | 'stale' | 'blank';

export const POLL_RESPONSE = 'x:PollResponse';
export const POLL_RESPONSE_PROPERTIES = [
  'id',
  'name',
  'email',
  'principalId',
  'status',
  'required',
  'source',
  'votes',
  'availability',
  'availabilityRevision',
];

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const CELL_NO = 0;
const CELL_IF_NEED_BE = 1;
const CELL_YES = 2;
const CELLS_PER_BYTE = 4;
const MIN_CELL_SECONDS = 300;
const MAX_GRID_CELLS = 24_576;
const ANSWERS: ReadonlySet<string> = new Set(['yes', 'ifNeedBe', 'no']);
const OPEN_STATUSES: ReadonlySet<string> = new Set(['open', 'closed']);
const COUNTED_STATUSES: ReadonlySet<string> = new Set(['responded', 'declined']);

export type OptionTime = { kind: 'slot'; start: Date; duration: number } | { kind: 'allDay'; date: LocalDate };

export interface PollOptionView {
  key: string;
  time: OptionTime | null;
  description: string | null;
  location: string | null;
  revision: number;
}

export interface Participant {
  id: string;
  name: string;
  email: string | null;
  principalId: string | null;
  status: string;
  source: string;
  required: boolean;
  counted: boolean;
  votes: Readonly<Record<string, { answer: Answer; revision: number }>>;
  availability: string | null;
  availabilityRevision: number;
}

export interface OptionTally {
  yes: number;
  ifNeedBe: number;
  no: number;
  blank: number;
  requiredNo: number;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function optionTime(when: unknown): OptionTime | null {
  if (!isRecord(when)) return null;
  if (when['@type'] === 'AllDay') {
    const date = parseLocalDate(when.date);
    return date ? { kind: 'allDay', date } : null;
  }
  const start = typeof when.start === 'string' ? new Date(when.start) : null;
  if (!start || Number.isNaN(start.getTime())) return null;
  return { kind: 'slot', start, duration: count(when.duration) };
}

export function optionSortKey(time: OptionTime | null): number {
  if (!time) return Number.MAX_SAFE_INTEGER;
  return time.kind === 'slot' ? time.start.getTime() : dayNumber(time.date) * MS_PER_DAY;
}

export function pollOptions(kind: unknown): PollOptionView[] {
  const options = isRecord(kind) && isRecord(kind.options) ? kind.options : {};
  return Object.entries(options)
    .map(([key, raw]) => {
      const option = isRecord(raw) ? raw : {};
      return {
        key,
        time: optionTime(option.when),
        description: text(option.description),
        location: text(option.location),
        revision: count(option.revision),
      };
    })
    .sort((a, b) => optionSortKey(a.time) - optionSortKey(b.time) || a.key.localeCompare(b.key));
}

export function parseParticipant(item: Record<string, unknown>): Participant {
  const votes: Record<string, { answer: Answer; revision: number }> = {};
  if (isRecord(item.votes)) {
    for (const [key, raw] of Object.entries(item.votes)) {
      if (!isRecord(raw) || typeof raw.answer !== 'string' || !ANSWERS.has(raw.answer)) continue;
      votes[key] = { answer: raw.answer as Answer, revision: count(raw.revision) };
    }
  }
  const status = typeof item.status === 'string' ? item.status : 'invited';
  return {
    id: String(item.id),
    name: text(item.name) ?? text(item.email) ?? '',
    email: text(item.email),
    principalId: text(item.principalId),
    status,
    source: text(item.source) ?? 'invited',
    required: item.required !== false,
    counted: COUNTED_STATUSES.has(status),
    votes,
    availability: text(item.availability),
    availabilityRevision: count(item.availabilityRevision),
  };
}

export function isParticipant(
  participants: readonly Pick<Participant, 'email' | 'principalId'>[],
  email: string | null,
  principalId: string | null,
): boolean {
  const address = email?.toLowerCase() ?? null;
  return participants.some(
    (participant) =>
      (address !== null && participant.email?.toLowerCase() === address) ||
      (principalId !== null && participant.principalId === principalId),
  );
}

export function participantOrder(a: Participant, b: Participant): number {
  return Number(b.counted) - Number(a.counted) || a.name.localeCompare(b.name);
}

export function cellOf(participant: Participant, option: PollOptionView): Cell {
  if (!participant.counted) return 'blank';
  const vote = participant.votes[option.key];
  if (!vote) return participant.status === 'declined' ? 'no' : 'blank';
  return vote.revision < option.revision ? 'stale' : vote.answer;
}

export function tallyOptions(
  options: readonly PollOptionView[],
  participants: readonly Participant[],
  blankIsNo: boolean,
): Map<string, OptionTally> {
  const tallies = new Map<string, OptionTally>();
  for (const option of options) {
    const tally: OptionTally = { yes: 0, ifNeedBe: 0, no: 0, blank: 0, requiredNo: 0 };
    for (const participant of participants) {
      if (!participant.counted) continue;
      const cell = cellOf(participant, option);
      const answer = cell === 'yes' || cell === 'ifNeedBe' || cell === 'no' ? cell : blankIsNo ? 'no' : null;
      if (answer === null) tally.blank++;
      else tally[answer]++;
      if (answer === 'no' && participant.required) tally.requiredNo++;
    }
    tallies.set(option.key, tally);
  }
  return tallies;
}

function rank(tally: OptionTally): [number, number, number] {
  return [tally.requiredNo === 0 ? 1 : 0, tally.yes, tally.ifNeedBe];
}

function compareRank(a: [number, number, number], b: [number, number, number]): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function bestOptions(tallies: ReadonlyMap<string, OptionTally>): Set<string> {
  let best: [number, number, number] | null = null;
  const keys = new Set<string>();
  for (const [key, tally] of tallies) {
    if (tally.yes + tally.ifNeedBe === 0) continue;
    const current = rank(tally);
    const order = best ? compareRank(current, best) : 1;
    if (order > 0) {
      best = current;
      keys.clear();
    }
    if (order >= 0) keys.add(key);
  }
  return keys;
}

export function canFinalize(status: unknown): boolean {
  return typeof status === 'string' && OPEN_STATUSES.has(status);
}

export function canRemind(status: unknown): boolean {
  return status === 'open';
}

export function canReopen(status: unknown): boolean {
  return status === 'scheduled' || status === 'closed';
}

export type ReopenFailure = 'deadline' | 'finalizing' | 'quota' | 'transition' | 'denied' | 'other';

const REOPEN_FAILURES: Readonly<Record<string, ReopenFailure>> = {
  forbidden: 'denied',
  notFound: 'denied',
  pollDeadlinePassed: 'deadline',
  invitationLimit: 'quota',
  pollFinalizing: 'finalizing',
  pollOutcomeChanged: 'transition',
  pollNotOpen: 'transition',
};

export function reopenFailure(error: { type: string; properties?: string[] }): ReopenFailure {
  if (Object.hasOwn(REOPEN_FAILURES, error.type)) return REOPEN_FAILURES[error.type];
  if (error.properties?.includes('deadline')) return 'deadline';
  if (error.properties?.includes('status')) return 'transition';
  return 'other';
}

export function hasStarted(time: OptionTime | null, now: number, timeZone: string): boolean {
  if (!time) return true;
  if (time.kind === 'slot') return time.start.getTime() <= now;
  return zonedToUtc(time.date, 0, timeZone).getTime() <= now;
}

export interface GridLayout {
  days: LocalDate[];
  offsets: number[];
  cellSeconds: number;
  cellCount: number;
  meetingCells: number;
  meetingDuration: number;
}

export function gridLayout(grid: unknown): GridLayout | null {
  if (!isRecord(grid)) return null;
  const start = parseLocalDate(grid.startDate);
  const end = parseLocalDate(grid.endDate);
  const dayStart = parseLocalTime(grid.dayStart);
  const dayEnd = parseLocalTime(grid.dayEnd);
  const cellSeconds = Math.floor(count(grid.cellDuration) / MS_PER_SECOND);
  if (!start || !end || dayStart === null || dayEnd === null || cellSeconds < MIN_CELL_SECONDS || dayEnd <= dayStart)
    return null;
  const dayCount = dayNumber(end) - dayNumber(start) + 1;
  const perDay = Math.floor(((dayEnd - dayStart) * SECONDS_PER_MINUTE) / cellSeconds);
  if (dayCount <= 0 || perDay <= 0 || dayCount * perDay > MAX_GRID_CELLS) return null;
  const offsets = Array.from({ length: perDay }, (_, index) => dayStart * SECONDS_PER_MINUTE + index * cellSeconds);
  const days = Array.from({ length: dayCount }, (_, index) => addDays(start, index));
  const cellMs = cellSeconds * MS_PER_SECOND;
  const meeting = count(grid.meetingDuration);
  const meetingDuration = meeting > 0 ? meeting : cellMs;
  return {
    days,
    offsets,
    cellSeconds,
    cellCount: dayCount * perDay,
    meetingCells: Math.max(1, Math.ceil(meetingDuration / cellMs)),
    meetingDuration,
  };
}

export function decodeAvailability(encoded: string, cellCount: number): Uint8Array | null {
  const byteLength = Math.ceil(cellCount / CELLS_PER_BYTE);
  if (encoded.length !== Math.ceil(byteLength / 3) * 4) return null;
  let bytes: string;
  try {
    bytes = atob(encoded);
  } catch {
    return null;
  }
  if (bytes.length !== byteLength) return null;
  const cells = new Uint8Array(cellCount);
  for (let byteIndex = 0; byteIndex < byteLength; byteIndex++) {
    const byte = bytes.charCodeAt(byteIndex);
    for (let slot = 0; slot < CELLS_PER_BYTE; slot++) {
      const value = (byte >> (slot * 2)) & 3;
      const index = byteIndex * CELLS_PER_BYTE + slot;
      if (index < cellCount ? value > CELL_YES : value !== 0) return null;
      if (index < cellCount) cells[index] = value;
    }
  }
  return cells;
}

export interface GridVoter {
  id: string;
  cells: Uint8Array;
}

export interface GridTally {
  yes: Uint16Array;
  ifNeedBe: Uint16Array;
  voters: GridVoter[];
}

export function tallyGrid(layout: GridLayout, participants: readonly Participant[], revision: number): GridTally {
  const yes = new Uint16Array(layout.cellCount);
  const ifNeedBe = new Uint16Array(layout.cellCount);
  const voters: GridVoter[] = [];
  for (const participant of participants) {
    if (!participant.counted || !participant.availability || participant.availabilityRevision !== revision) continue;
    const cells = decodeAvailability(participant.availability, layout.cellCount);
    if (!cells) continue;
    voters.push({ id: participant.id, cells });
    for (let index = 0; index < cells.length; index++) {
      if (cells[index] === CELL_YES) yes[index]++;
      else if (cells[index] === CELL_IF_NEED_BE) ifNeedBe[index]++;
    }
  }
  return { yes, ifNeedBe, voters };
}

export interface GridStart {
  index: number;
  yes: number;
  ifNeedBe: number;
}

function windowFits(layout: GridLayout, index: number): boolean {
  return (index % layout.offsets.length) + layout.meetingCells <= layout.offsets.length;
}

function windowMinimum(cells: Uint8Array, index: number, length: number): number {
  let low = CELL_YES;
  for (let cell = index; cell < index + length && low > 0; cell++) low = Math.min(low, cells[cell]);
  return low;
}

export function windowScore(layout: GridLayout, tally: GridTally, index: number): GridStart | null {
  if (!windowFits(layout, index)) return null;
  const score: GridStart = { index, yes: 0, ifNeedBe: 0 };
  for (const voter of tally.voters) {
    const low = windowMinimum(voter.cells, index, layout.meetingCells);
    if (low === CELL_YES) score.yes++;
    else if (low === CELL_IF_NEED_BE) score.ifNeedBe++;
  }
  return score;
}

export function windowVoters(layout: GridLayout, tally: GridTally, index: number): string[] {
  if (!windowFits(layout, index)) return [];
  return tally.voters
    .filter((voter) => windowMinimum(voter.cells, index, layout.meetingCells) !== CELL_NO)
    .map((voter) => voter.id);
}

export function bestGridStarts(
  layout: GridLayout,
  tally: GridTally,
  limit: number,
  eligible: (index: number) => boolean,
): GridStart[] {
  const starts: GridStart[] = [];
  for (let index = 0; index < layout.cellCount; index++) {
    const score = windowScore(layout, tally, index);
    if (score && score.yes + score.ifNeedBe > 0 && eligible(index)) starts.push(score);
  }
  starts.sort((a, b) => b.yes - a.yes || b.ifNeedBe - a.ifNeedBe || a.index - b.index);
  return starts.slice(0, limit);
}

export function gridCellStart(layout: GridLayout, index: number, timeZone: string): Date {
  const perDay = layout.offsets.length;
  const offset = layout.offsets[index % perDay];
  const minute = zonedToUtc(layout.days[Math.floor(index / perDay)], Math.floor(offset / SECONDS_PER_MINUTE), timeZone);
  return new Date(minute.getTime() + (offset % SECONDS_PER_MINUTE) * MS_PER_SECOND);
}

export function wallTimeExists(date: LocalDate, minutes: number, timeZone: string): boolean {
  const wall = wallClock(zonedToUtc(date, minutes, timeZone), timeZone);
  return wall.minutes === minutes && dayNumber(wall.date) === dayNumber(date);
}

export function optionCovering(
  options: readonly PollOptionView[],
  instant: Date,
  timeZone: string,
): PollOptionView | null {
  const at = instant.getTime();
  const date = wallClock(instant, timeZone).date;
  for (const option of options) {
    const time = option.time;
    if (!time) continue;
    if (time.kind === 'slot') {
      const start = time.start.getTime();
      if (at >= start && at < start + Math.max(time.duration, 1)) return option;
    } else if (dayNumber(time.date) === dayNumber(date)) {
      return option;
    }
  }
  return null;
}

const DEFAULT_SLOT_MINUTES = 9 * 60;

export function carryWhen(previous: unknown, next: unknown, timeZone: string): unknown {
  if (!isRecord(next) || !isRecord(previous) || next['@type'] === previous['@type']) return next;
  const before = optionTime(previous);
  if (!before) return next;
  if (next['@type'] === 'AllDay' && !parseLocalDate(next.date)) {
    const date = before.kind === 'slot' ? wallClock(before.start, timeZone).date : before.date;
    return { ...next, date: formatLocalDateValue(date) };
  }
  if (next['@type'] === 'Slot' && typeof next.start !== 'string' && before.kind === 'allDay') {
    return { ...next, start: isoUtc(zonedToUtc(before.date, DEFAULT_SLOT_MINUTES, timeZone)) };
  }
  return next;
}

export function incompleteOptions(value: unknown): string[] {
  if (!isRecord(value)) return [];
  return Object.entries(value)
    .filter(([, raw]) => !isRecord(raw) || optionTime(raw.when) === null)
    .map(([key]) => key);
}

export function clockMinutes(time: OptionTime, timeZone: string): number | null {
  if (time.kind !== 'slot') return null;
  const start = wallClock(time.start, timeZone);
  const end = wallClock(new Date(time.start.getTime() + time.duration), timeZone);
  return (dayNumber(end.date) - dayNumber(start.date)) * MINUTES_PER_DAY + end.minutes - start.minutes;
}

export function gridCellExists(layout: GridLayout, index: number, timeZone: string): boolean {
  const perDay = layout.offsets.length;
  const minutes = Math.floor(layout.offsets[index % perDay] / 60);
  return wallTimeExists(layout.days[Math.floor(index / perDay)], minutes, timeZone);
}

export function gridCellMask(layout: GridLayout, timeZone: string): Uint8Array {
  const perDay = layout.offsets.length;
  const mask = new Uint8Array(layout.days.length * perDay).fill(1);
  const changed = new Set(clockChangeDays(layout, timeZone).map(dayNumber));
  layout.days.forEach((day, column) => {
    if (!changed.has(dayNumber(day))) return;
    for (let index = column * perDay; index < (column + 1) * perDay; index++) {
      if (!gridCellExists(layout, index, timeZone)) mask[index] = 0;
    }
  });
  return mask;
}

export function clockChangeDays(layout: GridLayout, timeZone: string): LocalDate[] {
  const perDay = layout.offsets.length;
  const first = Math.floor(layout.offsets[0] / 60);
  const last = Math.floor((layout.offsets[perDay - 1] + layout.cellSeconds) / 60);
  return layout.days.filter((day) => {
    const span = zonedToUtc(day, last, timeZone).getTime() - zonedToUtc(day, first, timeZone).getTime();
    return span !== (last - first) * 60_000;
  });
}

function isAllDaySpan(date: LocalDate, start: Date, duration: number): boolean {
  return start.getTime() === Date.UTC(date.year, date.month - 1, date.day) && duration === MS_PER_DAY;
}

export function finalOptionTime(outcome: Record<string, unknown> | null, chosen: OptionTime | null): OptionTime | null {
  if (!outcome) return null;
  if (typeof outcome.start === 'string') {
    const start = new Date(outcome.start);
    if (Number.isNaN(start.getTime())) return chosen;
    const duration = count(outcome.duration) || (chosen?.kind === 'slot' ? chosen.duration : 0);
    if (chosen?.kind === 'allDay' && isAllDaySpan(chosen.date, start, duration)) return chosen;
    return { kind: 'slot', start, duration };
  }
  return chosen;
}

const POLL_DEFAULT_PROPERTIES = [
  'participation',
  'voterEmail',
  'verifyEmail',
  'editPolicy',
  'allowIfNeedBe',
  'blankIsNo',
  'allowComments',
  'reminderBefore',
  'notifyVotes',
  'notifyComments',
] as const;

export function pollDefaultValues(defaults: unknown): Record<string, unknown> | undefined {
  if (!isRecord(defaults)) return undefined;
  const values: Record<string, unknown> = {};
  for (const property of POLL_DEFAULT_PROPERTIES) {
    if (property in defaults) values[property] = defaults[property];
  }
  return values;
}
