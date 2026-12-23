import React from 'react';
import { AppLogo } from './AppLogo';

const SIZE_CLASS = {
  sm: 'h-8 w-8',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
} as const;

export type AppBrandMarkSize = keyof typeof SIZE_CLASS;

export interface AppBrandMarkProps {
  size?: AppBrandMarkSize;
  className?: string;
  'aria-label'?: string;
  'aria-hidden'?: boolean;
}

/** Product mark in the sizes the app uses. */
export const AppBrandMark: React.FC<AppBrandMarkProps> = ({
  size = 'md',
  className = '',
  'aria-label': ariaLabel,
  'aria-hidden': ariaHidden,
}) => (
  <div
    className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
    aria-hidden={ariaHidden}
  >
    <AppLogo
      className={SIZE_CLASS[size]}
      aria-label={ariaHidden ? undefined : ariaLabel}
      aria-hidden={ariaHidden}
    />
  </div>
);
