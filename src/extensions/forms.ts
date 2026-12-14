/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { lazyComponent } from '@/extensions/lazy';
import { PollZoneProvider } from '@/features/polls/PollZoneProvider';
import { validateVacation } from '@/features/vacation/model';
import { validateBookingPage } from '@/features/booking/validation';
import { withoutResources } from '@/features/booking/hosts';
import { validateBookingCreate } from '@/features/booking/createWarnings';
import { formatNumber } from '@/lib/format';
import type { TFunction } from 'i18next';
import type { FormExtension, FormSurface, ObjectMatch } from '@/extensions/types';

const BrandingPreview = lazyComponent(
  () => import('@/features/branding/BrandPreview'),
  (m) => m.BrandPreview,
);

const VacationPreview = lazyComponent(
  () => import('@/features/vacation/components/VacationPreview'),
  (m) => m.VacationPreview,
);

const VacationPeriodRow = lazyComponent(
  () => import('@/features/vacation/components/PeriodRow'),
  (m) => m.PeriodRow,
);

const PollResultsPanel = lazyComponent(
  () => import('@/features/polls/PollResultsPanel'),
  (m) => m.PollResultsPanel,
);

const PollInviteesPanel = lazyComponent(
  () => import('@/features/polls/PollInviteesPanel'),
  (m) => m.PollInviteesPanel,
);

const BookingLinksPanel = lazyComponent(
  () => import('@/features/booking/BookingLinksPanel'),
  (m) => m.BookingLinksPanel,
);

const BookingWhenRow = lazyComponent(
  () => import('@/features/booking/BookingCreate'),
  (m) => m.BookingWhenRow,
);

const BookingCreateIntro = lazyComponent(
  () => import('@/features/booking/BookingCreate'),
  (m) => m.BookingCreateIntro,
);

const ProfileHeaderRow = lazyComponent(
  () => import('@/features/booking/profile/ProfileHeaderRow'),
  (m) => m.ProfileHeaderRow,
);

const ProfilePauseRow = lazyComponent(
  () => import('@/features/booking/profile/PauseRow'),
  (m) => m.PauseRow,
);

const ProfileLimitsRow = lazyComponent(
  () => import('@/features/booking/profile/LimitsRow'),
  (m) => m.LimitsRow,
);

const ProfileSchedulesRow = lazyComponent(
  () => import('@/features/booking/profile/SchedulesRow'),
  (m) => m.SchedulesRow,
);

function Omitted() {
  return null;
}

const EXISTING: readonly FormSurface[] = ['edit', 'detail'];
const NOTIFY_BOOKER = 'notifyBooker';
const BOOKING_CREATE_HIDDEN = [
  'status',
  'end',
  'hostIds',
  'resourceIds',
  'privateLink',
  'bookerPhone',
  'locale',
  'timeZone',
  'location',
  'answers',
  'hostNote',
  'hostMessage',
  'suggestedTimes',
  'emailReminders',
  'accountId',
  'pageId',
  'source',
  NOTIFY_BOOKER,
];
const OWNER_ONLY_SELF = { accountId: 'sysAccount' };
const SLUG_REDIRECTS_UNTIL = 'slugRedirectsUntil';
const PROFILE_HIDDEN = ['url', 'domainId', 'previousSlugs', 'slugChangedAt', SLUG_REDIRECTS_UNTIL];
const slugTaken = (t: TFunction) =>
  t('booking.slugTaken', 'This link name is already taken in this domain; choose another one.');
const pageSlugTaken = (t: TFunction) =>
  t('booking.pageSlugTaken', 'Another booking page of this account already uses this link name; choose another one.');
const EFFECTIVE_TIME_ZONE = 'effectiveTimeZone';
const SCHEDULE_NAMES = 'scheduleNames';

