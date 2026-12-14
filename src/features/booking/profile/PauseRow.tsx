/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { FieldRow } from '@/components/forms/FieldRow';
import { fieldIds, useFormContext } from '@/components/forms/formContext';
import type { FieldRenderProps } from '@/components/forms/useDynamicForm';
import { profileFields } from './fields';

const PAUSE_DETAILS = ['pausedUntil', 'pauseMessage'] as const;

export function PauseRow({ field, formField, data, errors, readOnly, onFieldChange }: FieldRenderProps) {
  const ctx = useFormContext();
  const ids = fieldIds(ctx.idPrefix, [formField.name]);
  const details = profileFields(ctx.schema, PAUSE_DETAILS);
  const paused = data[formField.name] === true;

  return (
    <div data-slot="profile-pause" className="py-4">
      <div className="flex items-start gap-3">
        <Switch
          id={ids.inputId}
          checked={paused}
          onCheckedChange={(checked) => onFieldChange(formField.name, checked)}
          disabled={readOnly}
          aria-describedby={ids.descriptionId}
          className="mt-0.5"
        />
        <div className="min-w-0 space-y-1">
          <Label id={ids.labelId} htmlFor={ids.inputId} className="text-[13.5px] font-semibold leading-snug">
            {formField.label}
          </Label>
          <p id={ids.descriptionId} className="text-[12.5px] leading-relaxed text-muted-foreground">
            {field.description}
          </p>
        </div>
      </div>
      {paused && (
        <div className="mt-3 divide-y divide-border rounded-xl bg-muted px-4" data-slot="profile-pause-details">
          {PAUSE_DETAILS.map((name) => {
            const detail = details.get(name);
            return detail ? (
              <FieldRow
                key={name}
                field={detail.field}
                formField={detail.formField}
                value={data[name]}
                onChange={(next) => onFieldChange(name, next)}
                error={errors[name]}
                readOnly={readOnly}
              />
            ) : null;
          })}
        </div>
      )}
    </div>
  );
}
