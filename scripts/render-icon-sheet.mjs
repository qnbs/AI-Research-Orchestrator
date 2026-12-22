#!/usr/bin/env node
/**
 * Render the logo and every UI icon into one labeled PNG for visual review.
 * Usage: pnpm run icons:sheet [output.png]
 */
import sharp from 'sharp';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const iconDir = join(root, 'src', 'components', 'icons');
const output = resolve(process.argv[2] ?? 'icon-sheet.png');

const COLUMNS = 8;
const CELL = { width: 170, height: 110 };
const LOGO_SIZES = [16, 32, 64, 128];
const LOGO_ROW = 160;

const files = readdirSync(iconDir)
  .filter((file) => file.endsWith('.tsx'))
  .sort();

/** Turn the JSX body of an icon component into plain SVG markup. */
const toSvgBody = (source) =>
  source
    .slice(source.indexOf('>', source.indexOf('<svg')) + 1, source.lastIndexOf('</svg>'))
    .replace(/=\{([\d.]+)\}/g, '="$1"')
    .replace(/strokeLine(cap|join)/g, 'stroke-line$1')
    .replace(/strokeWidth/g, 'stroke-width')
    .replace(/(fill|clip)Rule/g, '$1-rule');

const cells = files.map((file, index) => {
  const x = (index % COLUMNS) * CELL.width;
  const y = LOGO_ROW + Math.floor(index / COLUMNS) * CELL.height;
  const body = toSvgBody(readFileSync(join(iconDir, file), 'utf8'));
  return `<svg x="${x + 61}" y="${y + 14}" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="1.5">${body}</svg>
    <text x="${x + CELL.width / 2}" y="${y + 86}" font-size="11" text-anchor="middle" fill="#334155">${file.replace('.tsx', '')}</text>`;
});

const width = COLUMNS * CELL.width;
const height = LOGO_ROW + Math.ceil(files.length / COLUMNS) * CELL.height;
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="sans-serif"><rect width="100%" height="100%" fill="#f8fafc"/>${cells.join('')}</svg>`;

const logo = readFileSync(join(root, 'public', 'icons', 'app-icon.svg'));
let left = 20;
const logos = [];
for (const size of LOGO_SIZES) {
  logos.push({ input: await sharp(logo).resize(size, size).png().toBuffer(), left, top: 16 });
  left += size + 20;
}

await sharp(Buffer.from(sheet)).composite(logos).png().toFile(output);
console.log(`Wrote ${files.length} icons to ${output}`);
