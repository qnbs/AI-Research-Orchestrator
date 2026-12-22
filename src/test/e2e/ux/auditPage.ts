import type { Page } from '@playwright/test';

export interface ContrastFailure {
  /** Tag plus color-related classes; identifies the defect without quoting page text. */
  target: string;
  ratio: number;
  required: number;
}

export interface PageAudit {
  /** CSS px by which the document is wider than the viewport. */
  overflowPx: number;
  /** `h1` elements exposed to assistive technology, including visually hidden ones. */
  h1Total: number;
  /** `h1` elements a sighted user can see. */
  h1Visible: number;
  contrast: ContrastFailure[];
}

/**
 * Runs in the browser, so it must stay self-contained.
 *
 * Contrast is computed from composited computed styles: every ancestor's background and
 * opacity is applied from the text outwards. For gradients each color stop is tried and the
 * worst result counts. In charts, shapes painted behind a label count as its background, and so
 * do absolutely positioned siblings stacked below it, such as the pill of an active tab. Not covered:
 * pseudo-elements, background images, backdrop filters and hover or focus states.
 */
function auditDocument(): PageAudit {
  type Rgba = [number, number, number, number];
  type Pair = { fg: Rgba; bg: Rgba };
  const MAX_CANDIDATES = 24;

  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colorCache = new Map<string, Rgba>();
  // The canvas resolves every syntax a computed style can contain (rgb, oklch, color()).
  const parse = (value: string): Rgba => {
    const cached = colorCache.get(value);
    if (cached) return cached;
    let result: Rgba = [0, 0, 0, 0];
    if (ctx) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      result = [d[0], d[1], d[2], d[3] / 255];
    }
    colorCache.set(value, result);
    return result;
  };

  const over = (top: Rgba, bottom: Rgba): Rgba => {
    const a = top[3] + bottom[3] * (1 - top[3]);
    if (a === 0) return [0, 0, 0, 0];
    const mix = (i: 0 | 1 | 2) => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a;
    return [mix(0), mix(1), mix(2), a];
  };
  const fade = (c: Rgba, opacity: number): Rgba => [c[0], c[1], c[2], c[3] * opacity];
  const luminance = (c: Rgba): number => {
    const [r, g, b] = [c[0], c[1], c[2]].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratioOf = (pair: Pair): number => {
    const a = luminance(pair.fg);
    const b = luminance(pair.bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const gradientStops = (image: string): Rgba[] =>
    image.includes('gradient(')
      ? (
          image.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8}/gi) ?? []
        ).map(parse)
      : [];

  const isPainted = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) return false;
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const isInactive = (el: Element): boolean =>
    el.closest(':disabled, [aria-disabled="true"], [inert]') !== null;

  /** Fill of the chart shapes painted before `text` at its center, e.g. a treemap tile. */
  const shapesBehind = (text: SVGElement): Rgba => {
    let result: Rgba = [0, 0, 0, 0];
    const box = text.getBoundingClientRect();
    const center = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2);
    for (const shape of text.ownerSVGElement?.querySelectorAll('*') ?? []) {
      if (!(shape instanceof SVGGeometryElement)) continue;
      if (!(shape.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const matrix = shape.getScreenCTM();
      if (!matrix || !shape.isPointInFill(center.matrixTransform(matrix.inverse()))) continue;
      const style = getComputedStyle(shape);
      const opacity = Number(style.fillOpacity) * Number(style.opacity);
      result = over(fade(parse(style.fill), opacity), result);
    }
    return result;
  };

  /** Stacking level among siblings; static boxes are painted below positioned ones. */
  const stackLevel = (style: CSSStyleDeclaration): number =>
    style.zIndex !== 'auto' ? Number(style.zIndex) : style.position === 'static' ? -0.5 : 0;
  /** Backgrounds of absolutely positioned siblings that `node` is painted on top of. */
  const siblingsBehind = (node: Element, el: Element): Rgba => {
    let result: Rgba = [0, 0, 0, 0];
    const box = el.getBoundingClientRect();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const level = stackLevel(getComputedStyle(node));
    let isEarlier = true;
    for (const sibling of node.parentElement?.children ?? []) {
      if (sibling === node) {
        isEarlier = false;
        continue;
      }
      const style = getComputedStyle(sibling);
      if (style.position !== 'absolute' || style.visibility === 'hidden') continue;
      const siblingLevel = stackLevel(style);
      if (siblingLevel > level || (siblingLevel === level && !isEarlier)) continue;
      const area = sibling.getBoundingClientRect();
      if (x < area.left || x > area.right || y < area.top || y > area.bottom) continue;
      result = over(fade(parse(style.backgroundColor), Number(style.opacity)), result);
    }
    return result;
  };

  const worstRatio = (el: Element): number => {
    const own = getComputedStyle(el);
    const isSvg = el instanceof SVGElement;
    const clipped = own.backgroundClip === 'text' || own.webkitBackgroundClip === 'text';
    const foregrounds = clipped
      ? gradientStops(own.backgroundImage)
      : [parse(isSvg ? own.fill : own.webkitTextFillColor || own.color)];
    let pairs: Pair[] = foregrounds
      .filter((fg) => fg[3] > 0)
      .map((fg) => {
        const bg: Rgba = isSvg ? shapesBehind(el) : [0, 0, 0, 0];
        return { fg: over(fg, bg), bg };
      });

    for (let node: Element | null = el; node; node = node.parentElement) {
      const style = node === el ? own : getComputedStyle(node);
      const color = parse(style.backgroundColor);
      const stops = node === el && clipped ? [] : gradientStops(style.backgroundImage);
      // A gradient covers the background color, so the bare color is only visible without one.
      const layers = stops.length > 0 ? stops.map((stop) => over(stop, color)) : [color];
      const opacity = Number(style.opacity);
      const behind = siblingsBehind(node, el);
      const seen = new Map<string, Pair>();
      for (const pair of pairs) {
        for (const layer of layers) {
          const next: Pair = {
            fg: over(fade(over(pair.fg, layer), opacity), behind),
            bg: over(fade(over(pair.bg, layer), opacity), behind),
          };
          seen.set(JSON.stringify([next.fg, next.bg].map((c) => c.map((v) => v.toFixed(2)))), next);
        }
      }
      pairs = [...seen.values()];
      if (pairs.length > MAX_CANDIDATES) {
        pairs = pairs.sort((a, b) => ratioOf(a) - ratioOf(b)).slice(0, MAX_CANDIDATES);
      }
    }
    const page: Rgba = [255, 255, 255, 1];
    return Math.min(
      Number.POSITIVE_INFINITY,
      ...pairs.map((p) => ratioOf({ fg: over(p.fg, page), bg: over(p.bg, page) })),
    );
  };

  const describe = (el: Element): string => {
    const classes = [...el.classList]
      .filter((c) => /^(text-|bg-|fill-|opacity-|brand-|btn-|banner-|recharts-)/.test(c))
      .sort();
    if (classes.length > 0) return [el.tagName.toLowerCase(), ...classes].join('.');
    const parent = el.parentElement;
    return parent && parent !== document.body
      ? `${describe(parent)} > ${el.tagName.toLowerCase()}`
      : el.tagName.toLowerCase();
  };

  const failures = new Map<string, ContrastFailure>();
  const visited = new Set<Element>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!el || visited.has(el)) continue;
    // Symbols and emoji are not text for SC 1.4.3.
    if (!/[\p{L}\p{N}]/u.test(walker.currentNode.textContent ?? '')) continue;
    visited.add(el);
    if (/^(SCRIPT|STYLE|NOSCRIPT|OPTION|TITLE)$/i.test(el.tagName)) continue;
    if (!isPainted(el) || isInactive(el)) continue;
    const style = getComputedStyle(el);
    const size = Number.parseFloat(style.fontSize);
    const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const required = isLarge ? 3 : 4.5;
    const ratio = Math.round(worstRatio(el) * 100) / 100;
    if (ratio >= required) continue;
    const target = describe(el);
    const known = failures.get(target);
    if (!known || ratio < known.ratio) failures.set(target, { target, ratio, required });
  }

  const root = document.documentElement;
  const headings = [...document.querySelectorAll('h1')].filter(
    (h) => h.checkVisibility({ visibilityProperty: true }) && !h.closest('[aria-hidden="true"]'),
  );
  return {
    overflowPx: Math.max(0, root.scrollWidth - root.clientWidth),
    h1Total: headings.length,
    h1Visible: headings.filter(isPainted).length,
    contrast: [...failures.values()].sort((a, b) => a.target.localeCompare(b.target)),
  };
}

export const auditPage = (page: Page): Promise<PageAudit> => page.evaluate(auditDocument);
