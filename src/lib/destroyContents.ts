/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import i18n from '@/i18n';

export function destroyContentsNotice(objectName: string): string | null {
  switch (objectName) {
    case 'Mailbox':
      return i18n.t('destroyContents.Mailbox', 'Every message in it is deleted too.');
    case 'Calendar':
      return i18n.t('destroyContents.Calendar', 'Every event in it is deleted too.');
    case 'AddressBook':
      return i18n.t('destroyContents.AddressBook', 'Every contact in it is deleted too.');
    default:
      return null;
  }
}

export function withDestroyContentsNotice(description: string, objectName: string): string {
  const notice = destroyContentsNotice(objectName);
  return notice ? `${description} ${notice}` : description;
}
