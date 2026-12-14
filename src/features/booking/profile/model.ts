/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { isRecord } from '@/lib/embeddedSchema';

export const PROFILE_OBJECT = 'x:BookingProfile';
export const OWN_PROFILE_ID = 'singleton';

export type ProfileStatus = 'published' | 'paused' | 'unpublished';

export const LIMIT_FIELDS = ['maxBookingsPerDay', 'maxBookingsPerWeek', 'maxBookingsPerMonth'] as const;
export type LimitField = (typeof LIMIT_FIELDS)[number];

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function time(value: unknown): number | null {
  const raw = text(value);
  if (raw === null) return null;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : parsed;
}

export function isPauseActive(paused: unknown, pausedUntil: unknown, now: number): boolean {
  if (paused !== true) return false;
  const until = time(pausedUntil);
  return until === null || until > now;
}

export function profileStatus(data: Readonly<Record<string, unknown>>, now: number): ProfileStatus {
  if (data.enable !== true) return 'unpublished';
  return isPauseActive(data.paused, data.pausedUntil, now) ? 'paused' : 'published';
}

export function linkPrefix(url: unknown): string | null {
  const link = text(url);
  if (link === null) return null;
  const cut = link.lastIndexOf('/');
  return cut > 0 ? link.slice(0, cut + 1) : null;
}

export function previousSlugs(value: unknown): string[] {
  return isRecord(value) ? Object.keys(value).sort() : [];
}

export function redirectsUntil(value: unknown): Date | null {
  const until = time(value);
  return until === null ? null : new Date(until);
}
