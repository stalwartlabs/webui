/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { getApiBaseUrl } from '@/services/api';
import { NetworkError } from '@/services/errors';

export interface BrandPaletteMode {
  primary: string;
  primaryHover?: string;
  primaryText?: string;
  ink?: string;
  tint?: string;
  tintStrong?: string;
}

export interface BrandStyle {
  light: BrandPaletteMode | null;
  dark: BrandPaletteMode | null;
  font: string | null;
  colorScheme: 'auto' | 'light' | 'dark' | null;
}

export interface PublicBrand {
  displayName: string | null;
  logo: string | null;
  logoDark: string | null;
  icon: string | null;
  style: BrandStyle | null;
}

const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE_PATH = '/branding/image/';
const PALETTE_KEYS = ['primaryHover', 'primaryText', 'ink', 'tint', 'tintStrong'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function imagePath(value: unknown, base: string): string | null {
  return typeof value === 'string' && value.startsWith(IMAGE_PATH) ? `${base}${value}` : null;
}

function palette(value: unknown): BrandPaletteMode | null {
  if (!isRecord(value) || typeof value.primary !== 'string' || !HEX.test(value.primary)) return null;
  const mode: BrandPaletteMode = { primary: value.primary };
  for (const key of PALETTE_KEYS) {
    const v = value[key];
    if (typeof v === 'string' && HEX.test(v)) mode[key] = v;
  }
  return mode;
}

export function parsePublicBrand(json: unknown, base: string): PublicBrand {
  const d = isRecord(json) ? json : {};
  const s = isRecord(d.style) ? d.style : null;
  const scheme = s?.colorScheme;
  return {
    displayName: text(d.displayName),
    logo: imagePath(d.logo, base),
    logoDark: imagePath(d.logoDark, base),
    icon: imagePath(d.icon, base),
    style: s
      ? {
          light: palette(s.light),
          dark: palette(s.dark),
          font: typeof s.font === 'string' ? s.font : null,
          colorScheme: scheme === 'auto' || scheme === 'light' || scheme === 'dark' ? scheme : null,
        }
      : null,
  };
}

export function brandingPath(domain: string | null): string {
  return domain ? `/branding?domain=${encodeURIComponent(domain)}` : '/branding';
}

const CACHE_KEY = 'stalwart-brand';
const CACHE_ENTRIES = 4;

let fetchedThisLoad = false;

function readCache(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeCache(domain: string | null, json: unknown) {
  const key = domain ?? '';
  const entries = Object.entries(readCache()).filter(([k]) => k !== key);
  if (json !== undefined) entries.push([key, json]);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-CACHE_ENTRIES))));
  } catch {
    return;
  }
}

export function cachedBranding(domain: string | null): PublicBrand | null {
  if (fetchedThisLoad) return null;
  const cache = readCache();
  const key = domain ?? '';
  return Object.hasOwn(cache, key) ? parsePublicBrand(cache[key], getApiBaseUrl()) : null;
}

export async function fetchBranding(domain: string | null, signal?: AbortSignal): Promise<PublicBrand | null> {
  const base = getApiBaseUrl();
  let response: Response;
  try {
    response = await fetch(`${base}${brandingPath(domain)}`, {
      credentials: 'omit',
      cache: 'no-cache',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new NetworkError(err);
  }
  fetchedThisLoad = true;
  if (!response.ok) {
    writeCache(domain, undefined);
    return null;
  }
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    writeCache(domain, undefined);
    return null;
  }
  writeCache(domain, json);
  return parsePublicBrand(json, base);
}
