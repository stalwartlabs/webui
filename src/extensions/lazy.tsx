/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { lazy, Suspense, type ComponentType, type LazyExoticComponent, type ReactElement } from 'react';
import type { PageComponent, PageProps } from '@/extensions/types';

export function lazyExport<P extends object, M>(
  load: () => Promise<M>,
  select: (module: M) => ComponentType<P>,
): LazyExoticComponent<ComponentType<P>> {
  return lazy(() => load().then((module) => ({ default: select(module) })));
}

export function lazyPage<M>(load: () => Promise<M>, select: (module: M) => ComponentType<PageProps>): PageComponent {
  return lazyExport(load, select);
}

export function lazyComponent<P extends object, M>(
  load: () => Promise<M>,
  select: (module: M) => ComponentType<P>,
): (props: P) => ReactElement {
  const Loaded = lazyExport(load, select);
  function LazyComponent(props: P) {
    return (
      <Suspense fallback={null}>
        <Loaded {...props} />
      </Suspense>
    );
  }
  return LazyComponent;
}
