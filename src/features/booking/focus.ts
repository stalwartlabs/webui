/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

const FOCUSABLE = 'button:not([disabled]), a[href]';

export function restoreFocus(element: Element | null, bookingId: string | null): void {
  if (element instanceof HTMLElement && element.isConnected && element !== document.body) {
    element.focus();
    return;
  }
  if (!bookingId) return;
  const row = document.querySelector(`li[data-booking="${CSS.escape(bookingId)}"]`);
  const target = row?.querySelector<HTMLElement>(FOCUSABLE);
  target?.focus();
}
