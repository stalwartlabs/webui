/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { svgHasText } from '@/lib/imageField';
import type { WidgetProps } from '@/components/forms/widgets/types';

export function LogoTextNotice({ formField, value }: WidgetProps) {
  const { t } = useTranslation();
  const hasText = useMemo(
    () => formField.name === 'logo' && typeof value === 'string' && svgHasText(value),
    [formField.name, value],
  );
  if (!hasText) return null;
  return (
    <p data-slot="logo-text-notice" role="note" className="text-xs text-warning">
      {t(
        'brand.logoSvgText',
        'This SVG contains text, which emails cannot display. Emails show the brand name instead of this logo, or the logo without its text when no display name is set. Convert the text to outlines to use the full logo in emails.',
      )}
    </p>
  );
}
