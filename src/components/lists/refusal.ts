/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { createContext, use, useEffect } from 'react';
import { JmapMethodError } from '@/services/errors';

const REFUSALS: ReadonlySet<string> = new Set(['forbidden', 'accountNotFound', 'accountNotSupportedByMethod']);

export const RefusalReporter = createContext<((refused: boolean) => void) | null>(null);

export function isRefusal(error: unknown): boolean {
  return error instanceof JmapMethodError && REFUSALS.has(error.type);
}

export function useReportRefusal(refused: boolean) {
  const report = use(RefusalReporter);
  useEffect(() => {
    if (!report) return;
    report(refused);
    return () => report(false);
  }, [report, refused]);
}
