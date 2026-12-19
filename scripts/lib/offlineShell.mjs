/**
 * Follow static imports from the entry and lazy React views. Dynamic provider
 * imports stay on demand. Vite hashes all emitted JS and CSS filenames.
 * @param {Record<string, { type: string, isEntry?: boolean, facadeModuleId?: string | null, imports?: string[] }>} bundle
 */
export function offlineShellFiles(bundle) {
  const files = new Set();
  function include(file) {
    if (files.has(file)) return;
    const chunk = Object.hasOwn(bundle, file) && bundle[file];
    if (!chunk || chunk.type !== 'chunk') {
      throw new Error(`Missing offline shell dependency: ${file}`);
    }
    files.add(file);
    for (const dependency of chunk.imports ?? []) include(dependency);
  }

  for (const [file, output] of Object.entries(bundle)) {
    if (output.type === 'asset' && file.endsWith('.css')) files.add(file);
    if (output.type !== 'chunk') continue;
    const source = output.facadeModuleId?.replaceAll('\\', '/');
    if (output.isEntry || source?.includes('/src/components/')) include(file);
  }

  if (![...files].some((file) => file.endsWith('.js'))) {
    throw new Error('Empty offline shell');
  }
  return [...files].sort();
}
