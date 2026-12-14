/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { hasErrorsWithin, type FieldErrors, type RenderableSection } from '@/components/forms/formLogic';

export const COLLAPSE_MIN_SECTIONS = 7;

export function sectionStoreKey(viewName: string, section: RenderableSection): string {
  return `${viewName}\u0000${section.title ?? section.key}`;
}

export function collapsibleSections(sections: readonly RenderableSection[]): boolean {
  return sections.filter((section) => section.title).length >= COLLAPSE_MIN_SECTIONS;
}

export function errorSection(sections: readonly RenderableSection[], errors: FieldErrors): string | null {
  for (const section of sections) {
    if (
      section.fields.some(
        ({ formField }) => Object.hasOwn(errors, formField.name) || hasErrorsWithin(errors, [formField.name]),
      )
    ) {
      return section.key;
    }
  }
  return null;
}

export function sectionOpenByDefault(sections: readonly RenderableSection[], key: string): boolean {
  return sections.find((section) => section.title)?.key === key;
}
