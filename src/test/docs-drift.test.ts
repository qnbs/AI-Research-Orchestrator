import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFactsAppVersion,
  assertGeminiAdapter,
  assertReadmeVersionBadge,
  assertReleaseVersionConstants,
} from '../../scripts/lib/docsDriftFacts.mjs';
import { checkWorkspaceSkills } from '../../scripts/lib/docsDriftSkills.mjs';
import { assertNodeBaseline } from '../../scripts/lib/docsDriftNode.mjs';

const ROOT = process.cwd();
const PACKAGE_VERSION = (
  JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }
).version;

describe('Node runtime baseline drift', () => {
  const readmeSetup = (english: string, german: string) =>
    `## English Documentation\n${english}\n## Deutsche Dokumentation\n${german}`;
  const validCorepackSetup = [
    'npm install --global corepack@0.37.0',
    'corepack enable',
    'pnpm install --frozen-lockfile',
  ].join('\n');
  const validInput = () => ({
    nodeVersion: '26.15.1',
    packageJson: {
      engines: { node: '>=22.19.0' },
      devEngines: { runtime: { version: '>=22.19.0' } },
    },
    workflowSources: [
      {
        path: '.github/workflows/deploy.yml',
        source: 'node-version: "26.15.1"\nnode-version: "26.15.1"',
      },
      { path: '.github/workflows/security.yml', source: 'node-version: "26.15.1"' },
    ],
    dockerfile: 'FROM node:26.15.1-bookworm-slim',
    documents: [
      { path: 'AGENTS.md', source: 'Node baseline 26.15.1' },
      {
        path: 'README.md',
        source: readmeSetup(
          'CI/local baseline 26.15.1 LTS\n' + validCorepackSetup,
          'CI/local baseline 26.15.1 LTS\n' + validCorepackSetup,
        ),
      },
      { path: '.github/copilot-instructions.md', source: 'Node baseline 26.15.1' },
    ],
  });

  it('accepts a pinned runtime aligned across package engines, workflows, container and docs', () => {
    const errors: string[] = [];

    assertNodeBaseline(validInput(), errors);

    expect(errors).toEqual([]);
  });

  it('reports stale workflow, container and documentation versions with a fail-closed diagnostic', () => {
    const input = validInput();
    input.workflowSources[1]!.source =
      'node-version: "26.15.1"\nnode-version: "24.24.0" # stale Node baseline';
    input.dockerfile = 'FROM node:26.15.1-bookworm-slim\nFROM node:24.24.0-bookworm-slim AS build';
    input.documents[0]!.source = 'Node baseline 26.15.10';
    const errors: string[] = [];

    assertNodeBaseline(input, errors);

    expect(errors).toEqual([
      'Node baseline: .github/workflows/security.yml uses 24.24.0; .nvmrc pins 26.15.1.',
      'Node baseline: .devcontainer/Dockerfile must use node:26.15.1 with an optional image suffix.',
      'Node baseline: AGENTS.md documents 26.15.10; .nvmrc pins 26.15.1.',
    ]);
  });

  it('rejects a package engine floor above the pinned runtime and a missing workflow version', () => {
    const input = validInput();
    input.packageJson.engines.node = '>=27.0.0';
    input.workflowSources[1]!.source = 'name: Node 26 checks';
    const errors: string[] = [];

    assertNodeBaseline(input, errors);

    expect(errors).toEqual([
      'Node baseline: package.json engines.node must permit .nvmrc version 26.15.1; received >=27.0.0.',
      'Node baseline: .github/workflows/security.yml has no actions/setup-node version.',
    ]);
  });

  it('rejects README install commands that run before Corepack setup', () => {
    const input = validInput();
    input.documents[1]!.source = readmeSetup(
      'CI/local baseline 26.15.1 LTS\necho prepare && pnpm install --frozen-lockfile\nnpm install --global corepack@0.37.0\ncorepack enable',
      'CI/local baseline 26.15.1 LTS\n' + validCorepackSetup,
    );
    const errors: string[] = [];

    assertNodeBaseline(input, errors);

    expect(errors).toEqual([
      'Node baseline: English README.md must install and enable Corepack before each frozen pnpm install command.',
    ]);
  });

  it('rejects German quick-start ordering independently from the valid English section', () => {
    const input = validInput();
    input.documents[1]!.source = readmeSetup(
      'CI/local baseline 26.15.1 LTS\n' + validCorepackSetup,
      'CI/local baseline 26.15.1 LTS\npnpm install --frozen-lockfile\nnpm install --global corepack@0.37.0\ncorepack enable',
    );
    const errors: string[] = [];

    assertNodeBaseline(input, errors);

    expect(errors).toEqual([
      'Node baseline: German README.md must install and enable Corepack before each frozen pnpm install command.',
    ]);
  });

  it('accepts inline pnpm commands and later Corepack mentions after an earlier valid setup', () => {
    const input = validInput();
    input.documents[1]!.source = readmeSetup(
      'CI/local baseline 26.15.1 LTS\nnpm install --global corepack@0.37.0 && corepack enable && pnpm install --frozen-lockfile\nThe Corepack package version is corepack@0.37.0.',
      'CI/local baseline 26.15.1 LTS\n' + validCorepackSetup,
    );
    const errors: string[] = [];

    assertNodeBaseline(input, errors);

    expect(errors).toEqual([]);
  });

  it('rejects contradictory baseline declarations even when one declaration matches', () => {
    const input = validInput();
    input.documents[1]!.source = readmeSetup(
      'CI/local baseline 26.15.1 LTS\nNode baseline 24.24.0\n' + validCorepackSetup,
      'CI/local baseline 26.15.1 LTS\n' + validCorepackSetup,
    );
    const errors: string[] = [];

    assertNodeBaseline(input, errors);

    expect(errors).toEqual(['Node baseline: README.md documents 24.24.0; .nvmrc pins 26.15.1.']);
  });

  it('rejects prerelease baseline tokens that share the pinned release prefix', () => {
    const input = validInput();
    input.documents[0]!.source = 'Node baseline 26.15.1-rc.1';
    const errors: string[] = [];

    assertNodeBaseline(input, errors);

    expect(errors).toEqual([
      'Node baseline: AGENTS.md documents 26.15.1-rc.1; .nvmrc pins 26.15.1.',
    ]);
  });
});

