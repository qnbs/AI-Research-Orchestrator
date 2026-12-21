function compareVersions(left, right) {
  const parse = (value) => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
    return match ? match.slice(1).map(Number) : null;
  };
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return null;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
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
  const versions = [...source.matchAll(/^\s*node-version:\s*["']?([^\s"'#]+)["']?\s*$/gm)].map(
    (match) => match[1],
  );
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
  if (
    !imageVersions.some(
      (version) => version === nodeVersion || version.startsWith(`${nodeVersion}-`),
    )
  ) {
    errors.push(
      `Node baseline: .devcontainer/Dockerfile must use node:${nodeVersion} with an optional image suffix.`,
    );
  }
}

function assertDocumentNodeBaseline({ path, source }, nodeVersion, errors) {
  if (!source.includes(nodeVersion)) {
    errors.push(`Node baseline: ${path} does not document the .nvmrc version ${nodeVersion}.`);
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
