/**
 * Safe Lighthouse CI invocation helpers (no shell interpolation — resolves
 * CodeQL js/indirect-command-line-injection alert #21).
 */
import { execFileSync } from 'node:child_process';

/**
 * Validate an HTTP(S) target URL and build the `pnpm` argument array for lhci.
 * @param {string} rawUrl
 * @param {{ configPath?: string }} [options]
 * @returns {string[]}
 */
export function buildLhciArgs(rawUrl, options = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid Lighthouse target URL: ${String(rawUrl)}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported Lighthouse URL protocol: ${parsed.protocol}`);
  }
  const args = ['exec', 'lhci', 'autorun'];
  if (options.configPath) {
    args.push(`--config=${options.configPath}`);
  }
  args.push(`--collect.url=${parsed.href}`);
  return args;
}

/**
 * Execute Lighthouse CI directly without a shell.
 * @param {string} rawUrl
 * @param {{ configPath?: string }} [options]
 */
export function runLighthouseCi(rawUrl, options = {}) {
  const args = buildLhciArgs(rawUrl, options);
  execFileSync('pnpm', args, {
    stdio: 'inherit',
    env: process.env,
  });
}
