function compareVersions(left, right) {
  const parse = (value) =>
    /^(\d+)\.(\d+)\.(\d+)$/.exec(value)?.slice(1).map(Number) ?? null;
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

function assertWorkflowNodeBaseline({ path, source }, nodeVersion, errors) {
  const versions = [
    ...source.matchAll(/^\s*node-version:\s*["']?(\d+\.\d+\.\d+)["']?\s*(?:#.*)?$/gm),
  ].map((match) => match[1]);
  if (versions.length === 0) {
    errors.push(`Node baseline: ${path} has no actions/setup-node version.`);
  }
  for (const version of versions) {
    if (version !== nodeVersion) {
      errors.push(`Node baseline: ${path} uses ${version}; .nvmrc pins ${nodeVersion}.`);
    }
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
  const baselineVersions = [...source.matchAll(/baseline[^\n\d]*?(\d+\.\d+\.\d+)/gi)].map(
    (match) => match[1],
  );
  if (baselineVersions.length === 0) {
    errors.push(`Node baseline: ${path} does not document the .nvmrc version ${nodeVersion}.`);
    return;
  }
  for (const documentedVersion of baselineVersions) {
    if (documentedVersion !== nodeVersion) {
      errors.push(
        `Node baseline: ${path} documents ${documentedVersion}; .nvmrc pins ${nodeVersion}.`,
      );
    }
  }
  if (path === 'README.md') assertCorepackOrder(source, errors);
}

function assertCorepackOrder(source, errors) {
  const installOffsets = [...source.matchAll(/^\s*pnpm install --frozen-lockfile\b/gm)].map(
    (match) => match.index,
  );
  for (const installOffset of installOffsets) {
    const precedingText = source.slice(0, installOffset);
    const installCorepack = precedingText.lastIndexOf('corepack@0.37.0');
    const enableCorepack = precedingText.lastIndexOf('corepack enable');
    if (installCorepack < 0 || enableCorepack < installCorepack) {
      errors.push(
        'Node baseline: README.md must install and enable Corepack before each frozen pnpm install command.',
      );
      return;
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
