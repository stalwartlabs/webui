/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { MouseEvent, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type { Column, Field, Schema } from '@/types/schema';
import { isEmptyValue } from '@/lib/embeddedSchema';
import { ListCell } from './ListCell';
import { ColumnHeader, HEADER_CELL } from './ColumnHeader';
import { ListSpinner, ListTableMessage } from './ListStates';
import { itemId, type ListItem, type SortOption } from './listQuery';
import { SortControl } from './SortControl';
import { useScrollCue } from './useScrollCue';
import type { ListSort } from './listUrlState';
import type { ListSelection } from './useListSelection';

interface ListTableProps {
  caption: string;
  columns: Column[];
  fields: Record<string, Field>;
  items: ListItem[];
  schema: Schema;
  objectName: string;
  sort: ListSort | null;
  sortable: ReadonlySet<string>;
  sortOptions: readonly SortOption[];
  onSort: (field: string) => void;
  onSortChange: (sort: ListSort | null) => void;
  selection: ListSelection | null;
  rowSelectable?: (item: ListItem) => boolean;
  rowHref: (id: string) => string | null;
  rowLabel: (item: ListItem) => string;
  renderRowActions: ((item: ListItem, id: string, label: string) => ReactNode) | null;
  loading: boolean;
  busy: boolean;
}

const BODY_CELL = 'px-3.5 py-2.5 first:pl-5 last:pr-5 align-middle max-sm:p-0';

const NARROW_ROW =
  'max-sm:flex max-sm:flex-wrap max-sm:items-start max-sm:gap-x-3 max-sm:gap-y-1.5 max-sm:px-4 max-sm:py-3';

const NARROW_HEADER_ROW =
  'max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-4 max-sm:gap-y-1 max-sm:px-4 max-sm:py-2';

const NARROW_DATA_CELL =
  'max-sm:order-2 max-sm:flex max-sm:min-w-0 max-sm:basis-full max-sm:gap-3 max-sm:[overflow-wrap:anywhere] max-sm:before:w-28 max-sm:before:shrink-0 max-sm:before:text-xs max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)]';

const ROW_LINK =
  'rounded-sm font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const INTERACTIVE = 'a, button, input, label, select, textarea, [role="checkbox"], [data-row-controls]';

function isRowClick(event: MouseEvent<HTMLTableRowElement>): boolean {
  const target = event.target;
  return (
    event.button === 0 &&
    !event.defaultPrevented &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    target instanceof Element &&
    event.currentTarget.contains(target) &&
    target.closest(INTERACTIVE) === null &&
    window.getSelection()?.isCollapsed !== false
  );
}

export function ListTable({
  caption,
  columns,
  fields,
  items,
  schema,
  objectName,
  sort,
  sortable,
  sortOptions,
  onSort,
  onSortChange,
  selection,
  rowSelectable,
  rowHref,
  rowLabel,
  renderRowActions,
  loading,
  busy,
}: ListTableProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { ref: scroller, edges } = useScrollCue<HTMLDivElement>();
  const colSpan = columns.length + (selection ? 1 : 0) + (renderRowActions ? 1 : 0);
  const rows = items.flatMap((item) => {
    const id = itemId(item);
    return id ? [{ item, id }] : [];
  });
  const overflowing = edges.start || edges.end;
  const narrowHeader = selection !== null;

  return (
    <div className="relative">
      {sortOptions.length > 0 && <SortControl options={sortOptions} sort={sort} onChange={onSortChange} />}
      <div
        ref={scroller}
        className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        role={overflowing ? 'region' : undefined}
        aria-label={
          overflowing ? t('list.scrollTable', '{{caption}}, scroll sideways for more columns', { caption }) : undefined
        }
        tabIndex={overflowing ? 0 : undefined}
        data-slot="table-scroller"
      >
        <table role="table" className="w-full text-sm max-sm:block" aria-busy={busy || undefined}>
          <caption className="sr-only">{caption}</caption>
          <thead role="rowgroup" className={narrowHeader ? 'max-sm:block' : 'max-sm:hidden'}>
            <tr role="row" className={NARROW_HEADER_ROW}>
              {selection && (
                <th
                  scope="col"
                  role="columnheader"
                  className="w-10 py-2.5 pl-5 pr-2 text-left align-middle max-sm:w-auto max-sm:p-0"
                >
                  <Checkbox
                    checked={
                      selection.pageState === 'all' ? true : selection.pageState === 'some' ? 'indeterminate' : false
                    }
                    disabled={rows.length === 0}
                    onCheckedChange={selection.togglePage}
                    aria-label={t('list.selectAllOnPage', 'Select all on this page')}
                  />
                </th>
              )}
              {columns.map((col) => (
                <ColumnHeader
                  key={col.name}
                  column={col}
                  sortable={sortable.has(col.name)}
                  sort={sort}
                  onSort={onSort}
                  className="max-sm:hidden"
                />
              ))}
              {renderRowActions && (
                <th
                  scope="col"
                  role="columnheader"
                  className={cn(HEADER_CELL, 'w-12 text-right last:pr-3 max-sm:hidden')}
                >
                  <span className="sr-only">{t('list.actions', 'Actions')}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-sm:block">
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="border-t border-border px-3 py-12">
                  <ListSpinner className="flex items-center justify-center" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <ListTableMessage colSpan={colSpan}>{t('list.noResults', 'No results found')}</ListTableMessage>
            ) : (
              rows.map(({ item, id }) => {
                const label = rowLabel(item);
                const href = rowHref(id);
                const locked = rowSelectable ? !rowSelectable(item) : false;
                return (
                  <tr
                    key={id}
                    role="row"
                    data-row={id}
                    className={cn(
                      'border-t border-border transition-colors duration-150',
                      NARROW_ROW,
                      href && 'cursor-pointer',
                      selection?.isSelected(id) ? 'bg-highlight/70' : 'hover:bg-muted/55',
                    )}
                    onClick={
                      href
                        ? (event) => {
                            if (isRowClick(event)) void navigate(href);
                          }
                        : undefined
                    }
                  >
                    {selection && (
                      <td
                        role="cell"
                        data-row-controls
                        className="w-10 py-2.5 pl-5 pr-2 align-middle max-sm:order-first max-sm:w-auto max-sm:p-0 max-sm:pt-0.5"
                      >
                        <Checkbox
                          checked={selection.isSelected(id)}
                          disabled={locked || undefined}
                          title={
                            locked
                              ? t('list.rowNotManaged', 'You can view this item but not change or delete it.')
                              : undefined
                          }
                          onCheckedChange={() => selection.toggle(id)}
                          aria-label={t('list.selectNamed', 'Select {{label}}', { label })}
                        />
                      </td>
                    )}
                    {columns.map((col, index) => {
                      const value = item[col.name];
                      const content = (
                        <ListCell
                          schema={schema}
                          objectName={objectName}
                          column={col.name}
                          field={fields[col.name]}
                          value={value}
                        />
                      );
                      if (index === 0) {
                        return (
                          <th
                            key={col.name}
                            scope="row"
                            role="rowheader"
                            className={cn(BODY_CELL, 'text-left font-normal max-sm:min-w-0 max-sm:flex-1')}
                          >
                            {href ? (
                              <Link to={href} className={ROW_LINK} aria-label={isEmptyValue(value) ? label : undefined}>
                                {content}
                              </Link>
                            ) : (
                              content
                            )}
                          </th>
                        );
                      }
                      return (
                        <td
                          key={col.name}
                          role="cell"
                          data-label={col.label}
                          className={cn(BODY_CELL, NARROW_DATA_CELL)}
                        >
                          {content}
                        </td>
                      );
                    })}
                    {renderRowActions && (
                      <td
                        role="cell"
                        data-row-controls
                        className="py-1.5 pl-2 pr-3 text-right align-middle max-sm:order-1 max-sm:-my-1.5 max-sm:p-0"
                      >
                        {renderRowActions(item, id, label)}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {edges.start && (
        <div
          aria-hidden="true"
          data-slot="table-scroll-start"
          className="pointer-events-none absolute inset-y-0 start-0 w-6 bg-gradient-to-r from-card to-transparent rtl:bg-gradient-to-l"
        />
      )}
      {edges.end && (
        <div
          aria-hidden="true"
          data-slot="table-scroll-end"
          className="pointer-events-none absolute inset-y-0 end-0 w-8 bg-gradient-to-l from-card to-transparent rtl:bg-gradient-to-r"
        />
      )}
    </div>
  );
}
