/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface FormSectionState {
  open: Readonly<Record<string, boolean>>;
  setOpen: (key: string, open: boolean) => void;
}

export const useFormSectionStore = create<FormSectionState>()(
  persist(
    (set) => ({
      open: {},
      setOpen: (key, open) => set((state) => ({ open: { ...state.open, [key]: open } })),
    }),
    {
      name: 'stalwart-form-sections',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ open: state.open }),
    },
  ),
);
