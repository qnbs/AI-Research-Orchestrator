function compareVersions(left, right) {
  const parse = (value) => /^(\d+)\.(\d+)\.(\d+)$/.exec(value)?.slice(1).map(Number) ?? null;
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return null;
  const firstDifference = a.findIndex((value, index) => value !== b[index]);
  return firstDifference < 0 ? 0 : a[firstDifference] - b[firstDifference];
}

function assertPinnedVersion(nodeVersion, errors) {
  if (compareVersions(nodeVersion, nodeVersion) === null) {
    errors.push(
      `Node baseline: .nvmrc must contain a pinned semantic version; received ${nodeVersion || '(empty)'}.`,
    );
    return false;
  }
  return true;
}

function assertEngineRange(label, range, nodeVersion, errors) {
  const minimum = /^>=\s*(\d+\.\d+\.\d+)$/.exec(String(range ?? ''))?.[1];
  if (!minimum || compareVersions(nodeVersion, minimum) < 0) {
    errors.push(
      `Node baseline: package.json ${label} must permit .nvmrc version ${nodeVersion}; received ${range ?? '(missing)'}.`,
    );
  }
}

function assertPackageNodeBaseline(packageJson, nodeVersion, errors) {
  assertEngineRange('engines.node', packageJson.engines?.node, nodeVersion, errors);
  assertEngineRange(
    'devEngines.runtime.version',
    packageJson.devEngines?.runtime?.version,
    nodeVersion,
    errors,
  );
}

function staleNodeVersions(versions, expectedVersion) {
  return [...new Set(versions.filter((version) => version !== expectedVersion))];
}

function assertWorkflowNodeBaseline({ path, source }, nodeVersion, errors) {
  const versions = [
    ...source.matchAll(/^\s*node-version:\s*["']?(\d+\.\d+\.\d+)["']?\s*(?:#.*)?$/gm),
  ].map((match) => match[1]);
  if (versions.length === 0) {
    errors.push(`Node baseline: ${path} has no actions/setup-node version.`);
  }
  const staleVersions = staleNodeVersions(versions, nodeVersion);
  if (staleVersions.length > 0) {
    errors.push(
      `Node baseline: ${path} uses ${staleVersions.join(', ')}; .nvmrc pins ${nodeVersion}.`,
    );
  }
}

function assertContainerNodeBaseline(dockerfile, nodeVersion, errors) {
  const imageVersions = [
    ...dockerfile.matchAll(
      /^\s*FROM\s+node:([^\s@]+)(?:@sha256:[a-f\d]{64})?(?:\s+AS\s+\S+)?\s*$/gim,
    ),
  ].map((match) => match[1]);
  const allNodeImagesMatch = imageVersions.every(
    (version) => version === nodeVersion || version.startsWith(`${nodeVersion}-`),
  );
  if (imageVersions.length === 0 || !allNodeImagesMatch) {
    errors.push(
      `Node baseline: .devcontainer/Dockerfile must use node:${nodeVersion} with an optional image suffix.`,
    );
  }
}

function assertDocumentNodeBaseline({ path, source }, nodeVersion, errors) {
  const baselineVersions = [
    ...source.matchAll(
      /baseline[^\n\d]*?(\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?)(?![\w.+-])/gi,
    ),
  ].map((match) => match[1]);
  if (baselineVersions.length === 0) {
    errors.push(`Node baseline: ${path} does not document the .nvmrc version ${nodeVersion}.`);
    return;
  }
  const staleVersions = staleNodeVersions(baselineVersions, nodeVersion);
  if (staleVersions.length > 0) {
    errors.push(
      `Node baseline: ${path} documents ${staleVersions.join(', ')}; .nvmrc pins ${nodeVersion}.`,
    );
  }
  if (path === 'README.md') assertCorepackOrder(source, errors);
}

function readmeSetupSections(source, errors) {
  const englishHeading = '## English Documentation';
  const germanHeading = '## Deutsche Dokumentation';
  const englishStart = source.indexOf(englishHeading);
  const germanStart = source.indexOf(germanHeading);
  if (englishStart < 0 || germanStart <= englishStart) {
    errors.push(
      'Node baseline: README.md must retain its English and German documentation sections.',
    );
    return [];
  }
  return [
    { language: 'English', source: source.slice(englishStart, germanStart) },
    { language: 'German', source: source.slice(germanStart) },
  ];
}

function hasCorepackSequenceBefore(source, installOffset) {
  const precedingText = source.slice(0, installOffset);
  const installOffsetInPrefix = precedingText.indexOf('npm install --global corepack@0.37.0');
  return (
    installOffsetInPrefix >= 0 &&
    precedingText.indexOf('corepack enable', installOffsetInPrefix) >= 0
  );
}

function assertCorepackOrder(source, errors) {
  for (const section of readmeSetupSections(source, errors)) {
    const installOffsets = [...section.source.matchAll(/\bpnpm install --frozen-lockfile\b/g)].map(
      (match) => match.index,
    );
    if (installOffsets.some((offset) => !hasCorepackSequenceBefore(section.source, offset))) {
      errors.push(
        `Node baseline: ${section.language} README.md must install and enable Corepack before each frozen pnpm install command.`,
      );
    }
  }
}

export function assertNodeBaseline(
  { nodeVersion, packageJson, workflowSources, dockerfile, documents },
  errors,
) {
  if (!assertPinnedVersion(nodeVersion, errors)) return;
  assertPackageNodeBaseline(packageJson, nodeVersion, errors);
  for (const workflow of workflowSources) {
    assertWorkflowNodeBaseline(workflow, nodeVersion, errors);
  }
  assertContainerNodeBaseline(dockerfile, nodeVersion, errors);
  for (const document of documents) {
    assertDocumentNodeBaseline(document, nodeVersion, errors);
  }
}
