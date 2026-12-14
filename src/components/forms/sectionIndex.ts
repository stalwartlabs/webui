/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

export const ACTIVE_SECTION_OFFSET = 96;
const READING_LINE_RATIO = 0.35;
const BOTTOM_LINE_RATIO = 0.6;

export interface SectionBox {
  id: string;
  top: number;
}

export interface ViewportState {
  height: number;
  atBottom: boolean;
  pinned: string | null;
}

export function pickActiveSection(boxes: readonly SectionBox[], viewport: ViewportState): string | undefined {
  if (viewport.pinned && boxes.some((box) => box.id === viewport.pinned)) return viewport.pinned;
  const ratio = viewport.atBottom ? BOTTOM_LINE_RATIO : READING_LINE_RATIO;
  const line = Math.max(ACTIVE_SECTION_OFFSET, viewport.height * ratio);
  let active = boxes[0]?.id;
  for (const box of boxes) {
    if (box.top <= line) active = box.id;
  }
  return active;
}
