/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { EmbeddedObjectEditor } from '@/components/forms/widgets/EmbeddedObjectWidget';
import { BrandPreview } from '@/features/branding/BrandPreview';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeObject } from '@/types/schema';

export function ManagedBrandWidget({ type, value, onChange, readOnly, control }: WidgetProps<FieldTypeObject>) {
  return (
    <>
      <EmbeddedObjectEditor
        objectName={type.objectName}
        control={control}
        value={value}
        onChange={onChange}
        readOnly={readOnly}
      />
      <BrandPreview draft={value} />
    </>
  );
}
