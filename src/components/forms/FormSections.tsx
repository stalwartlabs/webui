/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { FieldRow } from '@/components/forms/FieldRow';
import { VariantSelect } from '@/components/forms/VariantSelect';
import { EnclosingValueContext, FieldErrorsContext, FormValuesContext } from '@/components/forms/formContext';
import type { EmbeddedVariant } from '@/lib/embeddedSchema';
import { cn } from '@/lib/utils';
import type { FieldErrors, FieldValues, RenderableSection } from '@/components/forms/formLogic';
import type { FieldOverrides } from '@/components/forms/useDynamicForm';

interface VariantControl {
  variants: readonly EmbeddedVariant[];
  value: string;
  onChange: (variant: string) => void;
}

export interface SectionCollapse {
  isOpen: (key: string) => boolean;
  onToggle: (key: string) => void;
}

interface FormSectionsProps {
  sections: RenderableSection[];
  sectionId?: (key: string) => string;
  data: FieldValues;
  errors: FieldErrors;
  readOnly: boolean;
  onFieldChange: (name: string, value: unknown) => void;
  onFieldBlur?: (name: string) => void;
  variant?: VariantControl;
  renderers?: FieldOverrides['render'];
  collapse?: SectionCollapse;
}

export function FormSections({
  sections,
  sectionId,
  data,
  errors,
  readOnly,
  onFieldChange,
  onFieldBlur,
  variant,
  renderers,
  collapse,
}: FormSectionsProps) {
  return (
    <FormValuesContext value={data}>
      <FieldErrorsContext value={errors}>
        <EnclosingValueContext value={data}>
          {sections.map((section) => (
            <FormSectionCard
              key={section.key}
              id={sectionId?.(section.key)}
              title={section.title}
              sectionKey={section.key}
              collapse={collapse && section.title ? collapse : undefined}
            >
              {section.fields.map(({ formField, field }) => {
                if (!field) {
                  if (!variant) return null;
                  return (
                    <VariantSelect
                      key={formField.name}
                      label={formField.label}
                      variants={variant.variants}
                      value={variant.value}
                      onChange={variant.onChange}
                      readOnly={readOnly}
                    />
                  );
                }
                const Render = renderers && Object.hasOwn(renderers, formField.name) ? renderers[formField.name] : null;
                if (Render) {
                  return (
                    <Render
                      key={formField.name}
                      field={field}
                      formField={formField}
                      data={data}
                      errors={errors}
                      readOnly={readOnly}
                      onFieldChange={onFieldChange}
                    />
                  );
                }
                return (
                  <FieldRow
                    key={formField.name}
                    field={field}
                    formField={formField}
                    value={Object.hasOwn(data, formField.name) ? data[formField.name] : undefined}
                    onChange={(v) => onFieldChange(formField.name, v)}
                    onBlur={onFieldBlur && (() => onFieldBlur(formField.name))}
                    error={Object.hasOwn(errors, formField.name) ? errors[formField.name] : undefined}
                  />
                );
              })}
            </FormSectionCard>
          ))}
        </EnclosingValueContext>
      </FieldErrorsContext>
    </FormValuesContext>
  );
}

interface FormSectionCardProps {
  id?: string;
  title?: string;
  sectionKey?: string;
  collapse?: SectionCollapse;
  children: ReactNode;
}

export function FormSectionCard({ id, title, sectionKey, collapse, children }: FormSectionCardProps) {
  const { t } = useTranslation();
  const bodyId = useId();
  const toggleable = collapse !== undefined && sectionKey !== undefined;
  const open = !toggleable || collapse.isOpen(sectionKey);
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      data-section={sectionKey}
      data-open={toggleable ? open : undefined}
      className={cn('tile @container scroll-mt-20 px-5 outline-none sm:px-6', open ? 'pb-1.5' : 'pb-0')}
    >
      {title &&
        (toggleable ? (
          <h2 className="section-title">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => collapse.onToggle(sectionKey)}
              title={open ? t('form.collapseSection', 'Collapse section') : t('form.expandSection', 'Expand section')}
              className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 pb-4 pt-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight
                className={cn('h-4 w-4 shrink-0 text-dim transition-transform duration-200', open && 'rotate-90')}
                aria-hidden="true"
              />
              {title}
            </button>
          </h2>
        ) : (
          <h2 className="section-title pb-1 pt-5">{title}</h2>
        ))}
      <div id={bodyId} hidden={!open} className={cn('divide-y divide-border', !title && 'pt-1')}>
        {children}
      </div>
    </section>
  );
}
