/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { lazy, Suspense, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronUp, Eye } from 'lucide-react';

const BrandPreviewPanel = lazy(() =>
  import('@/features/branding/BrandPreviewPanel').then((m) => ({ default: m.BrandPreviewPanel })),
);

export function BrandPreview({ draft: data }: { draft: unknown }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const pill = useRef<HTMLButtonElement>(null);
  const close = () => {
    flushSync(() => setOpen(false));
    pill.current?.focus();
  };
  return (
    <div
      data-slot="brand-preview"
      className="pointer-events-none fixed bottom-24 right-4 z-30 flex max-h-[calc(100dvh-8rem)] max-w-[calc(100vw-2rem)] flex-col items-end md:right-6"
    >
      {open ? (
        <Suspense fallback={null}>
          <BrandPreviewPanel data={data} onClose={close} />
        </Suspense>
      ) : (
        <button
          ref={pill}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          className="pointer-events-auto flex items-center gap-2 rounded-full bg-card py-2 pl-3 pr-4 text-sm font-semibold shadow-lift outline-none ring-1 ring-border transition-shadow hover:shadow-pop focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Eye className="h-4 w-4 text-brand-text" aria-hidden="true" />
          {t('brand.preview', 'Preview')}
          <ChevronUp className="h-4 w-4 text-dim" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
