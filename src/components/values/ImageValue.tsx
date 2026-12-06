/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageThumb } from '@/components/forms/widgets/ImageWidget';
import { formatNumber, formatSize } from '@/lib/format';
import { imageSource, mimeLabel } from '@/lib/imageField';
import type { ValueProps } from '@/extensions/types';

export function ImageValue({ value, variant }: ValueProps) {
  const { t } = useTranslation();
  const [size, setSize] = useState<{ src: string; width: number; height: number } | null>(null);
  const str = typeof value === 'string' ? value : '';
  const source = imageSource(str);
  if (source.kind === 'invalid') {
    return <span className="text-sm break-all text-muted-foreground">{t('image.invalid', 'Not an image')}</span>;
  }
  const dims = size && size.src === str ? `${formatNumber(size.width)} × ${formatNumber(size.height)}` : null;
  const meta =
    source.kind === 'data'
      ? [mimeLabel(source.mimeType), dims, formatSize(source.bytes, { compact: true })]
      : [t('image.remote', 'Remote image'), dims];
  return (
    <span
      className="inline-flex max-w-full items-center gap-2.5"
      title={source.kind === 'url' ? source.url : undefined}
      data-slot="image-value"
    >
      <ImageThumb
        src={str}
        background="light"
        size={variant === 'compact' ? 'compact' : 'full'}
        onLoad={(width, height) => setSize({ src: str, width, height })}
      />
      {variant === 'full' && (
        <span className="min-w-0 truncate text-xs text-muted-foreground">{meta.filter(Boolean).join(' · ')}</span>
      )}
    </span>
  );
}
