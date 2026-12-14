/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { SECRET_MASK } from '@/lib/jmapUtils';
import { isRecord } from '@/lib/embeddedSchema';

export function isOtpAuthValid(data: unknown): boolean {
  if (!isRecord(data)) return true;
  for (const key of Object.keys(data)) {
    if (!isOtpAuthValid(data[key])) return false;
  }
  if (!('otpUrl' in data) || !('otpCode' in data)) return true;
  if (data.otpUrl == null || data.otpUrl === '') return true;
  return !(data.otpCode == null || data.otpCode === '' || data.otpCode === SECRET_MASK);
}
