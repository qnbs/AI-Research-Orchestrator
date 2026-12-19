import { describe, expect, it } from 'vitest';
import { offlineShellFiles } from '../../scripts/lib/offlineShell.mjs';

describe('production offline shell', () => {
  it('includes lazy views, styles and transitive shared code without downloading live providers', () => {
    const bundle = {
      'entry.js': {
        type: 'chunk',
        isEntry: true,
        imports: ['shared.js'],
        dynamicImports: ['sdk.js'],
      },
      'shared.js': { type: 'chunk', imports: ['entry.js'] },
      'onboarding.js': { type: 'chunk', facadeModuleId: '/app/src/components/OnboardingView.tsx' },
      'history.js': {
        type: 'chunk',
        facadeModuleId: 'C:\\app\\src\\components\\HistoryView.tsx',
        imports: ['format.js'],
      },
      'format.js': { type: 'chunk', imports: ['shared.js'] },
      'sdk.js': { type: 'chunk', facadeModuleId: '/app/src/services/providers/openai.ts' },
      'app.css': { type: 'asset' },
      'unrelated.json': { type: 'asset' },
    };
    const expected = [
      'app.css',
      'entry.js',
      'format.js',
      'history.js',
      'onboarding.js',
      'shared.js',
    ];
    expect(offlineShellFiles(bundle)).toEqual(expected);
    expect(offlineShellFiles(Object.fromEntries(Object.entries(bundle).reverse()))).toEqual(
      expected,
    );
  });

  it('rejects empty or incomplete build graphs', () => {
    expect(() => offlineShellFiles({})).toThrow('Empty offline shell');
    expect(() =>
      offlineShellFiles({ 'entry.js': { type: 'chunk', isEntry: true, imports: ['missing.js'] } }),
    ).toThrow('missing.js');
  });
});
