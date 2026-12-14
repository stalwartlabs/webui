/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { TFunction } from 'i18next';
import { formatNumber } from '@/lib/format';
import type { JmapSetError } from '@/types/jmap';

const REMINDED_COUNT = 'remindedCount';
const TOO_SOON = 'pollReminderTooSoon';
const ALL_ANSWERED = 'pollAllAnswered';

export function remindTitle(t: TFunction): string {
  return t('poll.remindTitle', 'Send reminders?');
}

export function remindDescription(t: TFunction): string {
  return t(
    'poll.remindDescription',
    'Invitees who have not answered yet get a reminder email, unless they turned reminders off or were invited or reminded less than an hour ago.',
  );
}

export function remindedCount(updated: Readonly<Record<string, unknown>> | null): number | null {
  const count = updated?.[REMINDED_COUNT];
  return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : null;
}

export function remindedMessage(count: number | null, t: TFunction): string {
  if (count === null) return t('poll.remindSent', 'Reminders sent.');
  return t('poll.remindedCount', 'Reminded {{n}} participants.', { count, n: formatNumber(count) });
}

export function remindOutcome(updated: Readonly<Record<string, unknown>> | null, t: TFunction): string {
  return remindedMessage(remindedCount(updated), t);
}

export function remindNotice(error: JmapSetError, t: TFunction): string | null {
  switch (error.type) {
    case TOO_SOON:
      return t(
        'poll.remindTooSoon',
        'Nobody needs a reminder yet: participants were invited or reminded less than an hour ago.',
      );
    case ALL_ANSWERED:
      return t('poll.remindAllAnswered', 'Nobody needs a reminder: everyone has answered.');
    default:
      return null;
  }
}
