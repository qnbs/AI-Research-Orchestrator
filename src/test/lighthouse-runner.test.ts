import { describe, expect, it } from 'vitest';
import { buildLhciArgs } from '../../scripts/lib/lighthouseRunner.mjs';

describe('buildLhciArgs (CodeQL #21 shell-free Lighthouse runner)', () => {
  it('builds a direct argument array for local preview URLs', () => {
    expect(buildLhciArgs('http://127.0.0.1:4173/AI-Research-Orchestrator/')).toEqual([
      'exec',
      'lhci',
      'autorun',
      '--collect.url=http://127.0.0.1:4173/AI-Research-Orchestrator/',
    ]);
  });

  it('includes --config when provided for production Lighthouse runs', () => {
    expect(
      buildLhciArgs('https://qnbs.github.io/AI-Research-Orchestrator/', {
        configPath: 'lighthouserc.production.json',
      }),
    ).toEqual([
      'exec',
      'lhci',
      'autorun',
      '--config=lighthouserc.production.json',
      '--collect.url=https://qnbs.github.io/AI-Research-Orchestrator/',
    ]);
  });

  it('rejects malformed or non-HTTP(S) URLs', () => {
    expect(() => buildLhciArgs('not-a-url')).toThrow(/Invalid Lighthouse target URL/);
    expect(() => buildLhciArgs('file:///etc/passwd')).toThrow(
      /Unsupported Lighthouse URL protocol/,
    );
    expect(() => buildLhciArgs('javascript:alert(1)')).toThrow(
      /Unsupported Lighthouse URL protocol/,
    );
  });
});
