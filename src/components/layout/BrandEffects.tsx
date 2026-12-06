/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useLayoutEffect } from 'react';
import { useBrand } from '@/data/branding';
import { brandCss } from '@/lib/brandStyle';
import { rememberBrandScheme, systemTheme, useUIStore } from '@/stores/uiStore';

const STYLE_ID = 'stalwart-brand-style';

let defaultFavicon: { href: string; type: string | null } | null = null;

function faviconLink(): HTMLLinkElement {
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  defaultFavicon ??= { href: link.getAttribute('href') ?? 'favicon.ico', type: link.getAttribute('type') };
  return link;
}

export function BrandEffects() {
  const { brand, loading } = useBrand();
  const applyDefaultScheme = useUIStore((s) => s.applyDefaultScheme);
  const css = brandCss(brand?.style ?? null);
  const favicon = brand?.icon ?? brand?.logo ?? null;
  const scheme = brand?.style?.colorScheme;

  useLayoutEffect(() => {
    let el = document.getElementById(STYLE_ID);
    if (!css) {
      el?.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = css;
  }, [css]);

  useLayoutEffect(() => {
    const link = faviconLink();
    if (favicon) {
      link.removeAttribute('type');
      link.href = favicon;
    } else if (defaultFavicon) {
      link.setAttribute('href', defaultFavicon.href);
      if (defaultFavicon.type) link.setAttribute('type', defaultFavicon.type);
    }
  }, [favicon]);

  useLayoutEffect(() => {
    const forced = scheme === 'light' || scheme === 'dark' ? scheme : null;
    applyDefaultScheme(forced ?? systemTheme());
    if (!loading) rememberBrandScheme(forced);
  }, [scheme, loading, applyDefaultScheme]);

  return null;
}
