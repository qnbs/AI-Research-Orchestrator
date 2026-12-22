/**
 * Privacy and secret-leak scanner for published supply-chain evidence (#496).
 * Walks decoded JSON string values (not JSON-escaped text) so Windows paths
 * like `C:\Users\alice\project` cannot evade single-backslash patterns.
 */

/** Patterns that indicate host-local paths or secret leaks inside published supply-chain metadata. */
export const FORBIDDEN_LEAK_PATTERNS = [
  /\/home\/[^/\s"']+/i,
  /\/Users\/[^/\s"']+/i,
  /\/tmp\/[^/\s"']+/i,
  /\/mnt\/[^/\s"']+/i,
  /\/var\/folders\/[^/\s"']+/i,
  /[A-Za-z]:\\(?:Users|Windows|Program Files|tmp)\\/i,
  /file:\/\//i,
  /AIza[0-9A-Za-z_-]{35}/,
  /(?<![0-9A-Za-z])AQ\.[0-9A-Za-z._-]{20,}/,
  /sk-(?:ant-|proj-)?[0-9A-Za-z_-]{20,}/,
  /gh[pousr]_[0-9A-Za-z]{30,}/,
  /github_pat_[0-9A-Za-z_]{20,}/,
];

function collectFromObject(obj, output) {
  for (const [key, entry] of Object.entries(obj)) {
    output.push(key);
    collectStringsFromValue(entry, output);
  }
}

function collectStringsFromValue(value, output) {
  if (typeof value === 'string') {
    output.push(value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectStringsFromValue(item, output));
    return;
  }
  if (value && typeof value === 'object') {
    collectFromObject(value, output);
  }
}

function scanTextForLeaks(text, label, reportedPatterns, errors) {
  for (const pattern of FORBIDDEN_LEAK_PATTERNS) {
    const key = pattern.toString();
    if (!reportedPatterns.has(key) && pattern.test(text)) {
      reportedPatterns.add(key);
      errors.push(`${label} contains forbidden local path or secret pattern (${key})`);
    }
  }
}

/**
 * Scans every decoded string inside a parsed JSON structure or raw text string
 * for host-local paths and API key/token patterns.
 * @param {unknown} payload
 * @param {string} label
 * @param {string[]} errors
 */
export function checkLeakedPathsOrSecrets(payload, label, errors) {
  const strings = [];
  collectStringsFromValue(payload, strings);
  const reportedPatterns = new Set();
  for (const text of strings) {
    scanTextForLeaks(text, label, reportedPatterns, errors);
  }
}
