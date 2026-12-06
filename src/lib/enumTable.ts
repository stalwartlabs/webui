/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

export function enumTableChange(
  map: Readonly<Record<string, unknown>>,
  initial: Readonly<Record<string, unknown>>,
  key: string,
  next: string,
  implicit: string | undefined,
): Record<string, unknown> {
  const copy = { ...map };
  if (next === implicit && !Object.hasOwn(initial, key)) delete copy[key];
  else copy[key] = next;
  return copy;
}
