import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import react from 'eslint-plugin-react';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import globals from 'globals';
import eslintConfigPrettier from 'eslint-config-prettier';
import localRules from './eslint-local-rules/no-bare-outline-none.js';

const PALETTE_CLASS =
  '\\b(text|bg|border|ring|from|to|via|fill|stroke|shadow|divide|outline|accent|decoration|placeholder)-' +
  '(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\\d';

/** Text below 12 px, e.g. text-[10px] or text-[0.7rem]. */
const TINY_TEXT_CLASS =
  '\\btext-\\[(([0-9]|1[01])?(\\.\\d+)?px|(0|0?\\.([0-6]\\d*|7([0-4]\\d*)?))rem)';

/** Text dimmed below its checked contrast, e.g. text-text-secondary/50 or /[50%]. */
const DIMMED_TEXT_CLASS = '\\b(text|placeholder)-text-(primary|secondary)\\/(\\d|\\[|\\()';

/** Elements that carry text. Icons, spinners and status dots may use an opacity. */
const TEXT_ELEMENT = 'JSXOpeningElement[name.name=/^(p|h[1-6]|li|a|button|label|dt|dd|th|td)$/]';
const ELEMENT_OPACITY_CLASS = '(^|\\s)opacity-[1-9]\\d?(\\s|$)';

/** A surface that lets content show through, e.g. bg-surface/80 or /[80%]. */
const TRANSLUCENT_SURFACE_CLASS = '\\bbg-surface(-hover)?\\/(\\d|\\[|\\()';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'playwright-report/**',
      'node_modules/**',
      '*.config.js',
      '*.config.ts',
      'scripts/**',
      'eslint-local-rules/**',
      'public/**/*.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: { ...globals.browser },
    },
    plugins: {
      'react-hooks': reactHooks,
      react,
      'jsx-a11y': jsxA11y,
      local: localRules,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...react.configs.flat.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // Keep interactive-element rules at error (recommended may omit some of these).
      'jsx-a11y/no-static-element-interactions': 'error',
      'jsx-a11y/no-noninteractive-element-interactions': 'error',
      'jsx-a11y/no-noninteractive-element-to-interactive-role': 'error',
      // WS-E: never strip focus outline without a visible ring companion.
      'local/no-bare-outline-none': 'error',
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'error',
      'react/display-name': 'error',
      '@typescript-eslint/no-empty-object-type': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-require-imports': 'off',
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
    settings: { react: { version: 'detect' } },
  },
  {
    // Fixed palette colors ignore the theme; docs/design-system.md lists the tokens.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/test/**', 'src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['Literal[value=', 'TemplateElement[value.raw='].flatMap((node) => [
          {
            selector: `${node}/${PALETTE_CLASS}/]`,
            message:
              'Use a semantic color token such as text-danger or bg-success/10 instead of a fixed Tailwind color.',
          },
          {
            selector: `${node}/${TINY_TEXT_CLASS}/]`,
            message: 'Interface text is at least 12 px: use text-xs.',
          },
          {
            selector: `${node}/${DIMMED_TEXT_CLASS}/]`,
            message: 'Do not dim text with an opacity: use text-text-secondary.',
          },
          {
            selector: `${TEXT_ELEMENT} > JSXAttribute[name.name='className'] ${node}/${ELEMENT_OPACITY_CLASS}/]`,
            message: 'Do not dim text with an opacity: use text-text-secondary.',
          },
          {
            selector: `${node}/${TRANSLUCENT_SURFACE_CLASS}/]`,
            message: 'Surfaces are opaque: use bg-surface or bg-surface-hover without an opacity.',
          },
        ]),
      ],
    },
  },
  eslintConfigPrettier,
);
