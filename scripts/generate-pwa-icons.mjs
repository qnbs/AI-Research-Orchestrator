#!/usr/bin/env node
/**
 * Generate PWA / favicon raster assets from public/icons/app-icon.svg.
 * The 16 px icon comes from public/icons/favicon.svg, a simplified drawing for tiny sizes.
 * Run via `pnpm run icons` after changing one of the two SVG files.
 *
 * The preview image for shared links contains text in a font of this machine. A build must not
 * redraw it, so it is only written by `pnpm run icons --social`; check the result.
 */
import sharp from 'sharp';
import { readFileSync, mkdirSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const svgPath = join(root, 'public', 'icons', 'app-icon.svg');
const outDir = join(root, 'public', 'icons');

if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

const svg = readFileSync(svgPath);

const outputs = [
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'favicon-32.png', size: 32 },
  { name: 'favicon-16.png', size: 16, source: 'favicon.svg' },
  { name: 'maskable-512.png', size: 512, padding: 0.12 },
];

for (const { name, size, padding = 0, source } of outputs) {
  let pipeline = sharp(source ? readFileSync(join(outDir, source)) : svg);
  if (padding > 0) {
    const inner = Math.round(size * (1 - padding * 2));
    const inset = Math.round(size * padding);
    const innerPng = await sharp(svg).resize(inner, inner).png().toBuffer();
    pipeline = sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: { r: 7, g: 11, b: 18, alpha: 1 },
      },
    }).composite([{ input: innerPng, left: inset, top: inset }]);
  } else {
    pipeline = pipeline.resize(size, size);
  }
  await pipeline.png().toFile(join(outDir, name));
}

console.log(`Wrote ${outputs.map((o) => o.name).join(', ')}`);

if (!process.argv.includes('--social')) process.exit(0);

const mark = svg.toString().match(/<g transform="translate\(10 9\)[\s\S]*<\/g>/)?.[0];
if (!mark) throw new Error('app-icon.svg: microscope group not found');
const preview = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect width="1200" height="630" fill="#070b12"/>
  <g transform="translate(60 125) scale(3.8)">${mark}</g>
  <g font-family="DejaVu Sans, Verdana, sans-serif" fill="#e8eef7">
    <text x="478" y="262" font-size="72" font-weight="700">AI Research</text>
    <text x="478" y="348" font-size="72" font-weight="700">Orchestrator</text>
    <rect x="482" y="384" width="96" height="6" rx="3" fill="#2dd4bf"/>
    <text x="478" y="446" font-size="31">Find, rank and cite biomedical studies.</text>
  </g>
</svg>`;
await sharp(Buffer.from(preview)).png({ palette: true }).toFile(join(outDir, 'social-preview.png'));

console.log('Wrote social-preview.png');
