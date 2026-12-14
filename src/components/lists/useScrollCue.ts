/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect, useRef, useState } from 'react';

const EDGE_TOLERANCE_PX = 1;

export interface ScrollEdges {
  start: boolean;
  end: boolean;
}

export function hiddenEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): ScrollEdges {
  const offset = Math.abs(scrollLeft);
  return {
    start: offset > EDGE_TOLERANCE_PX,
    end: offset + clientWidth < scrollWidth - EDGE_TOLERANCE_PX,
  };
}

const NONE: ScrollEdges = { start: false, end: false };

export function useScrollCue<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState<ScrollEdges>(NONE);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const next = hiddenEdges(element.scrollLeft, element.clientWidth, element.scrollWidth);
      setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, []);

  return { ref, edges };
}
