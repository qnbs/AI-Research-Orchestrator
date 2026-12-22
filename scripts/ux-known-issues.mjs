#!/usr/bin/env node
/**
 * Maintains src/test/e2e/ux/known-issues.json (#509).
 *
 *   collect <dir>   rebuild the list from downloaded "ux-baseline-*" artifacts
 *   check <ref>     fail if the list contains a finding that <ref> does not list
 *
 * The UX baseline spec already fails on unlisted and on repaired findings. `check` closes
 * the remaining gap: a pull request that simply adds its new defect to the list.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const FILE = 'src/test/e2e/ux/known-issues.json';

const countByVariant = (known) =>
  Object.fromEntries(
    Object.entries(known).map(([variant, surfaces]) => [
      variant,
      Object.values(surfaces).reduce((sum, ids) => sum + ids.length, 0),
    ]),
  );

function collect(dir) {
  const reports = readdirSync(dir, { recursive: true })
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(readFileSync(path.join(dir, file), 'utf8')))
    .sort((a, b) => `${a.variant}/${a.surface}`.localeCompare(`${b.variant}/${b.surface}`));
  if (reports.length === 0) throw new Error(`No findings below ${dir}`);
  const known = {};
  for (const { variant, surface, findings } of reports) {
    known[variant] ??= {};
    if (findings.length > 0) known[variant][surface] = findings;
  }
  writeFileSync(FILE, `${JSON.stringify(known, null, 2)}\n`);
  console.log(`${reports.length} surfaces:`, countByVariant(known));
}

function check(ref) {
  const listed = execFileSync('git', ['ls-tree', '--name-only', ref, FILE], { encoding: 'utf8' });
  if (!listed.trim()) {
    console.log(`${FILE} does not exist at ${ref}; this change introduces the baseline.`);
    return;
  }
  const base = JSON.parse(execFileSync('git', ['show', `${ref}:${FILE}`], { encoding: 'utf8' }));
  const head = JSON.parse(readFileSync(FILE, 'utf8'));
  const added = Object.entries(head).flatMap(([variant, surfaces]) =>
    Object.entries(surfaces).flatMap(([surface, ids]) => {
      const accepted = new Set(base[variant]?.[surface]);
      return ids.filter((id) => !accepted.has(id)).map((id) => `${variant} ${surface}: ${id}`);
    }),
  );
  if (added.length > 0) {
    console.error(added.join('\n'));
    console.error('Fix the new defects instead of listing them.');
    process.exit(1);
  }
  console.log('No new known UX issues:', countByVariant(head));
}

const [command, argument] = process.argv.slice(2);
if (command === 'collect' && argument) collect(argument);
else if (command === 'check' && argument) check(argument);
else {
  console.error('Usage: ux-known-issues.mjs collect <dir> | check <ref>');
  process.exit(2);
}
