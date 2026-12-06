/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

export type Rgb = readonly [number, number, number];

export interface PaletteMode {
  primary: string;
  primaryHover: string;
  primaryText: string;
  ink: string;
  tint: string;
  tintStrong: string;
}

export interface BrandPalette {
  light: PaletteMode;
  dark: PaletteMode;
}

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
export const LIGHT_BACKGROUND: Rgb = [0xf5, 0xf2, 0xec];
const LIGHT_CARD: Rgb = [0xff, 0xfd, 0xf9];
export const DARK_BACKGROUND: Rgb = [0x12, 0x12, 0x13];
const DARK_CARD: Rgb = [0x1f, 0x1f, 0x22];

const MIN_TEXT_CONTRAST = 4.5;
const SHADE_STEP = Math.fround(0.05);
const HOVER_SHADE = 0.1;
const TINT_WEIGHT = 0.12;
const TINT_STRONG_WEIGHT = 0.2;
const DARK_TINT_WEIGHT = 0.15;
const DARK_TINT_STRONG_WEIGHT = 0.25;

export const DEFAULT_PALETTE: BrandPalette = {
  light: {
    primary: '#db2d54',
    primaryHover: '#c12148',
    primaryText: '#ffffff',
    ink: '#bf1f45',
    tint: '#fbe7ea',
    tintStrong: '#f7d5db',
  },
  dark: {
    primary: '#db2d54',
    primaryHover: '#e8476b',
    primaryText: '#ffffff',
    ink: '#ff8199',
    tint: '#2f1a21',
    tintStrong: '#45212d',
  },
};

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

export function parseHex(value: unknown): Rgb | null {
  if (typeof value !== 'string') return null;
  const m = HEX.exec(value);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

export function toHex(color: Rgb): string {
  return `#${color.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function linear(channel: number): number {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function mix(a: Rgb, b: Rgb, weight: number): Rgb {
  const w = Math.fround(Math.min(1, Math.max(0, Math.fround(weight))));
  const rest = Math.fround(1 - w);
  const channel = (x: number, y: number) =>
    Math.min(255, Math.max(0, Math.round(Math.fround(Math.fround(x * w) + Math.fround(y * rest)))));
  return [channel(a[0], b[0]), channel(a[1], b[1]), channel(a[2], b[2])];
}

function textColor(color: Rgb): Rgb {
  return contrast(color, WHITE) >= contrast(color, BLACK) ? WHITE : BLACK;
}

function shadeUntil(color: Rgb, toward: Rgb, against: Rgb, ratio: number): Rgb {
  let shift = 0;
  let result = color;
  while (contrast(result, against) < ratio && shift < 1) {
    shift = Math.fround(shift + SHADE_STEP);
    result = mix(toward, color, shift);
  }
  return result;
}

function lightMode(accent: Rgb): PaletteMode {
  return {
    primary: toHex(accent),
    primaryHover: toHex(mix(BLACK, accent, HOVER_SHADE)),
    primaryText: toHex(textColor(accent)),
    ink: toHex(shadeUntil(accent, BLACK, LIGHT_CARD, MIN_TEXT_CONTRAST)),
    tint: toHex(mix(accent, LIGHT_CARD, TINT_WEIGHT)),
    tintStrong: toHex(mix(accent, LIGHT_CARD, TINT_STRONG_WEIGHT)),
  };
}

function darkMode(accent: Rgb): PaletteMode {
  return {
    primary: toHex(accent),
    primaryHover: toHex(mix(WHITE, accent, HOVER_SHADE)),
    primaryText: toHex(textColor(accent)),
    ink: toHex(shadeUntil(accent, WHITE, DARK_CARD, MIN_TEXT_CONTRAST)),
    tint: toHex(mix(accent, DARK_CARD, DARK_TINT_WEIGHT)),
    tintStrong: toHex(mix(accent, DARK_CARD, DARK_TINT_STRONG_WEIGHT)),
  };
}

export function derivePalette(accent: unknown, accentDark: unknown): BrandPalette | null {
  const light = parseHex(accent);
  const dark = parseHex(accentDark);
  if (!light && !dark) return null;
  const darkAccent = dark ?? (light ? shadeUntil(light, WHITE, DARK_BACKGROUND, MIN_TEXT_CONTRAST) : null);
  return {
    light: light ? lightMode(light) : DEFAULT_PALETTE.light,
    dark: darkAccent ? darkMode(darkAccent) : DEFAULT_PALETTE.dark,
  };
}
