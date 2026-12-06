/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

const WORD_BREAK = /[\s\-_.:/(),]+/;

export function optionMatchScore(value: string, search: string, keywords?: readonly string[]): number {
  const query = search.trim().toLowerCase();
  if (query === '') return 1;
  const haystacks = [value, ...(keywords ?? [])].map((s) => s.toLowerCase());
  if (haystacks.includes(query)) return 1;
  if (haystacks.some((s) => s.startsWith(query))) return 0.9;
  const words = haystacks.flatMap((s) => s.split(WORD_BREAK));
  let score = 0.7;
  for (const token of query.split(WORD_BREAK).filter(Boolean)) {
    if (words.some((w) => w.startsWith(token))) continue;
    if (!haystacks.some((s) => s.includes(token))) return 0;
    score = 0.4;
  }
  return score;
}
