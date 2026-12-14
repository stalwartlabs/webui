/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { createContext, useContext } from 'react';
import { useFormValues } from '@/components/forms/formContext';
import { useJmapList } from '@/data/objects';
import { isRecord } from '@/lib/embeddedSchema';
import { useAuthStore } from '@/stores/authStore';
import { POLL_RESPONSE, POLL_RESPONSE_PROPERTIES } from './model';

export interface PollForm {
  pollId: string | null;
  accountId?: string;
}

export const PollFormContext = createContext<PollForm>({ pollId: null });

export function usePollForm(): PollForm {
  return useContext(PollFormContext);
}

export function usePollOutcome(): Record<string, unknown> | null {
  const outcome = useFormValues()?.outcome;
  return isRecord(outcome) ? outcome : null;
}

export function usePollResponses(pollId: string | null, accountId?: string) {
  const limit = useAuthStore((s) => s.maxObjectsInGet);
  return useJmapList(
    pollId ? POLL_RESPONSE : null,
    { filter: { pollId }, limit, calculateTotal: true, properties: POLL_RESPONSE_PROPERTIES },
    { accountId },
  );
}
