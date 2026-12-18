/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import * as React from 'react';

import { cn } from '@/lib/utils';

function Input({
  className,
  type,
  variant = 'field',
  ...props
}: React.ComponentProps<'input'> & { variant?: 'field' | 'pill' }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'flex h-9 w-full px-3 py-1 text-base file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-dim focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        variant === 'field'
          ? 'field-surface rounded-lg'
          : 'rounded-full border-0 bg-muted focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
