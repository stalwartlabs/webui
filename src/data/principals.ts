/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { queryOptions } from '@tanstack/react-query';
import { jmapGet, jmapGetBatched, jmapQueryAndGet } from '@/services/jmap/client';

export type PrincipalKind = 'user' | 'resource' | 'any';

export interface PrincipalEntry {
  id: string;
  name: string | null;
  email: string | null;
  type: string | null;
}

const PROPERTIES = ['id', 'name', 'description', 'email', 'type'];
const SEARCH_LIMIT = 20;
const KIND_TYPES: Record<Exclude<PrincipalKind, 'any'>, readonly string[]> = {
  user: ['individual'],
  resource: ['location', 'resource'],
};

export const principalKeys = {
  search: (accountId: string, text: string, kind: PrincipalKind) =>
    ['principal', accountId, 'search', kind, text] as const,
  names: (accountId: string, ids: readonly string[]) => ['principal', accountId, 'names', ids] as const,
  name: (accountId: string, id: string) => ['principal', accountId, 'name', id] as const,
};

export function principalKind(objectName: string): PrincipalKind {
  if (objectName.endsWith('/User')) return 'user';
  if (objectName.endsWith('/Resource')) return 'resource';
  return 'any';
}

export function matchesKind(entry: PrincipalEntry, kind: PrincipalKind): boolean {
  return kind === 'any' || entry.type === null || KIND_TYPES[kind].includes(entry.type);
}

export function principalLabel(entry: PrincipalEntry): string {
  if (entry.name && entry.email && entry.name !== entry.email) return `${entry.name} <${entry.email}>`;
  return entry.name ?? entry.email ?? entry.id;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function toEntries(list: readonly Record<string, unknown>[]): PrincipalEntry[] {
  return list.flatMap((item) =>
    typeof item.id === 'string'
      ? [
          {
            id: item.id,
            name: text(item.description) ?? text(item.name),
            email: text(item.email),
            type: typeof item.type === 'string' ? item.type : null,
          },
        ]
      : [],
  );
}

export function principalSearchFilter(text: string, kind: PrincipalKind): Record<string, unknown> {
  if (kind === 'any') return { text };
  return {
    operator: 'AND',
    conditions: [{ text }, { operator: 'OR', conditions: KIND_TYPES[kind].map((type) => ({ type })) }],
  };
}

export function principalSearchQuery(accountId: string, text: string, kind: PrincipalKind) {
  return queryOptions({
    queryKey: principalKeys.search(accountId, text, kind),
    queryFn: async ({ signal }): Promise<PrincipalEntry[]> => {
      const { query, list } = await jmapQueryAndGet(
        'Principal',
        { filter: principalSearchFilter(text, kind), limit: SEARCH_LIMIT },
        PROPERTIES,
        { accountId, signal },
      );
      const byId = new Map(toEntries(list).map((entry) => [entry.id, entry]));
      return query.ids.flatMap((id) => byId.get(id) ?? []);
    },
    staleTime: 60_000,
  });
}

export function principalNamesQuery(accountId: string, ids: readonly string[]) {
  return queryOptions({
    queryKey: principalKeys.names(accountId, ids),
    queryFn: async ({ signal }): Promise<Map<string, PrincipalEntry>> => {
      const { list } = await jmapGet('Principal', [...ids], PROPERTIES, { accountId, signal });
      return new Map(toEntries(list ?? []).map((entry) => [entry.id, entry]));
    },
    staleTime: 5 * 60_000,
  });
}

interface NameBatch {
  ids: Set<string>;
  result: Promise<Map<string, PrincipalEntry>>;
}

const nameBatches = new Map<string, NameBatch>();

function batchedPrincipal(accountId: string, id: string): Promise<PrincipalEntry | null> {
  let batch = nameBatches.get(accountId);
  if (!batch) {
    const ids = new Set<string>();
    const result = new Promise<void>((resolve) => setTimeout(resolve, 0)).then(async () => {
      nameBatches.delete(accountId);
      const list = await jmapGetBatched('Principal', [...ids], PROPERTIES, { accountId });
      return new Map(toEntries(list).map((entry) => [entry.id, entry]));
    });
    batch = { ids, result };
    nameBatches.set(accountId, batch);
  }
  batch.ids.add(id);
  return batch.result.then((entries) => entries.get(id) ?? null);
}

export function principalNameQuery(accountId: string, id: string) {
  return queryOptions({
    queryKey: principalKeys.name(accountId, id),
    queryFn: () => batchedPrincipal(accountId, id),
    staleTime: 5 * 60_000,
  });
}
