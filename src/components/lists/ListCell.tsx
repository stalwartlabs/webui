/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { FieldValue, VariantValue } from '@/components/values/FieldValue';
import { EmptyValue } from '@/components/values/ScalarValues';
import { useDisplayName } from '@/data/objectOptions';
import { columnRenderer } from '@/extensions/listCells';
import type { Field, Schema } from '@/types/schema';
import { scalarText } from './listQuery';

interface ListCellProps {
  schema: Schema;
  objectName: string;
  column: string;
  field: Field | undefined;
  value: unknown;
}

function ReferenceCell({ schema, objectName, id }: { schema: Schema; objectName: string; id: string }) {
  const { t } = useTranslation();
  const { label, loading, error } = useDisplayName(objectName, id, schema);
  if (loading) return <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />;
  if (label || error) return <>{label ?? id}</>;
  return (
    <span className="italic text-muted-foreground" title={id} data-slot="deleted-reference">
      {t('list.deletedReference', 'Deleted')}
    </span>
  );
}

export function ListCell({ schema, objectName, column, field, value }: ListCellProps) {
  const render = columnRenderer(schema, objectName, column);
  if (render) return render({ schema, value });
  if (field?.type.type === 'objectId' && typeof value === 'string' && value) {
    return <ReferenceCell schema={schema} objectName={field.type.objectName} id={value} />;
  }
  if (field) return <FieldValue schema={schema} type={field.type} value={value} variant="compact" />;
  if (column === '@type' && typeof value === 'string' && value) {
    return <VariantValue schema={schema} objectName={objectName} value={value} />;
  }
  const text = scalarText(value);
  return text ? <>{text}</> : <EmptyValue variant="compact" />;
}
