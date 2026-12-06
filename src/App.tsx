/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { LoadingFallback } from '@/components/common/LoadingFallback';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BrandEffects } from '@/components/layout/BrandEffects';

export default function App() {
  return (
    <ErrorBoundary>
      <TooltipProvider>
        <BrandEffects />
        <Suspense fallback={<LoadingFallback fullScreen />}>
          <Outlet />
        </Suspense>
        <Toaster />
      </TooltipProvider>
    </ErrorBoundary>
  );
}
