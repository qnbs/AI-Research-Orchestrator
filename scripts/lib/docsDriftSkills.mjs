import { readdir, readFile, realpath } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { JSON_SCHEMA, load, YAMLException } from 'js-yaml';
import { marked, Parser } from 'marked';

const SKILLS_DIR = '.agents/skills';
const REQUIRED_SKILLS = [
  'aro-design-system',
  'aro-dual-merge-gate',
  'aro-offline-pwa-a11y',
  'aro-supply-chain-sbom',
];
const FRONTMATTER = /^---\r?\n((?:[^\n]*\n)*?)---[ \t]*(?:\r?\n|$)/;
const SKILL_NAME = /^(?=.{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EXTERNAL_LINK = /^(?:https?:\/\/|mailto:)/i;
const INVALID_LOCAL_PATH = /^(?:\/|[a-z][a-z\d+.-]*:)|[\\\u0000-\u001f]/iu;
const MARKDOWN_EXTENSIONS = new Set(['.md', '.mdc', '.markdown']);

function requireWithinRoot(root, path, reason) {
  const rel = relative(root, path);
  if (isAbsolute(rel) || /^\.\.(?:[\\/]|$)/.test(rel)) throw new Error(reason);
  return path;
}

async function resolveSegment(root, candidate) {
  const inside = requireWithinRoot(root, candidate, 'path escapes repository root');
  const target = await realpath(inside);
  return requireWithinRoot(root, target, 'path escapes repository root via symlink');
}

async function resolveWithinRoot(root, base, path) {
  if (INVALID_LOCAL_PATH.test(path)) throw new Error('expected a relative repository path');
  // Resolve each segment before processing the next one so a later ".."
  // cannot hide traversal through a symlink outside the repository.
  let target = base;
  for (const segment of path.split('/').filter(Boolean)) {
    target = await resolveSegment(root, resolve(target, segment));
  }
  return target;
}

function hasYamlContent(source) {
  return source.split(/\r?\n/).some((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !trimmed.startsWith('#');
  });
}

function parseSkill(source) {
  const frontmatter = FRONTMATTER.exec(source);
  if (!frontmatter) throw new Error('expected YAML frontmatter at the start of the skill');
  return {
    metadata: hasYamlContent(frontmatter[1])
      ? load(frontmatter[1], { schema: JSON_SCHEMA })
      : undefined,
    body: source.slice(frontmatter[0].length),
  };
}

function explainError(error) {
  if (error instanceof URIError) return 'invalid URL encoding';
  if (error instanceof YAMLException) return 'invalid YAML frontmatter';
  if (typeof error.code === 'string') return `target is missing or unreadable (${error.code})`;
  return error.message;
}

function checkSkillName(name, file, names, errors) {
  if (typeof name !== 'string' || !SKILL_NAME.test(name)) {
    errors.push(`${file}: expected a lowercase skill name of at most 64 characters`);
    return;
  }
  if (name !== basename(dirname(file))) errors.push(`${file}: skill name must match its directory`);
  if (names.has(name)) errors.push(`${file}: duplicate skill name "${name}"`);
  names.add(name);
}

function checkSkillMetadata(metadata, file, names, errors) {
  checkSkillName(metadata?.name, file, names, errors);
  const description = metadata?.description;
  if (typeof description !== 'string' || !description.trim()) {
    errors.push(`${file}: expected a nonempty skill description`);
  }
}

function markdownAnchors(source) {
  const anchors = new Set();
  const headings = new Set();
  const parser = new Parser();
  parser.textRenderer.html = () => '';
  marked.walkTokens(marked.lexer(source), (token) => {
    if (token.type === 'html') {
      const html = token.raw.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
      for (const match of html.matchAll(/<a\b[^>]*?\s(?:name|id)=(["'])(.*?)\1/gi)) {
        anchors.add(match[2]);
      }
    }
    if (token.type !== 'heading') return;
    const slug = parser
      .parseInline(token.tokens, parser.textRenderer)
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '')
      .replaceAll(' ', '-');
    let anchor = slug;
    for (let suffix = 1; headings.has(anchor); suffix++) anchor = `${slug}-${suffix}`;
    headings.add(anchor);
    anchors.add(anchor);
  });
  return anchors;
}

async function checkLink(href, root, source) {
  if (EXTERNAL_LINK.test(href)) return;
  const [destination, fragment = ''] = href.split(/#(.*)/s, 2);
  const path = decodeURIComponent(destination.split('?')[0]);
  const anchor = decodeURIComponent(fragment);
  const target = path ? await resolveWithinRoot(root, dirname(source), path) : source;
  if (!anchor || !MARKDOWN_EXTENSIONS.has(extname(target).toLowerCase())) return;

  const contents = await readFile(target, 'utf8');
  const body = contents.replace(FRONTMATTER, '');
  if (!markdownAnchors(body).has(anchor)) throw new Error('Markdown anchor does not exist');
}

async function checkSkillLinks(body, root, { source, file }, errors) {
  const links = new Set();
  marked.walkTokens(marked.lexer(body), (token) => {
    if (typeof token.href === 'string') links.add(token.href);
  });
  for (const href of links) {
    try {
      await checkLink(href, root, source);
    } catch (error) {
      errors.push(`${file}: invalid link "${href}": ${explainError(error)}`);
    }
  }
}

async function checkSkill(root, file, names, errors) {
  try {
    const source = await resolveWithinRoot(root, root, file);
    const { metadata, body } = parseSkill(await readFile(source, 'utf8'));
    checkSkillMetadata(metadata, file, names, errors);
    await checkSkillLinks(body, root, { source, file }, errors);
  } catch (error) {
    errors.push(`${file}: ${explainError(error)}`);
  }
}

async function listSkillDirectories(root) {
  const directory = await resolveWithinRoot(root, root, SKILLS_DIR);
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map(({ name }) => name)
    .sort();
}

export async function checkWorkspaceSkills(repo, errors) {
  const root = await realpath(repo);
  let directories;
  try {
    directories = await listSkillDirectories(root);
  } catch (error) {
    errors.push(`${SKILLS_DIR}: ${explainError(error)}`);
    return;
  }
  for (const required of new Set(REQUIRED_SKILLS).difference(new Set(directories))) {
    errors.push(`${SKILLS_DIR}/${required}/SKILL.md: required skill is missing`);
  }

  const names = new Set();
  for (const name of directories) {
    await checkSkill(root, `${SKILLS_DIR}/${name}/SKILL.md`, names, errors);
  }
}
