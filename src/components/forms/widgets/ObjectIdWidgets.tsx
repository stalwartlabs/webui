/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { ObjectFieldFrame, ObjectSearchPopover } from '@/components/common/ObjectSearchPopover';
import { isUserObject, useNoOptionsMessage, useNoPermissionMessage } from '@/lib/objectOptions';
import { useObjectOptions, useDisplayName, type ObjectOption } from '@/data/objectOptions';
import { useFormContext } from '@/components/forms/formContext';
import { RemovablePill } from '@/components/forms/widgets/RemovablePill';
import type { ControlProps, WidgetProps } from '@/components/forms/widgets/types';
import { resolveList } from '@/lib/schemaResolver';
import type { FieldTypeObjectId, Schema } from '@/types/schema';

function objectSingularName(schema: Schema, objectName: string): string {
  return resolveList(schema, objectName, objectName)?.singularName ?? objectName;
}

function ObjectIdPill({
  objectName,
  id,
  list,
  onRemove,
  removeDisabled,
}: {
  objectName: string;
  id: string;
  list: { options: ObjectOption[]; loading: boolean; hasLoaded: boolean };
  onRemove?: () => void;
  removeDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const { schema } = useFormContext();
  const userObject = isUserObject(schema, objectName);
  const fromList = list.options.find((o) => o.id === id)?.label;
  const { label, loading } = useDisplayName(objectName, fromList || userObject ? null : id, schema);
  const unknown =
    userObject && !fromList && list.hasLoaded
      ? t('field.unknownObject', 'Unknown {{name}} ({{id}})', { name: objectSingularName(schema, objectName), id })
      : null;
  const display = fromList ?? label ?? unknown ?? id;
  const pending = loading || (userObject && !fromList && list.loading);
  return (
    <RemovablePill label={display} onRemove={onRemove} removeDisabled={removeDisabled}>
      {pending ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : display}
    </RemovablePill>
  );
}

export function ObjectIdWidget({
  type,
  formField,
  value,
  onChange,
  readOnly,
  control,
}: WidgetProps<FieldTypeObjectId>) {
  const { t } = useTranslation();
  const { schema, tenantId, accountId } = useFormContext();
  const id = typeof value === 'string' ? value : '';
  const noPermissionMessage = useNoPermissionMessage(schema, type.objectName);
  const list = useObjectOptions(type.objectName, schema, tenantId, accountId, !noPermissionMessage);
  const noOptionsMessage = useNoOptionsMessage(schema, type.objectName);

  const pill = id ? (
    <ObjectIdPill
      objectName={type.objectName}
      id={id}
      list={list}
      onRemove={!readOnly && type.nullable ? () => onChange(null) : undefined}
    />
  ) : null;

  if (readOnly) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {pill ?? <span className="text-sm text-dim">{formField.placeholder ?? t('field.none', 'None')}</span>}
      </div>
    );
  }

  return (
    <ObjectFieldFrame disabled={!!noPermissionMessage} single>
      {pill}
      <ObjectSearchPopover
        control={control}
        label={t('field.chooseValue', 'Choose {{name}}', { name: formField.label })}
        placeholder={id ? '' : (formField.placeholder ?? t('field.selectEllipsis', 'Select...'))}
        options={list.options}
        loading={list.loading}
        error={list.error}
        ensureLoaded={list.ensureLoaded}
        onSelect={(next) => onChange(next)}
        disabledMessage={noPermissionMessage}
        noOptionsMessage={noOptionsMessage}
      />
    </ObjectFieldFrame>
  );
}

interface ObjectIdMultiSelectProps {
  objectName: string;
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  readOnly: boolean;
  minItems?: number;
  control: ControlProps;
}

export function ObjectIdMultiSelect({
  objectName,
  label,
  items,
  onChange,
  readOnly,
  minItems,
  control,
}: ObjectIdMultiSelectProps) {
  const { t } = useTranslation();
  const { schema, tenantId, accountId } = useFormContext();
  const noPermissionMessage = useNoPermissionMessage(schema, objectName);
  const list = useObjectOptions(objectName, schema, tenantId, accountId, !noPermissionMessage);
  const available = list.options.filter((o) => !items.includes(o.id));
  const atMinimum = minItems != null && items.length <= minItems;

  const pills = items.map((id) => (
    <ObjectIdPill
      key={id}
      objectName={objectName}
      id={id}
      list={list}
      removeDisabled={atMinimum}
      onRemove={readOnly ? undefined : () => onChange(items.filter((i) => i !== id))}
    />
  ));

  if (readOnly) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {pills}
        {items.length === 0 && <span className="text-sm text-dim">{t('field.none', 'None')}</span>}
      </div>
    );
  }

  return (
    <ObjectFieldFrame disabled={!!noPermissionMessage}>
      {pills}
      <ObjectSearchPopover
        control={control}
        label={t('field.addValue', 'Add {{name}}', { name: label })}
        placeholder={items.length === 0 ? t('field.selectEllipsis', 'Select...') : ''}
        options={available}
        loading={list.loading}
        error={list.error}
        ensureLoaded={list.ensureLoaded}
        onSelect={(id) => onChange([...items, id])}
        disabledMessage={noPermissionMessage}
      />
    </ObjectFieldFrame>
  );
}