describe('docs-drift version inventory guards (#411)', () => {
  it('fails against the standalone tracked stale README badge fixture', () => {
    const staleFixture = readFileSync(
      join(ROOT, 'src/test/fixtures/stale-readme-version-badge.md'),
      'utf8',
    );
    const errors: string[] = [];

    assertReadmeVersionBadge(staleFixture, PACKAGE_VERSION, errors);

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(`badge/Version-${PACKAGE_VERSION}`);
  });

  it('rejects prefix-colliding README version badges such as 0.4.70 for 0.4.7', () => {
    const errors: string[] = [];

    assertReadmeVersionBadge(
      '![Version](https://img.shields.io/badge/Version-0.4.70-blue?style=flat-square)',
      '0.4.7',
      errors,
    );

    expect(errors).toHaveLength(1);
  });

  it('passes for the live README.md version badge', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const errors: string[] = [];

    assertReadmeVersionBadge(readme, PACKAGE_VERSION, errors);

    expect(errors).toEqual([]);
  });

  it('requires canonical release.packageVersion without allowing legacy appVersion bypass', () => {
    const missingCanonical: string[] = [];
    assertFactsAppVersion({ appVersion: '0.4.7' }, '0.4.7', missingCanonical);
    expect(missingCanonical).toHaveLength(1);

    const mismatchedCanonical: string[] = [];
    assertFactsAppVersion({ release: { packageVersion: '0.4.3' } }, '0.4.7', mismatchedCanonical);
    expect(mismatchedCanonical).toHaveLength(1);

    const aligned: string[] = [];
    assertFactsAppVersion({ release: { packageVersion: '0.4.7' } }, '0.4.7', aligned);
    expect(aligned).toEqual([]);
  });

  it('detects SW_CACHE_VERSION and DEXIE_SCHEMA_VERSION drift across all sources', () => {
    const alignedCtx = {
      appConstants:
        "export const DEXIE_SCHEMA_VERSION = 7;\nexport const SW_CACHE_VERSION = 'v2';\n",
      swSource: "const CACHE_VERSION = 'v2';\n",
      dbSource: 'db.version(6);\ndb.version(7);\n',
      facts: { release: { swCacheVersion: 'v2', dexieSchemaVersion: 7 } },
    };

    const okErrors: string[] = [];
    assertReleaseVersionConstants(alignedCtx, okErrors);
    expect(okErrors).toEqual([]);

    const driftCases = [
      {
        label: 'stale SW_CACHE_VERSION in appVersionConstants',
        ctx: {
          ...alignedCtx,
          appConstants:
            "export const DEXIE_SCHEMA_VERSION = 7;\nexport const SW_CACHE_VERSION = 'v1';\n",
        },
      },
      {
        label: 'stale CACHE_VERSION in public/sw.js',
        ctx: { ...alignedCtx, swSource: "const CACHE_VERSION = 'v3';\n" },
      },
      {
        label: 'stale release.swCacheVersion in project-facts.json',
        ctx: { ...alignedCtx, facts: { release: { swCacheVersion: 'v1', dexieSchemaVersion: 7 } } },
      },
      {
        label: 'stale DEXIE_SCHEMA_VERSION in appVersionConstants',
        ctx: {
          ...alignedCtx,
          appConstants:
            "export const DEXIE_SCHEMA_VERSION = 6;\nexport const SW_CACHE_VERSION = 'v2';\n",
        },
      },
      {
        label: 'newer db.version in databaseService.ts',
        ctx: { ...alignedCtx, dbSource: 'db.version(7);\ndb.version(8);\n' },
      },
      {
        label: 'stale release.dexieSchemaVersion in project-facts.json',
        ctx: { ...alignedCtx, facts: { release: { swCacheVersion: 'v2', dexieSchemaVersion: 6 } } },
      },
    ];

    for (const { label, ctx } of driftCases) {
      const errors: string[] = [];
      assertReleaseVersionConstants(ctx, errors);
      expect(errors, label).toHaveLength(1);
    }
  });

  it('validates the thin GEMINI.md adapter and rejects missing or oversized adapters', () => {
    const liveGemini = readFileSync(join(ROOT, 'GEMINI.md'), 'utf8');
    const okErrors: string[] = [];
    assertGeminiAdapter(liveGemini, okErrors);
    expect(okErrors).toEqual([]);

    const missingErrors: string[] = [];
    assertGeminiAdapter(null, missingErrors);
    expect(missingErrors).toHaveLength(1);

    const driftErrors: string[] = [];
    assertGeminiAdapter('# GEMINI\nNo canonical pointers here.\n', driftErrors);
    expect(driftErrors).toHaveLength(2);

    const oversizedErrors: string[] = [];
    assertGeminiAdapter(`AGENTS.md docs/pr-merge-gate.md ${'x'.repeat(2500)}`, oversizedErrors);
    expect(oversizedErrors).toHaveLength(1);
  });
});

