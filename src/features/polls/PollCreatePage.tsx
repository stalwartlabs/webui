/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { DynamicForm } from '@/components/forms/DynamicForm';
import { ListSpinner } from '@/components/lists/ListStates';
import { useJmapObject } from '@/data/objects';
import { useResolvedAccountId } from '@/hooks/useAccountId';
import type { PageProps } from '@/extensions/types';
import { pollDefaultValues } from './model';

const POLL = 'x:Poll';
const CALENDAR_SETTINGS = 'x:CalendarSettings';
const POLL_DEFAULTS = 'pollDefaults';
const SINGLETON = 'singleton';

export function PollCreatePage({ viewName }: PageProps) {
  const accountId = useResolvedAccountId(POLL) ?? undefined;
  const settings = useJmapObject(CALENDAR_SETTINGS, SINGLETON, [POLL_DEFAULTS], {
    accountId,
    enabled: accountId !== undefined,
  });
  if (settings.isPending && settings.fetchStatus !== 'idle') return <ListSpinner />;
  return (
    <DynamicForm
      viewName={viewName}
      objectId={null}
      accountId={accountId}
      createValues={pollDefaultValues(settings.data?.[POLL_DEFAULTS])}
    />
  );
}
