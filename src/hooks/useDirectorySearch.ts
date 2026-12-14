/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { usePermissionCheckers } from '@/hooks/usePermissions';
import { useNoPermissionMessage } from '@/lib/objectOptions';
import type { Schema } from '@/types/schema';

const PRINCIPAL_QUERY = 'jmapPrincipalQuery';

export function useDirectorySearch(): boolean {
  return usePermissionCheckers().hasPermission(PRINCIPAL_QUERY);
}

export function useAdminPicker(schema: Schema, objectName: string): boolean {
  const { canGet } = usePermissionCheckers();
  return useNoPermissionMessage(schema, objectName) === null && canGet('sysAccount');
}

export function usePrincipalPickable(schema: Schema, objectName: string): boolean {
  const directory = useDirectorySearch();
  const adminPicker = useAdminPicker(schema, objectName);
  return directory || adminPicker;
}
