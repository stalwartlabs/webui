/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { DynamicForm, type AfterSectionsProps } from '@/components/forms/DynamicForm';
import { BrandPreview } from '@/features/branding/BrandPreview';
import type { PageProps } from '@/extensions/types';

function BrandingPreview({ data }: AfterSectionsProps) {
  return <BrandPreview data={data} />;
}

export function BrandingPage({ viewName, objectId }: PageProps) {
  return <DynamicForm viewName={viewName} objectId={objectId} afterSections={BrandingPreview} />;
}