describe('workspace skill drift', () => {
  const skillName = 'aro-dual-merge-gate';
  const skillsDir = '.agents/skills';
  let sandbox: string;
  let repo: string;
  let entry: string;

  function writeSkill(name: string, body = '# Workflow') {
    const directory = join(repo, skillsDir, name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, 'SKILL.md'),
      `---\nname: ${name}\ndescription: Check the workflow.\n---\n${body}\n`,
    );
  }

  async function checkSkills() {
    const errors: string[] = [];
    await checkWorkspaceSkills(repo, errors);
    return errors;
  }

  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), 'aro-docs-drift-'));
    repo = join(sandbox, 'repo');
    entry = join(repo, skillsDir, skillName, 'SKILL.md');
    for (const name of [
      skillName,
      'aro-design-system',
      'aro-offline-pwa-a11y',
      'aro-supply-chain-sbom',
    ]) {
      writeSkill(name);
    }
    writeFileSync(
      join(repo, 'Policy guide.md'),
      [
        '# **Run** checks',
        '# `Run` checks',
        '# <ins>Inline</ins> HTML',
        '<a id="manual"></a>',
        '<!-- <a id="retired"></a> -->',
      ].join('\n'),
    );
  });

  afterEach(() => {
    rmSync(sandbox, { recursive: true, force: true });
  });

  it('accepts relative Markdown links, in-repo symlinks, and external URLs', async () => {
    symlinkSync('Policy guide.md', join(repo, 'guide.md'));
    writeSkill(
      skillName,
      [
        '# Local heading',
        '[local](#local-heading) [explicit](../../../guide.md#manual)',
        '[policy][guide] [heading](<../../../Policy guide.md#run-checks> "Policy")',
        '[HTML heading](../../../guide.md#inline-html)',
        '[web](https://example.org/a%20b#external) [mail](mailto:docs@example.org)',
        '',
        '[guide]: ../../../Policy%20guide.md?mode=read#run-checks-1',
        '',
        '`[example](missing.md)`',
      ].join('\n'),
    );
    expect(await checkSkills()).toEqual([]);
  });

  it.each([
    ['missing', '# No frontmatter', 'expected YAML frontmatter'],
    ['malformed', '---\nname: [\n---\n', 'invalid YAML frontmatter'],
    ['duplicate key', '---\nname: a\nname: b\n---\n', 'invalid YAML frontmatter'],
    ['empty', '---\n\n---\n', 'expected a nonempty skill description'],
    [
      'comment only',
      '---\n# intentionally empty metadata\n---\n',
      'expected a nonempty skill description',
    ],
    [
      'wrong name',
      '---\nname: aro-offline-pwa-a11y\ndescription: Check the workflow.\n---\n',
      'skill name must match its directory',
    ],
  ])('rejects %s skill frontmatter', async (_label, source, diagnostic) => {
    writeFileSync(entry, source);
    expect((await checkSkills()).join('\n')).toContain(diagnostic);
  });

  it('reports a duplicate skill identifier and a deleted required skill', async () => {
    const duplicate = join(repo, skillsDir, 'z-copy');
    mkdirSync(duplicate);
    writeFileSync(join(duplicate, 'SKILL.md'), readFileSync(entry));
    rmSync(join(repo, skillsDir, 'aro-offline-pwa-a11y'), { recursive: true });
    const errors = (await checkSkills()).join('\n');
    expect(errors).toContain(`duplicate skill name "${skillName}"`);
    expect(errors).toContain('aro-offline-pwa-a11y/SKILL.md: required skill is missing');
  });

  it.each([
    ['missing.md', 'target is missing or unreadable (ENOENT)'],
    ['../../../Policy%20guide.md#absent', 'Markdown anchor does not exist'],
    ['../../../Policy%20guide.md#retired', 'Markdown anchor does not exist'],
    ['../../../Policy%20guide.md#%GG', 'invalid URL encoding'],
    ['../../../../repo-other/policy.md', 'path escapes repository root'],
    ['%2e%2e%2f../../../repo-other/policy.md', 'path escapes repository root'],
    ['/etc/hosts', 'expected a relative repository path'],
    ['%2fetc/hosts', 'expected a relative repository path'],
    ['C:/docs/policy.md', 'expected a relative repository path'],
    ['file:///etc/hosts', 'expected a relative repository path'],
  ])('rejects the local link %s', async (href, reason) => {
    writeSkill(skillName, `[policy](${href})`);
    expect(await checkSkills()).toEqual([
      `${skillsDir}/${skillName}/SKILL.md: invalid link "${href}": ${reason}`,
    ]);
  });

  it('rejects symlinks outside the repository before reading targets or evaluating traversal', async () => {
    const outside = join(sandbox, 'repo-other');
    mkdirSync(outside);
    const externalSkill = join(outside, 'SKILL.md');
    writeFileSync(externalSkill, readFileSync(entry));
    symlinkSync(outside, join(repo, 'outside'));
    symlinkSync(externalSkill, join(repo, 'linked.md'));
    writeSkill(
      skillName,
      '[traversal](../../../outside/../repo/guide.md) [file](../../../linked.md)',
    );
    const secondSkill = join(repo, skillsDir, 'aro-supply-chain-sbom', 'SKILL.md');
    rmSync(secondSkill);
    symlinkSync(externalSkill, secondSkill);

    const errors = await checkSkills();
    expect(errors).toHaveLength(3);
    expect(
      errors.every((error) => error.includes('path escapes repository root via symlink')),
    ).toBe(true);
  });
});
