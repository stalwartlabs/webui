/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

type Theme = 'light' | 'dark';

interface UIState {
  theme: Theme;
  themeChoice: Theme | null;
  cookieNotice: string | null;
  sidebarOpen: boolean;
  activeSection: string;

  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  applyDefaultScheme: (theme: Theme) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setActiveSection: (section: string) => void;
}

interface PersistedUI {
  theme?: Theme;
  cookieNotice?: string;
}

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

export function persistedUI(state: Pick<UIState, 'themeChoice' | 'cookieNotice'>): PersistedUI {
  const out: PersistedUI = {};
  if (state.themeChoice) out.theme = state.themeChoice;
  if (state.cookieNotice) out.cookieNotice = state.cookieNotice;
  return out;
}

export function mergePersistedUI<T extends UIState>(persisted: unknown, current: T): T {
  const p = typeof persisted === 'object' && persisted !== null ? (persisted as Record<string, unknown>) : {};
  const choice = isTheme(p.theme) ? p.theme : null;
  return {
    ...current,
    themeChoice: choice,
    theme: choice ?? current.theme,
    cookieNotice: typeof p.cookieNotice === 'string' ? p.cookieNotice : null,
  };
}

const BRAND_SCHEME_KEY = 'stalwart-brand-scheme';

function storedBrandScheme(): Theme | null {
  try {
    const value = localStorage.getItem(BRAND_SCHEME_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberBrandScheme(scheme: Theme | null) {
  try {
    if (scheme) localStorage.setItem(BRAND_SCHEME_KEY, scheme);
    else localStorage.removeItem(BRAND_SCHEME_KEY);
  } catch {
    return;
  }
}

export function systemTheme(): Theme {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function stateOf(entry: unknown): Record<string, unknown> {
  if (typeof entry !== 'object' || entry === null) return {};
  const state = (entry as { state?: unknown }).state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
}

export function mergeStoredUI(stored: string | null, next: string): string {
  let previous: unknown;
  try {
    previous = stored ? JSON.parse(stored) : null;
  } catch {
    previous = null;
  }
  const entry = JSON.parse(next) as Record<string, unknown>;
  const kept = stateOf(previous);
  const state = stateOf(entry);
  const merged: Record<string, unknown> = { ...kept, ...state };
  if (typeof kept.cookieNotice === 'string') merged.cookieNotice = kept.cookieNotice;
  return JSON.stringify({ ...entry, state: merged });
}

const sharedStorage: StateStorage = {
  getItem: (name) => localStorage.getItem(name),
  setItem: (name, value) => localStorage.setItem(name, mergeStoredUI(localStorage.getItem(name), value)),
  removeItem: (name) => localStorage.removeItem(name),
};

function applyThemeClass(theme: Theme) {
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      theme: storedBrandScheme() ?? systemTheme(),
      themeChoice: null,
      cookieNotice: null,
      sidebarOpen: typeof window !== 'undefined' ? (window.matchMedia?.('(min-width: 768px)').matches ?? true) : true,
      activeSection: '',

      toggleTheme: () => {
        const next = get().theme === 'light' ? 'dark' : 'light';
        applyThemeClass(next);
        set({ theme: next, themeChoice: next });
      },

      setTheme: (theme) => {
        applyThemeClass(theme);
        set({ theme, themeChoice: theme });
      },

      applyDefaultScheme: (theme) => {
        if (get().themeChoice || get().theme === theme) return;
        applyThemeClass(theme);
        set({ theme });
      },

      toggleSidebar: () => {
        set({ sidebarOpen: !get().sidebarOpen });
      },

      setSidebarOpen: (open) => {
        set({ sidebarOpen: open });
      },

      setActiveSection: (section) => {
        set({ activeSection: section });
      },
    }),
    {
      name: 'stalwart-ui',
      storage: createJSONStorage(() => sharedStorage),
      partialize: (state) => persistedUI(state),
      merge: (persisted, current) => mergePersistedUI(persisted, current),
      onRehydrateStorage: () => {
        return (state) => {
          if (state) {
            applyThemeClass(state.theme);
          }
        };
      },
    },
  ),
);
