import { buildAssetUrl, resolveSiteOrigin } from './deploymentConfig';

/** Canonical product branding tokens (PWA, UI, metadata). */
export const BRAND_APP_NAME = 'AI Research Orchestrator';
export const BRAND_SHORT_NAME = 'AI Research';
export const BRAND_THEME_COLOR = '#070b12';
export const BRAND_BACKGROUND_COLOR = '#070b12';

/** Colors of the microscope mark in `public/icons/app-icon.svg`. */
export const BRAND_MARK_COLORS = {
  tile: BRAND_BACKGROUND_COLOR,
  stand: '#e8eef7',
  accent: '#2dd4bf',
} as const;

/** Relative paths from site root (GitHub Pages base path included in manifest). */
export const BRAND_ICON_PATHS = {
  svg: 'icons/app-icon.svg',
  png192: 'icons/icon-192.png',
  png512: 'icons/icon-512.png',
  maskable512: 'icons/maskable-512.png',
  appleTouch: 'icons/apple-touch-icon.png',
  socialPreview: 'icons/social-preview.png',
} as const;

/** Absolute OG/Twitter image URL derived from VITE_SITE_ORIGIN + import.meta.env.BASE_URL. */
export const BRAND_OG_IMAGE_URL = buildAssetUrl(
  resolveSiteOrigin(),
  import.meta.env.BASE_URL,
  BRAND_ICON_PATHS.socialPreview,
);
