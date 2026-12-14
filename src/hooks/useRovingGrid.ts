/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { gridKeyTarget, textDirection } from '@/lib/gridKeys';

export interface RovingGrid<T extends HTMLElement> {
  ref: RefObject<T | null>;
  tabIndex: (index: number) => 0 | -1;
  onFocus: (index: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>, index: number) => void;
}

export function useRovingGrid<T extends HTMLElement>(
  count: number,
  columns: number,
  preferred: number,
  onPage?: (delta: number) => void,
): RovingGrid<T> {
  const ref = useRef<T>(null);
  const [active, setActive] = useState<number | null>(null);
  const current = active !== null && active < count ? active : Math.min(Math.max(preferred, 0), count - 1);
  const rows = Math.ceil(count / columns);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, index: number) => {
    if (onPage && (event.key === 'PageUp' || event.key === 'PageDown')) {
      event.preventDefault();
      onPage(event.key === 'PageUp' ? -1 : 1);
      return;
    }
    const next = gridKeyTarget(
      event.key,
      { row: Math.floor(index / columns), column: index % columns },
      rows,
      columns,
      textDirection(event.currentTarget),
    );
    if (!next) return;
    const target = next.row * columns + next.column;
    if (target >= count) return;
    event.preventDefault();
    setActive(target);
    const element = ref.current?.children[target];
    if (element instanceof HTMLElement) element.focus();
  };

  return {
    ref,
    tabIndex: (index) => (index === current ? 0 : -1),
    onFocus: setActive,
    onKeyDown,
  };
}
