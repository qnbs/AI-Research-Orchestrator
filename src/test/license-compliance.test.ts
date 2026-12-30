import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CANONICAL_APACHE_2_SHA256,
  computeSha256Hex,
  evaluateDistLegalArtifacts,
  evaluateLicenseCompliance,
} from '../../scripts/lib/licenseCompliance.mjs';

const ROOT = process.cwd();
const LIVE_LICENSE = readFileSync(join(ROOT, 'LICENSE'), 'utf8');
const LIVE_NOTICE = readFileSync(join(ROOT, 'NOTICE'), 'utf8');
const LIVE_DEXIE_NOTICE = readFileSync(join(ROOT, 'node_modules/dexie/NOTICE'), 'utf8');
const LIVE_NOTICES_MD = readFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
const LIVE_PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  license?: string;
  dependencies?: Record<string, string>;
};

/** The installed version, so that an update only has to change the notices. */
const installed = (name: string) => {
  const file = join(ROOT, 'node_modules', name, 'package.json');
  const { version } = JSON.parse(readFileSync(file, 'utf8')) as { version: string };
  return { name, versions: [version] };
};

const VALID_PROD_LICENSES = {
  MIT: [installed('react')],
  'Apache-2.0': [installed('dexie')],
  '(MPL-2.0 OR Apache-2.0)': [installed('dompurify')],
};

describe('Apache-2.0 license and third-party attribution compliance (#495)', () => {
  it('verifies the live LICENSE, verbatim Dexie NOTICE, and THIRD_PARTY_NOTICES.md', () => {
    expect(computeSha256Hex(LIVE_LICENSE.replace(/\r\n/g, '\n'))).toBe(CANONICAL_APACHE_2_SHA256);
    const result = evaluateLicenseCompliance({
      licenseText: LIVE_LICENSE,
      pkgJson: LIVE_PKG,
      noticeText: LIVE_NOTICE,
      dexieNoticeText: LIVE_DEXIE_NOTICE,
      noticesMd: LIVE_NOTICES_MD,
      prodLicenses: VALID_PROD_LICENSES,
    });
    expect(result.errors).toEqual([]);
    expect(result.runtimePackageCount).toBe(3);
  });

  it('rejects a modified LICENSE digest and a non-Apache-2.0 package.json license', () => {
    const result = evaluateLicenseCompliance({
      licenseText: `${LIVE_LICENSE}\nextra line`,
      pkgJson: { ...LIVE_PKG, license: 'MIT' },
      noticeText: LIVE_NOTICE,
      dexieNoticeText: LIVE_DEXIE_NOTICE,
      noticesMd: LIVE_NOTICES_MD,
      prodLicenses: VALID_PROD_LICENSES,
    });
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]).toContain('LICENSE SHA-256 mismatch');
    expect(result.errors[1]).toContain('package.json "license" must be "Apache-2.0"');
  });

  it('rejects a truncated Dexie NOTICE even when package and author names remain', () => {
    const result = evaluateLicenseCompliance({
      licenseText: LIVE_LICENSE,
      pkgJson: LIVE_PKG,
      noticeText: 'AI Research Orchestrator\nDexie.js by David Fahlander',
      dexieNoticeText: LIVE_DEXIE_NOTICE,
      noticesMd: LIVE_NOTICES_MD,
      prodLicenses: VALID_PROD_LICENSES,
    });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('complete verbatim upstream Dexie.js NOTICE');
  });

  it('rejects missing transitive production packages in THIRD_PARTY_NOTICES.md', () => {
    const result = evaluateLicenseCompliance({
      licenseText: LIVE_LICENSE,
      pkgJson: LIVE_PKG,
      noticeText: LIVE_NOTICE,
      dexieNoticeText: LIVE_DEXIE_NOTICE,
      noticesMd: LIVE_NOTICES_MD,
      prodLicenses: {
        ...VALID_PROD_LICENSES,
        MIT: [...VALID_PROD_LICENSES.MIT, { name: 'omitted-transitive-pkg', versions: ['9.9.9'] }],
      },
    });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('omitted-transitive-pkg@9.9.9');
  });

  it('fails when an unapproved copyleft license enters production dependencies', () => {
    const result = evaluateLicenseCompliance({
      licenseText: LIVE_LICENSE,
      pkgJson: LIVE_PKG,
      noticeText: LIVE_NOTICE,
      dexieNoticeText: LIVE_DEXIE_NOTICE,
      noticesMd: `${LIVE_NOTICES_MD}\n| \`hypothetical-gpl-pkg\` | \`1.0.0\` |`,
      prodLicenses: {
        ...VALID_PROD_LICENSES,
        'GPL-3.0-only': [{ name: 'hypothetical-gpl-pkg', versions: ['1.0.0'] }],
      },
    });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('GPL-3.0-only');
  });

  it('verifies distributed legal artifacts in dist/ match root files byte-for-byte', () => {
    const rootFiles = {
      LICENSE: LIVE_LICENSE,
      NOTICE: LIVE_NOTICE,
      'THIRD_PARTY_NOTICES.md': LIVE_NOTICES_MD,
    };
    expect(evaluateDistLegalArtifacts(rootFiles, { ...rootFiles })).toEqual([]);
    expect(
      evaluateDistLegalArtifacts(rootFiles, {
        LICENSE: LIVE_LICENSE,
        NOTICE: null,
        'THIRD_PARTY_NOTICES.md': 'modified',
      }),
    ).toHaveLength(2);
  });
});
