import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const LEGACY_MARKER = 'node_modules/.cache/.last-verified-tree';
const V2_MARKER = 'node_modules/.cache/.last-verified-tree-v2';
const tempDirs: string[] = [];

type HookName = 'pre-commit' | 'pre-push';

interface HookFixtureOptions {
  failStep?: string;
  unstaged?: string;
  untracked?: string;
  statusPorcelain?: string;
  failGitDiff?: boolean;
  failGitStatus?: boolean;
  headTree?: string;
  writeTree?: string;
}

function createHookSandbox(options: HookFixtureOptions = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'aro-hook-test-'));
  tempDirs.push(dir);
  const binDir = join(dir, 'bin');
  mkdirSync(binDir, { recursive: true });

  const callsFile = join(dir, 'calls.log');
  const pnpmStub = `#!/bin/sh
echo "$*" >> "${callsFile}"
if [ -n "${options.failStep ?? ''}" ] && [ "$2" = "${options.failStep ?? ''}" ]; then
  exit 23
fi
exit 0
`;
  const gitStub = `#!/bin/sh
case "$1" in
  diff)
    ${options.failGitDiff ? 'exit 19' : `printf '%s' "${options.unstaged ?? ''}"`}
    ;;
  ls-files)
    printf '%s' "${options.untracked ?? ''}"
    ;;
  status)
    ${options.failGitStatus ? 'exit 21' : `printf '%s' "${options.statusPorcelain ?? ''}"`}
    ;;
  write-tree)
    printf '%s\\n' "${options.writeTree ?? 'tree-abc123'}"
    ;;
  rev-parse)
    printf '%s\\n' "${options.headTree ?? 'tree-abc123'}"
    ;;
esac
exit 0
`;

  const pnpmPath = join(binDir, 'pnpm');
  const gitPath = join(binDir, 'git');
  writeFileSync(pnpmPath, pnpmStub, 'utf8');
  writeFileSync(gitPath, gitStub, 'utf8');
  chmodSync(pnpmPath, 0o755);
  chmodSync(gitPath, 0o755);

  return { dir, binDir, callsFile };
}

function runHook(hookName: HookName, dir: string, binDir: string) {
  return spawnSync('sh', [join(ROOT, '.husky', hookName)], {
    cwd: dir,
    env: { ...process.env, PATH: `${binDir}:${process.env.PATH ?? ''}` },
    encoding: 'utf8',
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('.husky fail-closed hooks', () => {
  const noMarkerCases: ReadonlyArray<{
    label: string;
    hook: HookName;
    options: HookFixtureOptions;
    expectedStatus: number;
  }> = [
    {
      label: 'pre-commit lint-staged failure',
      hook: 'pre-commit',
      options: { failStep: 'lint-staged' },
      expectedStatus: 23,
    },
    {
      label: 'pre-commit typecheck failure',
      hook: 'pre-commit',
      options: { failStep: 'typecheck' },
      expectedStatus: 23,
    },
    {
      label: 'pre-commit lint failure',
      hook: 'pre-commit',
      options: { failStep: 'lint' },
      expectedStatus: 23,
    },
    {
      label: 'pre-commit format:check failure',
      hook: 'pre-commit',
      options: { failStep: 'format:check' },
      expectedStatus: 23,
    },
    {
      label: 'pre-commit conflict-markers failure',
      hook: 'pre-commit',
      options: { failStep: 'check:conflict-markers' },
      expectedStatus: 23,
    },
    {
      label: 'pre-push typecheck failure',
      hook: 'pre-push',
      options: { failStep: 'typecheck' },
      expectedStatus: 23,
    },
    {
      label: 'pre-push lint failure',
      hook: 'pre-push',
      options: { failStep: 'lint' },
      expectedStatus: 23,
    },
    {
      label: 'pre-push format:check failure',
      hook: 'pre-push',
      options: { failStep: 'format:check' },
      expectedStatus: 23,
    },
    {
      label: 'pre-push conflict-markers failure',
      hook: 'pre-push',
      options: { failStep: 'check:conflict-markers' },
      expectedStatus: 23,
    },
    {
      label: 'pre-commit git diff error',
      hook: 'pre-commit',
      options: { failGitDiff: true },
      expectedStatus: 19,
    },
    {
      label: 'pre-commit unstaged changes',
      hook: 'pre-commit',
      options: { unstaged: 'src/App.tsx' },
      expectedStatus: 0,
    },
    {
      label: 'pre-commit untracked files',
      hook: 'pre-commit',
      options: { untracked: 'scratch.tmp' },
      expectedStatus: 0,
    },
    {
      label: 'pre-push dirty working tree',
      hook: 'pre-push',
      options: { statusPorcelain: ' M src/App.tsx\n' },
      expectedStatus: 0,
    },
    {
      label: 'pre-push git status error',
      hook: 'pre-push',
      options: { failGitStatus: true },
      expectedStatus: 21,
    },
  ];

  it.each(noMarkerCases)(
    'returns $expectedStatus and writes no marker on $label',
    ({ hook, options, expectedStatus }) => {
      const { dir, binDir } = createHookSandbox(options);
      const result = runHook(hook, dir, binDir);
      expect(result.status).toBe(expectedStatus);
      expect(existsSync(join(dir, V2_MARKER))).toBe(false);
      expect(existsSync(join(dir, LEGACY_MARKER))).toBe(false);
    },
  );

  it('records v2 marker on clean pre-commit, invalidates legacy marker, and skips matching pre-push', () => {
    const { dir, binDir, callsFile } = createHookSandbox({
      writeTree: 'tree-clean-42',
      headTree: 'tree-clean-42',
    });
    mkdirSync(join(dir, 'node_modules/.cache'), { recursive: true });
    writeFileSync(join(dir, LEGACY_MARKER), 'tree-clean-42\n', 'utf8');

    const preCommit = runHook('pre-commit', dir, binDir);
    expect(preCommit.status).toBe(0);
    expect(existsSync(join(dir, LEGACY_MARKER))).toBe(false);
    expect(readFileSync(join(dir, V2_MARKER), 'utf8').trim()).toBe('tree-clean-42');

    writeFileSync(callsFile, '', 'utf8');
    const prePush = runHook('pre-push', dir, binDir);
    expect(prePush.status).toBe(0);
    expect(readFileSync(callsFile, 'utf8')).toBe('');
  });

  it.each([
    { label: 'legacy v1 marker', seedPath: LEGACY_MARKER, seedValue: 'tree-new-99' },
    { label: 'stale non-matching v2 marker', seedPath: V2_MARKER, seedValue: 'tree-old-11' },
  ])(
    'pre-push runs all four gates and refreshes v2 marker on $label',
    ({ seedPath, seedValue }) => {
      const { dir, binDir, callsFile } = createHookSandbox({ headTree: 'tree-new-99' });
      mkdirSync(join(dir, 'node_modules/.cache'), { recursive: true });
      writeFileSync(join(dir, seedPath), `${seedValue}\n`, 'utf8');

      const prePush = runHook('pre-push', dir, binDir);
      expect(prePush.status).toBe(0);
      expect(existsSync(join(dir, LEGACY_MARKER))).toBe(false);
      expect(readFileSync(join(dir, V2_MARKER), 'utf8').trim()).toBe('tree-new-99');

      const calls = readFileSync(callsFile, 'utf8');
      expect(calls).toContain('run typecheck');
      expect(calls).toContain('run lint');
      expect(calls).toContain('run format:check');
      expect(calls).toContain('run check:conflict-markers');
    },
  );
});
