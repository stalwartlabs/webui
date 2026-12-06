/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { BrandPaletteMode, BrandStyle } from '@/services/branding';

const SYSTEM_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const BRAND_FONTS: Readonly<Record<string, string>> = {
  system: SYSTEM_FONT,
  inter: `'Inter Variable', 'Inter', ${SYSTEM_FONT}`,
  plusJakartaSans: `'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', ${SYSTEM_FONT}`,
};

const HEX = /^#[0-9a-f]{6}$/i;

const PALETTE_VARS: readonly (readonly [keyof BrandPaletteMode, string])[] = [
  ['primary', '--primary'],
  ['primaryHover', '--primary-hover'],
  ['primaryText', '--primary-foreground'],
  ['ink', '--brand-text'],
  ['ink', '--ring'],
  ['ink', '--highlight-foreground'],
  ['tint', '--highlight'],
  ['tintStrong', '--highlight-strong'],
];

function paletteDeclarations(mode: BrandPaletteMode | null): string {
  if (!mode) return '';
  let css = '';
  for (const [key, variable] of PALETTE_VARS) {
    const value = mode[key];
    if (typeof value === 'string' && HEX.test(value)) css += `${variable}:${value};`;
  }
  return css;
}

export function brandFont(font: string | null | undefined): string | null {
  return font && Object.hasOwn(BRAND_FONTS, font) ? BRAND_FONTS[font] : null;
}

export function brandCss(style: BrandStyle | null): string {
  if (!style) return '';
  let light = paletteDeclarations(style.light);
  const dark = paletteDeclarations(style.dark);
  const font = brandFont(style.font);
  if (font) light += `--font-sans:${font};--font-display:${font};`;
  let css = light ? `:root{${light}}` : '';
  if (dark) css += `:root.dark{${dark}}`;
  return css;
}
