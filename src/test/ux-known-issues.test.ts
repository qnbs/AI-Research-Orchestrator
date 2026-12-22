import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = path.resolve('scripts/ux-known-issues.mjs');
const FILE = 'src/test/e2e/ux/known-issues.json';

describe('ux-known-issues check', () => {
  let repo: string;
  const write = (known: unknown) => writeFileSync(path.join(repo, FILE), JSON.stringify(known));
  const check = () =>
    spawnSync(process.execPath, [SCRIPT, 'check', 'HEAD'], { cwd: repo, encoding: 'utf8' });

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), 'aro-ux-known-'));
    mkdirSync(path.join(repo, path.dirname(FILE)), { recursive: true });
    write({ 'light-en': { home: ['overflow@390', 'h1-not-visible'] } });
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
    git('init', '-q');
    git('add', '.');
    git(
      ...['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false'],
      ...['-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'base'],
    );
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('passes when the list is unchanged or shrinks', () => {
    expect(check().status).toBe(0);
    write({ 'light-en': { home: ['h1-not-visible'] } });
    expect(check().status).toBe(0);
  });

  it.each([
    ['replaces a listed defect', { 'light-en': { home: ['overflow@390', 'h1-count:2'] } }],
    ['moves to another surface', { 'light-en': { help: ['overflow@390'] } }],
    ['appears in a new variant', { 'dark-en': { home: ['overflow@390'] } }],
  ])('fails when a finding %s', (_case, known) => {
    write(known);
    const result = check();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Fix the new defects');
  });
});