export const FORM_EXTENSIONS: readonly FormExtension[] = [
  { match: { object: 'x:Branding' }, modes: ['singleton'], after: BrandingPreview },
  {
    match: { object: 'VacationResponse' },
    modes: ['singleton'],
    after: VacationPreview,
    overrides: {
      hidden: ['toDate'],
      render: { fromDate: VacationPeriodRow },
      validate: (data, t) =>
        validateVacation(data, {
          tooLong: (limit) =>
            t('vacation.tooLong', 'Too long: the server accepts up to {{limit}} bytes.', {
              limit: formatNumber(limit),
            }),
          endBeforeStart: t('vacation.endBeforeStart', 'The end must be after the start.'),
        }),
    },
  },
  {
    match: { object: 'x:Poll' },
    modes: ['create'],
    overrides: { hidden: ['statusMessage', 'outcome'], conflicts: { slug: slugTaken } },
    provider: PollZoneProvider,
  },
  {
    match: { object: 'x:Poll' },
    modes: EXISTING,
    fetch: [EFFECTIVE_TIME_ZONE],
    overrides: { hiddenWithout: OWNER_ONLY_SELF, conflicts: { slug: slugTaken } },
    before: PollResultsPanel,
    after: PollInviteesPanel,
    panelTitles: { before: (t) => t('poll.results', 'Results'), after: (t) => t('poll.invitees', 'Invitees') },
    provider: PollZoneProvider,
  },
  {
    match: { object: 'x:PollResponse' },
    modes: ['create', ...EXISTING],
    overrides: { hidden: ['availability', 'availabilityRevision', 'organizerChange'] },
  },
  {
    match: { object: 'x:BookingPage' },
    modes: EXISTING,
    fetch: [SCHEDULE_NAMES, EFFECTIVE_TIME_ZONE],
    overrides: {
      hidden: ['url'],
      hiddenWithout: OWNER_ONLY_SELF,
      hiddenWhen: { resourceIds: withoutResources },
      conflicts: { slug: pageSlugTaken },
      validate: validateBookingPage,
    },
    before: BookingLinksPanel,
    panelTitles: { before: (t) => t('booking.links', 'Shareable links') },
  },
  {
    match: { object: 'x:BookingPage' },
    modes: ['create'],
    createdLinks: ['url'],
    overrides: {
      hiddenWhen: { resourceIds: withoutResources },
      conflicts: { slug: pageSlugTaken },
      validate: validateBookingPage,
    },
  },
  {
    match: { object: 'x:Booking' },
    modes: ['create'],
    skippable: true,
    overrides: { hidden: BOOKING_CREATE_HIDDEN, render: { start: BookingWhenRow }, validate: validateBookingCreate },
    before: BookingCreateIntro,
  },
  { match: { object: 'x:Booking' }, modes: EXISTING, overrides: { hidden: [NOTIFY_BOOKER] } },
  {
    match: { object: 'x:BookingProfile' },
    modes: ['singleton'],
    fetch: [SLUG_REDIRECTS_UNTIL],
    overrides: {
      hidden: PROFILE_HIDDEN,
      render: {
        slug: ProfileHeaderRow,
        enable: Omitted,
        paused: ProfilePauseRow,
        pausedUntil: Omitted,
        pauseMessage: Omitted,
        maxBookingsPerDay: ProfileLimitsRow,
        maxBookingsPerWeek: Omitted,
        maxBookingsPerMonth: Omitted,
        schedules: ProfileSchedulesRow,
        defaultSchedule: Omitted,
      },
      conflicts: { slug: slugTaken },
    },
  },
];

function matches(match: ObjectMatch, viewName: string, objectName: string): boolean {
  return 'view' in match ? match.view === viewName : match.object === objectName;
}

export function resolveFormExtension(
  viewName: string,
  objectName: string | undefined,
  surface: FormSurface,
): FormExtension | null {
  if (!objectName) return null;
  let byObject: FormExtension | null = null;
  for (const extension of FORM_EXTENSIONS) {
    if (!extension.modes.includes(surface) || !matches(extension.match, viewName, objectName)) continue;
    if ('view' in extension.match) return extension;
    byObject ??= extension;
  }
  return byObject;
}
