/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { MAIL_RULE_OBJECT } from './model';
import { useResolvedAccountId } from '@/hooks/useAccountId';

export function useRuleAccountId(): string | null {
  return useResolvedAccountId(MAIL_RULE_OBJECT);
}
