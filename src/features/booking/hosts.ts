/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { isRecord } from '@/lib/embeddedSchema';

const ROUND_ROBIN = 'RoundRobin';
const RESOURCE = 'Resource';
const ROTATION_MIN_HOSTS = 2;

export function roundRobinWithoutRotation(data: Readonly<Record<string, unknown>>): boolean {
  if (!isRecord(data.kind) || data.kind['@type'] !== ROUND_ROBIN) return false;
  return (isRecord(data.hosts) ? Object.keys(data.hosts).length : 0) < ROTATION_MIN_HOSTS;
}

export function withoutResources(data: Readonly<Record<string, unknown>>): boolean {
  return !isRecord(data.kind) || data.kind['@type'] !== RESOURCE;
}
