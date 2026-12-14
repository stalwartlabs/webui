/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { isEmailAddress } from '@/lib/setEntries';

export const LOGIN_HINT_PARAM = 'login_hint';
const MAX_LOGIN_HINT = 254;

export function parseLoginHint(value: string | null): string {
  const hint = value?.trim() ?? '';
  return hint.length <= MAX_LOGIN_HINT && isEmailAddress(hint) ? hint : '';
}
