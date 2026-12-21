import { describe, expect, it } from 'vitest';
import { parsePnpmLockfile } from '../../scripts/lib/pnpmLockfile.mjs';

const validManagerDocument = `---
lockfileVersion: '9.0'
importers:
  .:
    packageManagerDependencies:
      pnpm:
        specifier: 12.30.1
        version: 12.30.1
`;

const validProjectDocument = `---
lockfileVersion: '9.0'
importers: {}
packages: {}
snapshots: {}
`;

describe('pnpm lockfile parser', () => {
  it('preserves a pnpm 11 single-document lockfile', () => {
    const source = `lockfileVersion: '9.0'
importers: {}
packages: {}
snapshots: {}
`;
    expect(parsePnpmLockfile(source)).toEqual({
      lockfileVersion: '9.0',
      importers: {},
      packages: {},
      snapshots: {},
    });
  });

  it.each([
    [
      'a null package section',
      `lockfileVersion: '9.0'\npackages: null\n`,
      'packages in lockfile document 1 must be a mapping',
    ],
    [
      'a scalar package entry',
      `lockfileVersion: '9.0'\npackages:\n  invalid: scalar\n`,
      'packages entry must be a mapping: invalid',
    ],
  ])('rejects pnpm 11 lockfiles containing %s', (_description, source, error) => {
    expect(() => parsePnpmLockfile(source)).toThrow(error);
  });

  it('rejects a lockfile section entry that is not a mapping', () => {
    const source = `${validManagerDocument}${validProjectDocument.replace(
      'packages: {}',
      'packages:\n  invalid: scalar',
    )}`;
    expect(() => parsePnpmLockfile(source)).toThrow('packages entry must be a mapping: invalid');
  });

  it('rejects a null lockfile section instead of treating it as missing', () => {
    const source = `${validManagerDocument}${validProjectDocument.replace(
      'packages: {}',
      'packages: null',
    )}`;
    expect(() => parsePnpmLockfile(source)).toThrow(
      'packages in lockfile document 2 must be a mapping',
    );
  });

  it.each([
    [
      'more than two documents',
      `${validManagerDocument}${validProjectDocument}---
lockfileVersion: '9.0'
`,
      'Expected one or two pnpm lockfile documents',
    ],
    [
      'mismatched lockfile versions',
      `${validManagerDocument}${validProjectDocument.replace("'9.0'", "'8.0'")}`,
      'different lockfile versions',
    ],
    [
      'manager documents without package manager dependencies',
      `${validManagerDocument.replace(
        '    packageManagerDependencies:',
        '    otherDependencies:',
      )}${validProjectDocument}`,
      'missing packageManagerDependencies',
    ],
    [
      'unsupported manager document sections',
      `${validManagerDocument.replace(
        "lockfileVersion: '9.0'",
        "lockfileVersion: '9.0'\nsettings: {}",
      )}${validProjectDocument}`,
      'Unsupported pnpm lockfile manager document sections: settings',
    ],
    [
      'conflicting entries duplicated across documents',
      `${validManagerDocument.replace(
        'importers:',
        'packages:\n  shared@1.0.0:\n    resolution:\n      integrity: sha512-manager\nimporters:',
      )}${validProjectDocument.replace(
        'packages: {}',
        'packages:\n  shared@1.0.0:\n    resolution:\n      integrity: sha512-project',
      )}`,
      'Conflicting packages entry: shared@1.0.0',
    ],
  ])('rejects %s', (_description, source, error) => {
    expect(() => parsePnpmLockfile(source)).toThrow(error);
  });
});
