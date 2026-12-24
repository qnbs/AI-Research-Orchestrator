import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('./*Icon.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const icons = Object.entries(sources).map(([file, source]) => ({
  name: file.replace(/^\.\/|\.tsx$/g, ''),
  source,
  /** Everything inside the svg element, so shapes other than paths count too. */
  drawing: (/<svg[^>]*>([\s\S]*)<\/svg>/.exec(source)?.[1] ?? '').replace(/\s+/g, ' ').trim(),
  strokeWidths: [...source.matchAll(/strokeWidth=\{?"?([\d.]+)/g)].map((match) => match[1]),
}));

describe('UI icons', () => {
  it('finds the icon components and their drawings', () => {
    expect(icons.length).toBeGreaterThan(50);
    expect(icons.filter((icon) => !icon.drawing).map((icon) => icon.name)).toEqual([]);
  });

  it('gives every icon its own drawing', () => {
    const byDrawing = new Map<string, string[]>();
    for (const { name, drawing } of icons) {
      byDrawing.set(drawing, [...(byDrawing.get(drawing) ?? []), name]);
    }
    const duplicates = [...byDrawing.values()].filter((names) => names.length > 1);
    expect(duplicates).toEqual([]);
  });

  it('draws every icon on the same grid with the same stroke', () => {
    const deviating = icons.filter(
      ({ source, strokeWidths }) =>
        !source.includes('viewBox="0 0 24 24"') ||
        !source.includes('stroke="currentColor"') ||
        strokeWidths.length === 0 ||
        strokeWidths.some((width) => width !== '1.5'),
    );
    expect(deviating.map((icon) => icon.name)).toEqual([]);
  });
});

describe('logo', () => {
  /** Geometry, position and line width. The canvas, tile and inset come before the first path. */
  const shapes = (file: string) => {
    const source = readFileSync(file, 'utf8');
    const attributes = source
      .slice(source.indexOf('<path'))
      .matchAll(/ (?:d|cx|cy|r|x|y|width|height|rx|transform|stroke-?width)="[^"]+"/gi);
    return [...attributes]
      .map(([attribute]) => attribute.trim().replace('strokeWidth', 'stroke-width'))
      .sort();
  };

  it('is the same drawing in the app and in the app icon', () => {
    const inApp = shapes('src/components/AppLogo.tsx');
    expect(inApp).toContain('stroke-width="6.5"');
    expect(inApp).toContain('transform="translate(30 9) rotate(-20)"');
    expect(shapes('public/icons/app-icon.svg')).toEqual(inApp);
  });

  it('is the same drawing on the 404 page', () => {
    const page = readFileSync('404.html', 'utf8');
    const mark = page.slice(page.indexOf('<path'), page.indexOf('</svg>'));
    const lines = (text: string) => text.split('\n').map((line) => line.trim());
    const icon = lines(readFileSync('public/icons/app-icon.svg', 'utf8'));
    for (const line of lines(mark).filter(Boolean)) expect(icon).toContain(line);
    expect(mark).toContain('<circle');
  });

  it('has a versioned address, because Chrome keeps the old app icon under an old one', () => {
    const { icons, shortcuts } = JSON.parse(readFileSync('public/manifest.json', 'utf8')) as {
      icons: { src: string }[];
      shortcuts: { icons: { src: string }[] }[];
    };
    const worker = readFileSync('public/sw.js', 'utf8');
    for (const { src } of [...icons, ...shortcuts.flatMap((shortcut) => shortcut.icons)]) {
      expect(src).toMatch(/\?v=\d+$/);
      expect(worker).toContain(`'${src.replace('icons/', '')}'`);
    }
  });

  it('uses flat colors, because SVG skips box gradients on straight strokes', () => {
    for (const file of ['src/components/AppLogo.tsx', 'public/icons/app-icon.svg']) {
      expect(readFileSync(file, 'utf8')).not.toContain('Gradient');
    }
  });
});
