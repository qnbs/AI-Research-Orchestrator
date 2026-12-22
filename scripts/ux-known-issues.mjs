#!/usr/bin/env node
/**
 * Maintains src/test/e2e/ux/known-issues.json (#509).
 *
 *   collect <dir>   rebuild the list from downloaded "ux-baseline-*" artifacts
 *   check <ref>     fail if any variant lists more issues than at <ref>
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
  const base = countByVariant(
    JSON.parse(execFileSync('git', ['show', `${ref}:${FILE}`], { encoding: 'utf8' })),
  );
  const head = countByVariant(JSON.parse(readFileSync(FILE, 'utf8')));
  const grown = Object.entries(head).filter(([variant, count]) => count > (base[variant] ?? 0));
  for (const [variant, count] of grown) {
    console.error(`${variant}: ${base[variant] ?? 0} -> ${count} known UX issues`);
  }
  if (grown.length > 0) {
    console.error('Fix the new defects instead of listing them.');
    process.exit(1);
  }
  console.log('Known UX issues did not grow:', head);
}

const [command, argument] = process.argv.slice(2);
if (command === 'collect' && argument) collect(argument);
else if (command === 'check' && argument) check(argument);
else {
  console.error('Usage: ux-known-issues.mjs collect <dir> | check <ref>');
  process.exit(2);
}
