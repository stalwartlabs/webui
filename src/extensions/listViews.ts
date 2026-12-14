/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { ComponentType, LazyExoticComponent } from 'react';
import { CalendarDays, ListTree } from 'lucide-react';
import { lazyExport } from '@/extensions/lazy';
import type { ListViewDefinition } from '@/extensions/types';

const BookingAgendaView = lazyExport(
  () => import('@/features/booking/BookingAgendaView'),
  (m) => m.BookingAgendaView,
);

const BookingCalendarView = lazyExport(
  () => import('@/features/booking/BookingAgendaView'),
  (m) => m.BookingCalendarView,
);

const BookingAccountPicker = lazyExport(
  () => import('@/features/booking/BookingAccountPicker'),
  (m) => m.BookingAccountPicker,
);

export const DELEGATED_ACCOUNT_PICKER: LazyExoticComponent<ComponentType> = BookingAccountPicker;

export const LIST_VIEWS: readonly ListViewDefinition[] = [
  {
    match: { object: 'x:Booking' },
    key: 'agenda',
    label: (t) => t('list.viewAgenda', 'Agenda'),
    icon: ListTree,
    component: BookingAgendaView,
  },
  {
    match: { object: 'x:Booking' },
    key: 'calendar',
    label: (t) => t('list.viewCalendar', 'Calendar'),
    icon: CalendarDays,
    component: BookingCalendarView,
  },
];

export const TABLE_VIEW = 'table';

export function listViewsFor(viewName: string, objectName: string): ListViewDefinition[] {
  const byView = LIST_VIEWS.filter((view) => 'view' in view.match && view.match.view === viewName);
  return byView.length > 0
    ? byView
    : LIST_VIEWS.filter((view) => 'object' in view.match && view.match.object === objectName);
}
