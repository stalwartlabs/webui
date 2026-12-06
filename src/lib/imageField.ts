/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { TFunction } from 'i18next';
import { formatList, formatNumber, formatSize } from '@/lib/format';

export type ImageBackground = 'light' | 'dark';

export interface ImageRules {
  accept: readonly string[];
  square: boolean;
  minSize: number | null;
  backgrounds: readonly ImageBackground[];
  maxBytes: number | null;
}

export type ImageSource =
  { kind: 'data'; mimeType: string; bytes: number } | { kind: 'url'; url: string } | { kind: 'invalid' };

export type ImageIssue =
  | { code: 'type'; accepted: readonly string[] }
  | { code: 'tooLarge'; bytes: number; maxBytes: number }
  | { code: 'notSquare'; width: number; height: number }
  | { code: 'tooSmall'; width: number; height: number; minSize: number }
  | { code: 'badUrl' }
  | { code: 'unreadable' };

export const IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

const ICON_RULES: ImageRules = {
  accept: ['image/png'],
  square: true,
  minSize: 128,
  backgrounds: ['light'],
  maxBytes: 64 * 1024,
};

const LOGO_MAX_BYTES = 256 * 1024;

const MIME_LABELS: Readonly<Record<string, string>> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'image/webp': 'WebP',
  'image/svg+xml': 'SVG',
  'image/gif': 'GIF',
};

const DATA_HEADER = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)?((?:;[a-z0-9-]+=[^;,]*)*)(;base64)?,$/i;

export function imageRules(fieldName: string): ImageRules {
  if (fieldName === 'icon') return ICON_RULES;
  const backgrounds: readonly ImageBackground[] = fieldName.endsWith('Dark')
    ? ['dark']
    : fieldName === 'logo'
      ? ['light', 'dark']
      : ['light'];
  const maxBytes = fieldName === 'logo' || fieldName === 'logoDark' ? LOGO_MAX_BYTES : null;
  return { accept: IMAGE_TYPES, square: false, minSize: null, backgrounds, maxBytes };
}

export function imageSource(value: string): ImageSource {
  const comma = /^data:/i.test(value) ? value.indexOf(',') : -1;
  const header = comma < 0 ? null : DATA_HEADER.exec(value.slice(0, comma + 1));
  if (header) {
    const mimeType = (header[1] ?? 'text/plain').toLowerCase();
    const bytes = header[3] ? base64Bytes(value, comma + 1) : decodedLength(value.slice(comma + 1));
    return { kind: 'data', mimeType, bytes };
  }
  return isImageUrl(value) ? { kind: 'url', url: value } : { kind: 'invalid' };
}

function isSpace(code: number): boolean {
  return code === 32 || (code >= 9 && code <= 13);
}

function base64Bytes(value: string, start: number): number {
  let length = 0;
  let padding = 0;
  for (let i = start; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (isSpace(code)) continue;
    length++;
    padding = code === 61 ? padding + 1 : 0;
  }
  return Math.max(0, Math.floor((length * 3) / 4) - Math.min(padding, 2));
}

function decodedLength(payload: string): number {
  try {
    return new TextEncoder().encode(decodeURIComponent(payload)).length;
  } catch {
    return payload.length;
  }
}

export function isImageUrl(value: string): boolean {
  if (!/^https:\/\//i.test(value)) return false;
  try {
    return new URL(value).hostname !== '';
  } catch {
    return false;
  }
}

export function mimeLabel(mimeType: string): string {
  return MIME_LABELS[mimeType] ?? mimeType.replace(/^image\//, '').toUpperCase();
}

export function maxImageBytes(
  maxLength: number | undefined,
  mimeType: string,
  ruleMax: number | null = null,
): number | null {
  if (maxLength == null) return null;
  const prefix = `data:${mimeType};base64,`.length;
  const encoded = Math.max(0, Math.floor(((maxLength - prefix) * 3) / 4));
  return ruleMax == null ? encoded : Math.min(encoded, ruleMax);
}

export function fileTypeIssue(rules: ImageRules, mimeType: string): ImageIssue | null {
  return rules.accept.includes(mimeType) ? null : { code: 'type', accepted: rules.accept };
}

export function encodedLengthIssue(
  dataUri: string,
  maxLength: number | undefined,
  mimeType: string,
  ruleMax: number | null = null,
): ImageIssue | null {
  if (maxLength == null) return null;
  const source = imageSource(dataUri);
  const bytes = source.kind === 'data' ? source.bytes : dataUri.length;
  const maxBytes = maxImageBytes(maxLength, mimeType, ruleMax) ?? 0;
  if (dataUri.length <= maxLength && bytes <= maxBytes) return null;
  return { code: 'tooLarge', bytes, maxBytes };
}

export function dimensionIssue(rules: ImageRules, width: number, height: number): ImageIssue | null {
  if (!rules.square && rules.minSize == null) return null;
  if (width <= 0 || height <= 0) return { code: 'unreadable' };
  if (rules.square && width !== height) return { code: 'notSquare', width, height };
  if (rules.minSize != null && Math.min(width, height) < rules.minSize) {
    return { code: 'tooSmall', width, height, minSize: rules.minSize };
  }
  return null;
}

export function urlIssue(value: string): ImageIssue | null {
  return isImageUrl(value) ? null : { code: 'badUrl' };
}

export function imageIssueMessage(t: TFunction, issue: ImageIssue): string {
  switch (issue.code) {
    case 'type':
      return t('image.wrongType', 'Choose a {{types}} image.', {
        types: formatList(issue.accepted.map(mimeLabel), 'disjunction'),
      });
    case 'tooLarge':
      return t('image.tooLarge', 'The image is {{size}}; the limit is {{limit}}.', {
        size: formatSize(issue.bytes, { compact: true }),
        limit: formatSize(issue.maxBytes, { compact: true }),
      });
    case 'notSquare':
      return t('image.notSquare', 'The image is {{width}} × {{height}}; it must be square.', {
        width: formatNumber(issue.width),
        height: formatNumber(issue.height),
      });
    case 'tooSmall':
      return t('image.tooSmall', 'The image is {{width}} × {{height}}; it must be at least {{min}} × {{min}}.', {
        width: formatNumber(issue.width),
        height: formatNumber(issue.height),
        min: formatNumber(issue.minSize),
      });
    case 'badUrl':
      return t('image.badUrl', 'Enter an address that starts with https://.');
    case 'unreadable':
      return t('image.unreadable', 'The file could not be read as an image.');
  }
}
