/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { BOOKING_PROPERTIES, hostActions } from '@/features/booking/model';
import { canRemind } from '@/features/polls/model';
import { remindDescription, remindNotice, remindOutcome, remindTitle } from '@/features/polls/remind';
import { lazyComponent } from '@/extensions/lazy';
import type { ItemActionDialog, ItemActionPrompt, ItemActionTarget, ItemActionVisibility } from '@/extensions/types';

const BOOKING_ROW = ['status', 'end'];

export const ITEM_ACTION_VISIBILITY: readonly ItemActionVisibility[] = [
  {
    object: 'x:Poll',
    action: { property: 'remind', value: true },
    visible: (row) => canRemind(row.status),
  },
  {
    object: 'x:Booking',
    action: { property: 'status', value: 'confirmed' },
    properties: BOOKING_ROW,
    visible: (row) => hostActions(row, Date.now()).approve,
  },
  {
    object: 'x:Booking',
    action: { property: 'status', value: 'declined' },
    properties: BOOKING_ROW,
    visible: (row) => hostActions(row, Date.now()).approve,
  },
  {
    object: 'x:Booking',
    action: { property: 'status', value: 'cancelled' },
    properties: BOOKING_ROW,
    visible: (row) => hostActions(row, Date.now()).cancel,
  },
];

export const ITEM_ACTION_DIALOGS: readonly ItemActionDialog[] = [
  {
    object: 'x:Booking',
    action: { property: 'status', value: 'confirmed' },
    properties: BOOKING_PROPERTIES,
    component: lazyComponent(
      () => import('@/features/booking/BookingApproveDialog'),
      (m) => m.BookingApproveDialog,
    ),
  },
];

const REPLY_PROPERTIES: readonly { object: string; property: string }[] = [
  { object: 'x:BookingPage', property: 'hostReply' },
];

export function itemActionIsReply(objectName: string, targets: readonly ItemActionTarget[]): boolean {
  return (
    targets.length > 0 &&
    targets.every(
      (target) =>
        'property' in target &&
        REPLY_PROPERTIES.some((entry) => entry.object === objectName && entry.property === target.property),
    )
  );
}

export const ITEM_ACTION_PROMPTS: readonly ItemActionPrompt[] = [
  {
    object: 'x:Poll',
    action: { property: 'remind', value: true },
    title: remindTitle,
    describe: remindDescription,
    outcome: remindOutcome,
    notice: remindNotice,
  },
];

function matches(target: ItemActionTarget, action: ItemActionTarget): boolean {
  if ('query' in target) return 'query' in action && action.query === target.query;
  return 'property' in action && action.property === target.property && action.value === target.value;
}

export function itemActionVisible(
  objectName: string,
  targets: readonly ItemActionTarget[],
  row: Readonly<Record<string, unknown>>,
): boolean {
  for (const entry of ITEM_ACTION_VISIBILITY) {
    if (entry.object !== objectName) continue;
    if (targets.some((target) => matches(entry.action, target)) && !entry.visible(row)) return false;
  }
  return true;
}

export function itemActionProperties(objectName: string): string[] {
  const properties = new Set<string>();
  for (const entry of ITEM_ACTION_VISIBILITY) {
    if (entry.object === objectName) for (const property of entry.properties ?? []) properties.add(property);
  }
  for (const entry of ITEM_ACTION_DIALOGS) {
    if (entry.object === objectName) for (const property of entry.properties) properties.add(property);
  }
  return [...properties];
}

export function itemActionPrompt(objectName: string, targets: readonly ItemActionTarget[]): ItemActionPrompt | null {
  return (
    ITEM_ACTION_PROMPTS.find(
      (entry) => entry.object === objectName && targets.some((target) => matches(entry.action, target)),
    ) ?? null
  );
}

export function itemActionDialog(objectName: string, targets: readonly ItemActionTarget[]): ItemActionDialog | null {
  return (
    ITEM_ACTION_DIALOGS.find(
      (entry) => entry.object === objectName && targets.some((target) => matches(entry.action, target)),
    ) ?? null
  );
}
