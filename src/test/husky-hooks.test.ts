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
const tempDirs: string[] = [];

interface HookFixtureOptions {
  failStep?: string;
  unstaged?: string;
  untracked?: string;
  failGitDiff?: boolean;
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

function runHook(hookName: 'pre-commit' | 'pre-push', dir: string, binDir: string) {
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
  it.each(['lint-staged', 'typecheck', 'lint', 'format:check', 'check:conflict-markers'])(
    'pre-commit aborts with non-zero exit and writes no marker when %s fails',
    (failStep) => {
      const { dir, binDir } = createHookSandbox({ failStep });
      const result = runHook('pre-commit', dir, binDir);
      expect(result.status).toBe(23);
      expect(existsSync(join(dir, 'node_modules/.cache/.last-verified-tree-v2'))).toBe(false);
      expect(existsSync(join(dir, 'node_modules/.cache/.last-verified-tree'))).toBe(false);
    },
  );

  it.each(['typecheck', 'lint', 'format:check', 'check:conflict-markers'])(
    'pre-push aborts with non-zero exit and writes no marker when %s fails',
    (failStep) => {
      const { dir, binDir } = createHookSandbox({ failStep });
      const result = runHook('pre-push', dir, binDir);
      expect(result.status).toBe(23);
      expect(existsSync(join(dir, 'node_modules/.cache/.last-verified-tree-v2'))).toBe(false);
    },
  );

  it('pre-commit fails closed when git diff fails and never records a marker', () => {
    const { dir, binDir } = createHookSandbox({ failGitDiff: true });
    const result = runHook('pre-commit', dir, binDir);
    expect(result.status).toBe(19);
    expect(existsSync(join(dir, 'node_modules/.cache/.last-verified-tree-v2'))).toBe(false);
  });

  it('pre-commit skips recording marker when unstaged or untracked files exist', () => {
    const unstagedBox = createHookSandbox({ unstaged: 'src/App.tsx' });
    expect(runHook('pre-commit', unstagedBox.dir, unstagedBox.binDir).status).toBe(0);
    expect(existsSync(join(unstagedBox.dir, 'node_modules/.cache/.last-verified-tree-v2'))).toBe(
      false,
    );

    const untrackedBox = createHookSandbox({ untracked: 'scratch.tmp' });
    expect(runHook('pre-commit', untrackedBox.dir, untrackedBox.binDir).status).toBe(0);
    expect(existsSync(join(untrackedBox.dir, 'node_modules/.cache/.last-verified-tree-v2'))).toBe(
      false,
    );
  });

  it('records v2 marker on clean pre-commit, invalidates legacy marker, and skips matching pre-push', () => {
    const { dir, binDir, callsFile } = createHookSandbox({
      writeTree: 'tree-clean-42',
      headTree: 'tree-clean-42',
    });
    mkdirSync(join(dir, 'node_modules/.cache'), { recursive: true });
    writeFileSync(join(dir, 'node_modules/.cache/.last-verified-tree'), 'tree-clean-42\n', 'utf8');

    const preCommit = runHook('pre-commit', dir, binDir);
    expect(preCommit.status).toBe(0);
    expect(existsSync(join(dir, 'node_modules/.cache/.last-verified-tree'))).toBe(false);
    expect(
      readFileSync(join(dir, 'node_modules/.cache/.last-verified-tree-v2'), 'utf8').trim(),
    ).toBe('tree-clean-42');

    writeFileSync(callsFile, '', 'utf8');
    const prePush = runHook('pre-push', dir, binDir);
    expect(prePush.status).toBe(0);
    expect(readFileSync(callsFile, 'utf8')).toBe('');
  });

  it('pre-push ignores legacy .last-verified-tree and runs all gates on mismatch', () => {
    const { dir, binDir, callsFile } = createHookSandbox({ headTree: 'tree-new-99' });
    mkdirSync(join(dir, 'node_modules/.cache'), { recursive: true });
    writeFileSync(join(dir, 'node_modules/.cache/.last-verified-tree'), 'tree-new-99\n', 'utf8');

    const prePush = runHook('pre-push', dir, binDir);
    expect(prePush.status).toBe(0);
    expect(existsSync(join(dir, 'node_modules/.cache/.last-verified-tree'))).toBe(false);
    const calls = readFileSync(callsFile, 'utf8');
    expect(calls).toContain('run typecheck');
    expect(calls).toContain('run lint');
    expect(calls).toContain('run format:check');
    expect(calls).toContain('run check:conflict-markers');
  });
});
