import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CANONICAL_APACHE_2_SHA256,
  computeSha256Hex,
  evaluateLicenseCompliance,
} from '../../scripts/lib/licenseCompliance.mjs';

const ROOT = process.cwd();
const LIVE_LICENSE = readFileSync(join(ROOT, 'LICENSE'), 'utf8');
const LIVE_NOTICE = readFileSync(join(ROOT, 'NOTICE'), 'utf8');
const LIVE_NOTICES_MD = readFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
const LIVE_PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  license?: string;
  dependencies?: Record<string, string>;
};

const VALID_PROD_LICENSES = {
  MIT: [{ name: 'react', versions: ['19.3.1'] }],
  'Apache-2.0': [{ name: 'dexie', versions: ['4.4.6'] }],
  '(MPL-2.0 OR Apache-2.0)': [{ name: 'dompurify', versions: ['3.5.1'] }],
};

describe('Apache-2.0 license and third-party attribution compliance (#495)', () => {
  it('verifies the live LICENSE matches canonical unmodified Apache-2.0 SHA-256', () => {
    expect(computeSha256Hex(LIVE_LICENSE.replace(/\r\n/g, '\n'))).toBe(CANONICAL_APACHE_2_SHA256);
    const result = evaluateLicenseCompliance({
      licenseText: LIVE_LICENSE,
      pkgJson: LIVE_PKG,
      noticeText: LIVE_NOTICE,
      noticesMd: LIVE_NOTICES_MD,
      prodLicenses: VALID_PROD_LICENSES,
    });
    expect(result.errors).toEqual([]);
    expect(result.runtimePackageCount).toBe(3);
  });

  it('fails when LICENSE is modified, package.json license drifts, or Dexie NOTICE is omitted', () => {
    const tampered = evaluateLicenseCompliance({
      licenseText: `${LIVE_LICENSE}\nextra line`,
      pkgJson: { ...LIVE_PKG, license: 'MIT' },
      noticeText: 'AI Research Orchestrator',
      noticesMd: LIVE_NOTICES_MD,
      prodLicenses: VALID_PROD_LICENSES,
    });
    expect(tampered.errors).toHaveLength(3);
  });

  it('fails when an unapproved copyleft license enters production dependencies', () => {
    const result = evaluateLicenseCompliance({
      licenseText: LIVE_LICENSE,
      pkgJson: LIVE_PKG,
      noticeText: LIVE_NOTICE,
      noticesMd: LIVE_NOTICES_MD,
      prodLicenses: {
        ...VALID_PROD_LICENSES,
        'GPL-3.0-only': [{ name: 'hypothetical-gpl-pkg', versions: ['1.0.0'] }],
      },
    });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('GPL-3.0-only');
  });

  it('fails when THIRD_PARTY_NOTICES.md omits a direct runtime dependency or Workbox notice', () => {
    const result = evaluateLicenseCompliance({
      licenseText: LIVE_LICENSE,
      pkgJson: { license: 'Apache-2.0', dependencies: { 'missing-dep': '^1.0.0' } },
      noticeText: LIVE_NOTICE,
      noticesMd: 'PubMed and arXiv only',
      prodLicenses: VALID_PROD_LICENSES,
    });
    expect(result.errors).toHaveLength(2);
  });
});
