/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { queryOptions } from '@tanstack/react-query';
import { jmapGet } from '@/services/jmap/client';
import { scheduleNameList } from './model';

const BOOKING_PROFILE = 'x:BookingProfile';
const SCHEDULE_NAMES = 'scheduleNames';

export function ownerScheduleNamesQuery(owner: string) {
  return queryOptions({
    queryKey: ['jmap', BOOKING_PROFILE, SCHEDULE_NAMES, owner] as const,
    queryFn: async ({ signal }) => {
      const { list } = await jmapGet(BOOKING_PROFILE, null, ['id', SCHEDULE_NAMES], { accountId: owner, signal });
      return list.length > 0 ? scheduleNameList(list[0][SCHEDULE_NAMES]) : null;
    },
  });
}
