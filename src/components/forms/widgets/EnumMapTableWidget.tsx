/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFormContext, useInPanel } from '@/components/forms/formContext';
import { getEnum } from '@/lib/schemaResolver';
import { isRecord } from '@/lib/embeddedSchema';
import { enumTableChange } from '@/lib/enumTable';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeMap } from '@/types/schema';

export function EnumMapTableWidget({ type, formField, value, onChange, readOnly, control }: WidgetProps<FieldTypeMap>) {
  const { t } = useTranslation();
  const { schema, baseline } = useFormContext();
  const inPanel = useInPanel();
  const bodyId = useId();
  const map = isRecord(value) ? value : {};
  const [initial, setInitial] = useState({ baseline, map });
  if (initial.baseline !== baseline) setInitial({ baseline, map });
  const [open, setOpen] = useState(!inPanel);
  const keys = type.keyClass.type === 'enum' ? getEnum(schema, type.keyClass.enumName) : [];
  const values = type.valueClass.type === 'enum' ? getEnum(schema, type.valueClass.enumName) : [];
  const implicit = values[0]?.name;
  const effective = (key: string) => {
    const v = map[key];
    return typeof v === 'string' ? v : (implicit ?? '');
  };
  const changed = keys.filter((k) => effective(k.name) !== implicit).length;
  const keyLabel = formField.keyLabel ?? t('field.key', 'Key...');
  const valueLabel = formField.valueLabel ?? formField.label;

  const table = (
    <table
      id={bodyId}
      hidden={!open}
      className="w-full table-fixed border-separate border-spacing-0 text-sm"
      aria-labelledby={control['aria-labelledby']}
    >
      <thead>
        <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
          <th scope="col" className="pb-1.5 pl-3 font-semibold">
            {keyLabel}
          </th>
          <th scope="col" className="pb-1.5 font-semibold">
            {valueLabel}
          </th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => {
          const current = effective(k.name);
          return (
            <tr key={k.name} data-key={k.name}>
              <th
                scope="row"
                className="w-[45%] border-t border-border py-1.5 pl-3 pr-3 text-left text-[13.5px] font-medium"
              >
                <span className="inline-flex items-center gap-2">
                  {k.label}
                  {current !== implicit && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />}
                </span>
              </th>
              <td className="min-w-0 border-t border-border py-1.5 pr-1">
                <Select
                  value={current}
                  onValueChange={(next) => onChange(enumTableChange(map, initial.map, k.name, next, implicit))}
                  disabled={readOnly}
                >
                  <SelectTrigger className="w-full min-w-0 max-w-sm" aria-label={`${valueLabel}: ${k.label}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {values.map((v) => (
                      <SelectItem key={v.name} value={v.name}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <div data-slot="enum-map-table" className={cn('rounded-xl p-1.5', inPanel ? 'bg-card shadow-tile' : 'bg-muted')}>
      {inPanel && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight
            className={cn('h-4 w-4 shrink-0 text-dim transition-transform duration-200', open && 'rotate-90')}
            aria-hidden="true"
          />
          <span className="font-semibold">
            {t('field.tableSummary', '{{changed}} of {{total}} changed', {
              changed: formatNumber(changed),
              total: formatNumber(keys.length),
            })}
          </span>
        </button>
      )}
      {table}
    </div>
  );
}
