/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

const SLUG_MAX_LENGTH = 64;
const COMBINING_MARKS = /[̀-ͯ]/g;
const NON_SLUG_RUN = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;

export function slugify(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(NON_SLUG_RUN, '-')
    .replace(EDGE_DASHES, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(EDGE_DASHES, '');
}
