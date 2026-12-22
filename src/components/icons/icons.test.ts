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
  paths: [...source.matchAll(/\bd="([^"]+)"/g)].map((match) => match[1]),
}));

describe('UI icons', () => {
  it('finds the icon components and their paths', () => {
    expect(icons.length).toBeGreaterThan(50);
    expect(icons.filter((icon) => icon.paths.length === 0).map((icon) => icon.name)).toEqual([]);
  });

  it('gives every icon its own drawing', () => {
    const byDrawing = new Map<string, string[]>();
    for (const { name, paths } of icons) {
      const drawing = paths.join('|');
      byDrawing.set(drawing, [...(byDrawing.get(drawing) ?? []), name]);
    }
    const duplicates = [...byDrawing.values()].filter((names) => names.length > 1);
    expect(duplicates).toEqual([]);
  });

  it('draws every icon on the same grid with the same stroke', () => {
    const deviating = icons.filter(
      ({ source }) =>
        !source.includes('viewBox="0 0 24 24"') ||
        !source.includes('stroke="currentColor"') ||
        [...source.matchAll(/strokeWidth=\{?"?([\d.]+)/g)].some((match) => match[1] !== '1.5'),
    );
    expect(deviating.map((icon) => icon.name)).toEqual([]);
  });
});

describe('logo gradient', () => {
  // SVG skips a bounding-box gradient on strokes without width or height.
  it.each(['src/components/AppLogo.tsx', 'public/icons/app-icon.svg'])(
    'is defined in user space in %s',
    (file) => {
      const source = readFileSync(file, 'utf8');
      const gradients = source.match(/<linearGradient[^>]*>/g) ?? [];
      expect(gradients).toHaveLength(1);
      expect(gradients[0]).toContain('gradientUnits="userSpaceOnUse"');
    },
  );
});
