/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { FieldError } from '@/components/forms/FieldRow';
import { FieldControl } from '@/components/forms/widgets/FieldControl';
import { fieldIds, useFormContext } from '@/components/forms/formContext';
import type { FieldRenderProps } from '@/components/forms/useDynamicForm';
import { profileFields } from './fields';
import { LIMIT_FIELDS, type LimitField } from './model';

function periodLabel(t: TFunction, name: LimitField): string {
  switch (name) {
    case 'maxBookingsPerDay':
      return t('booking.limitPerDay', 'per day');
    case 'maxBookingsPerWeek':
      return t('booking.limitPerWeek', 'per week');
    case 'maxBookingsPerMonth':
      return t('booking.limitPerMonth', 'per month');
  }
}

export function LimitsRow({ data, errors, readOnly, onFieldChange }: FieldRenderProps) {
  const { t } = useTranslation();
  const ctx = useFormContext();
  const fields = profileFields(ctx.schema, LIMIT_FIELDS);
  const ids = fieldIds(ctx.idPrefix, ['bookingLimits']);
  const error = LIMIT_FIELDS.map((name) => errors[name]).find((message) => !!message);

  return (
    <div data-slot="profile-limits" className="field-grid py-4">
      <div className="min-w-0 space-y-1 @xl:pt-2">
        <p id={ids.labelId} className="text-[13.5px] font-semibold leading-snug">
          {t('booking.limits', 'Booking limits')}
        </p>
        <p id={ids.descriptionId} className="text-[12.5px] leading-relaxed text-muted-foreground">
          {t('booking.limitsHelp', 'Counted across all booking pages of this profile. Leave a box empty for no limit.')}
        </p>
      </div>
      <div className="min-w-0 space-y-2">
        <div
          role="group"
          aria-labelledby={ids.labelId}
          aria-describedby={[ids.descriptionId, error ? ids.errorId : null].filter(Boolean).join(' ')}
          className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm"
        >
          <span>{t('booking.limitsLead', 'At most')}</span>
          {LIMIT_FIELDS.map((name, index) => {
            const entry = fields.get(name);
            if (!entry) return null;
            const inputId = fieldIds(ctx.idPrefix, [name]).inputId;
            return (
              <span key={name} className="inline-flex items-center gap-2">
                <span className="w-24">
                  <FieldControl
                    type={entry.field.type}
                    field={entry.field}
                    formField={entry.formField}
                    value={data[name]}
                    onChange={(next) => onFieldChange(name, next)}
                    readOnly={readOnly}
                    control={{
                      id: inputId,
                      'aria-label': entry.formField.label,
                      'aria-invalid': errors[name] ? true : undefined,
                    }}
                  />
                </span>
                <span>
                  {periodLabel(t, name)}
                  {index < LIMIT_FIELDS.length - 1 ? ',' : ''}
                </span>
              </span>
            );
          })}
        </div>
        <FieldError id={ids.errorId} error={error} />
      </div>
    </div>
  );
}
