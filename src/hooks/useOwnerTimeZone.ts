/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { TFunction } from 'i18next';
import { useJmapObject } from '@/data/objects';
import { usePermissionCheckers } from '@/hooks/usePermissions';
import { browserTimeZone, isValidTimeZone } from '@/lib/zonedTime';
import { useResolvedAccountId } from '@/hooks/useAccountId';

export type ZoneSource = 'object' | 'owner' | 'default' | 'browser';

export interface ResolvedZone {
  zone: string;
  source: ZoneSource;
}

const ACCOUNT = 'x:Account';
const ACCOUNT_PREFIX = 'sysAccount';
const SETTINGS = 'x:AccountSettings';
const SETTINGS_PREFIX = 'sysAccountSettings';
const SINGLETON = 'singleton';
const ACCOUNT_PROPERTIES = ['timeZone'];
const OWNER_STALE_TIME = 5 * 60_000;
const SERVER_DEFAULT_ZONE = 'UTC';

export function resolveZone(own: unknown, owner: { loaded: boolean; zone: unknown } | null): ResolvedZone {
  if (isValidTimeZone(own)) return { zone: own, source: 'object' };
  if (owner?.loaded) {
    return isValidTimeZone(owner.zone)
      ? { zone: owner.zone, source: 'owner' }
      : { zone: SERVER_DEFAULT_ZONE, source: 'default' };
  }
  return { zone: browserTimeZone(), source: 'browser' };
}

export function useOwnerTimeZone(own: unknown, ownerId: unknown, effective?: unknown): ResolvedZone {
  const { canGet } = usePermissionCheckers();
  const known = effective !== undefined;
  const needed = !known && !isValidTimeZone(own) && typeof ownerId === 'string' && ownerId !== '';
  const settingsAccount = useResolvedAccountId(SETTINGS);
  const byAccount = needed && canGet(ACCOUNT_PREFIX);
  const bySettings = needed && !byAccount && ownerId === settingsAccount && canGet(SETTINGS_PREFIX);
  const account = useJmapObject(ACCOUNT, byAccount ? (ownerId as string) : null, ACCOUNT_PROPERTIES, {
    staleTime: OWNER_STALE_TIME,
    refetchOnMount: false,
  });
  const settings = useJmapObject(SETTINGS, bySettings ? SINGLETON : null, ACCOUNT_PROPERTIES, {
    staleTime: OWNER_STALE_TIME,
    refetchOnMount: false,
  });
  const source = byAccount ? account : settings;
  if (known) return resolveZone(own, { loaded: true, zone: effective });
  const readable = byAccount || bySettings;
  return resolveZone(own, readable && source.isSuccess ? { loaded: true, zone: source.data?.timeZone } : null);
}

export function zoneLabel(resolved: ResolvedZone, t: TFunction): string {
  switch (resolved.source) {
    case 'object':
      return resolved.zone;
    case 'owner':
      return t('timeZone.owner', "{{zone}}, the owner's time zone", { zone: resolved.zone });
    case 'default':
      return t('timeZone.serverDefault', '{{zone}}, the server default, since the account has no time zone', {
        zone: resolved.zone,
      });
    case 'browser':
      return t('timeZone.browser', "{{zone}}, your browser's time zone", { zone: resolved.zone });
  }
}
