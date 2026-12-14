/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SortOption } from './listQuery';
import type { ListSort } from './listUrlState';

const DEFAULT_ORDER = '#default';

interface SortControlProps {
  options: readonly SortOption[];
  sort: ListSort | null;
  onChange: (sort: ListSort | null) => void;
}

export function SortControl({ options, sort, onChange }: SortControlProps) {
  const { t } = useTranslation();
  const labelId = useId();
  const current = sort && options.some((option) => option.field === sort.field) ? sort : null;

  return (
    <div className="flex items-center gap-2 px-4 pb-2 sm:hidden" data-slot="sort-control">
      <span id={labelId} className="shrink-0 text-xs font-semibold text-muted-foreground">
        {t('list.sortBy', 'Sort by')}
      </span>
      <Select
        value={current?.field ?? DEFAULT_ORDER}
        onValueChange={(field) => onChange(field === DEFAULT_ORDER ? null : { field, ascending: true })}
      >
        <SelectTrigger className="h-8 min-w-0 flex-1" aria-labelledby={labelId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_ORDER}>{t('list.sortDefault', 'Default order')}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.field} value={option.field}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {current && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          onClick={() => onChange({ field: current.field, ascending: !current.ascending })}
          aria-label={
            current.ascending ? t('list.sortDescending', 'Sort descending') : t('list.sortAscending', 'Sort ascending')
          }
          aria-pressed={!current.ascending}
        >
          {current.ascending ? <ArrowUp aria-hidden /> : <ArrowDown aria-hidden />}
        </Button>
      )}
    </div>
  );
}
