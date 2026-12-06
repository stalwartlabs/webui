/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { DEFAULT_PALETTE, derivePalette, type BrandPalette } from '@/lib/brandPalette';
import { BRAND_FONTS, brandFont } from '@/lib/brandStyle';
import { isImageUrl } from '@/lib/imageField';
import { isRecord } from '@/lib/embeddedSchema';
import { jmapMapToArray } from '@/lib/jmapUtils';
import { getEnumVariant } from '@/lib/schemaResolver';
import type { Schema } from '@/types/schema';

export type BrandScheme = 'light' | 'dark';

export interface BrandLink {
  label: string;
  url: string;
}

export interface BrandPreviewModel {
  displayName: string | null;
  logo: string | null;
  logoDark: string | null;
  icon: string | null;
  palette: BrandPalette;
  fontFamily: string;
  radius: string;
  controlRadius: string;
  colorScheme: 'auto' | BrandScheme;
  footerText: string | null;
  links: BrandLink[];
  hidePoweredBy: boolean;
}

export const BRAND_CORNERS: Readonly<Record<string, readonly [string, string]>> = {
  rounded: ['0.75rem', '0.75rem'],
  sharp: ['0.25rem', '0.25rem'],
  pill: ['0.75rem', '9999px'],
};

const SAFE_LINK = /^(https?:|mailto:)/i;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function image(value: unknown): string | null {
  const v = text(value);
  if (!v) return null;
  return v.startsWith('data:image/') || isImageUrl(v) ? v : null;
}

export function brandLinks(schema: Schema, value: unknown): BrandLink[] {
  const links: BrandLink[] = [];
  for (const item of jmapMapToArray<unknown>(value)) {
    if (!isRecord(item)) continue;
    const url = text(item.url);
    if (!url || !SAFE_LINK.test(url)) continue;
    const kind = typeof item.kind === 'string' ? item.kind : 'other';
    const label = text(item.label) ?? getEnumVariant(schema, 'PublicLinkKind', kind)?.label ?? url;
    links.push({ label, url });
  }
  return links;
}

export function brandPreviewModel(schema: Schema, data: unknown): BrandPreviewModel {
  const d = isRecord(data) ? data : {};
  const corners =
    typeof d.corners === 'string' && Object.hasOwn(BRAND_CORNERS, d.corners)
      ? BRAND_CORNERS[d.corners]
      : BRAND_CORNERS.rounded;
  const scheme = d.colorScheme === 'light' || d.colorScheme === 'dark' ? d.colorScheme : 'auto';
  return {
    displayName: text(d.displayName),
    logo: image(d.logo),
    logoDark: image(d.logoDark),
    icon: image(d.icon),
    palette: derivePalette(d.accentColor, d.accentColorDark) ?? DEFAULT_PALETTE,
    fontFamily: brandFont(typeof d.font === 'string' ? d.font : null) ?? BRAND_FONTS.inter,
    radius: corners[0],
    controlRadius: corners[1],
    colorScheme: scheme,
    footerText: text(d.footerText),
    links: brandLinks(schema, d.links),
    hidePoweredBy: d.hidePoweredBy === true,
  };
}

export function brandLogoFor(model: BrandPreviewModel, scheme: BrandScheme): string | null {
  return scheme === 'dark' ? (model.logoDark ?? model.logo) : model.logo;
}
