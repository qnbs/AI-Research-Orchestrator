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
 * opacity is applied from the text outwards. Gradients are sampled at and between their stops and
 * the worst result counts, wherever the text sits on them. Displayed form values count as text. In charts, shapes painted behind a label count as its background, and so
 * do absolutely positioned siblings stacked below it, such as the pill of an active tab. Not covered:
 * pseudo-elements, background images, backdrop filters and hover or focus states.
 */
function auditDocument(): PageAudit {
  type Rgba = [number, number, number, number];
  type Pair = { fg: Rgba; bg: Rgba };
  const GRADIENT_STEPS = 16;
  const CLEAR: Rgba = [0, 0, 0, 0];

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
  /** Colors that differ by less than one 8-bit step look the same. */
  const colorKey = (c: Rgba): string =>
    `${c.slice(0, 3).map(Math.round).join()},${c[3].toFixed(2)}`;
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
  /** Browsers interpolate gradients with premultiplied alpha. */
  const blend = (from: Rgba, to: Rgba, share: number): Rgba => {
    const a = from[3] * (1 - share) + to[3] * share;
    if (a === 0) return [0, 0, 0, 0];
    const mix = (i: 0 | 1 | 2) => (from[i] * from[3] * (1 - share) + to[i] * to[3] * share) / a;
    return [mix(0), mix(1), mix(2), a];
  };
  type Stop = { color: Rgba; positions: string[] };
  const parseStops = (gradient: string): Stop[] =>
    [
      ...gradient.matchAll(
        /((?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8})((?:\s+-?[\d.]+(?:%|[a-z]+))*)/gi,
      ),
    ].map(([, color, positions]) => ({
      color: parse(color),
      positions: positions.trim().split(/\s+/).filter(Boolean),
    }));
  /** `#000 50%, #fff 50%` or `#fff 0%` after 50%: the color jumps, nothing lies between. */
  const isHardEdge = (from: Stop, to: Stop): boolean => {
    const [end, start] = [from.positions.at(-1), to.positions[0]];
    if (end === undefined || start === undefined) return false;
    const unit = (position: string) => position.replace(/^-?[\d.]+/, '');
    return unit(end) === unit(start) && Number.parseFloat(start) <= Number.parseFloat(end);
  };
  const sampleGradient = (stops: Stop[]): Rgba[] =>
    stops.flatMap((stop, index) => {
      const next = stops[index + 1];
      if (!next || isHardEdge(stop, next)) return [stop.color];
      return Array.from({ length: GRADIENT_STEPS }, (_, step) =>
        blend(stop.color, next.color, step / GRADIENT_STEPS),
      );
    });
  const unique = (colors: Rgba[]): Rgba[] => [
    ...new Map(colors.map((color) => [colorKey(color), color])).values(),
  ];
  /** Every color the layered gradients can show; CSS paints the first layer on top. */
  const gradientColors = (image: string): Rgba[] => {
    const layers = image.split('gradient(').slice(1).map(parseStops).map(sampleGradient);
    return layers.reduceRight<Rgba[]>(
      (below, layer) =>
        below.length === 0
          ? layer
          : unique(layer.flatMap((top) => below.map((bottom) => over(top, bottom)))),
      [],
    );
  };

  const isPainted = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) return false;
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const isInactive = (el: Element): boolean =>
    el.closest(':disabled, [aria-disabled="true"]') !== null ||
    // Closed sections are inert, but they are printed.
    (!matchMedia('print').matches && el.closest('[inert]') !== null);

  /** What the chart paints at the center of `text` before `text` itself, e.g. a treemap tile. */
  const shapesBehind = (text: SVGElement): Rgba => {
    const box = text.getBoundingClientRect();
    const center = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2);
    const ownFill = (el: Element, style: CSSStyleDeclaration): Rgba => {
      if (!(el instanceof SVGGeometryElement) || style.visibility !== 'visible') return CLEAR;
      const matrix = el.getScreenCTM();
      if (!matrix || !el.isPointInFill(center.matrixTransform(matrix.inverse()))) return CLEAR;
      return fade(parse(style.fill), Number(style.fillOpacity));
    };
    /** Children are composited first, then the opacity of their group applies once. */
    const paint = (el: Element): Rgba => {
      if (/^(defs|clipPath|mask|marker|pattern|symbol)$/.test(el.tagName)) return CLEAR;
      const style = getComputedStyle(el);
      const result = [...el.children]
        .filter((child) => child.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING)
        .reduce<Rgba>((below, child) => over(paint(child), below), ownFill(el, style));
      // `compose` applies the opacity of ancestors that also contain the text.
      return el.contains(text) ? result : fade(result, Number(style.opacity));
    };
    return text.ownerSVGElement ? paint(text.ownerSVGElement) : CLEAR;
  };

  /** Stacking level among siblings; static boxes are painted below positioned ones. */
  const stackLevel = (style: CSSStyleDeclaration): number =>
    style.zIndex !== 'auto' ? Number(style.zIndex) : style.position === 'static' ? -0.5 : 0;
  const isBelow = (sibling: Element, node: Element): boolean => {
    const difference = stackLevel(getComputedStyle(sibling)) - stackLevel(getComputedStyle(node));
    if (difference !== 0) return difference < 0;
    return (sibling.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  };
  const isPositionedBox = (el: Element): boolean => {
    const style = getComputedStyle(el);
    return style.position === 'absolute' && style.visibility !== 'hidden';
  };
  const coversCenterOf = (box: Element, el: Element): boolean => {
    const [outer, inner] = [box.getBoundingClientRect(), el.getBoundingClientRect()];
    const dx = Math.abs(outer.x + outer.width / 2 - (inner.x + inner.width / 2));
    const dy = Math.abs(outer.y + outer.height / 2 - (inner.y + inner.height / 2));
    return dx <= outer.width / 2 && dy <= outer.height / 2;
  };
  const hasGradientText = (style: CSSStyleDeclaration): boolean =>
    style.backgroundClip === 'text' || style.webkitBackgroundClip === 'text';
  const textColors = (el: Element, style: CSSStyleDeclaration): Rgba[] => {
    const stops = hasGradientText(style) ? gradientColors(style.backgroundImage) : [];
    if (stops.length > 0) return stops;
    if (el instanceof SVGElement) {
      return [fade(parse(style.fill), Number(style.fillOpacity))];
    }
    return [parse(style.webkitTextFillColor || style.color)];
  };
  /** The text colors of `el` on whatever is painted directly behind the glyphs. */
  const initialPairs = (el: Element): Pair[] => {
    const bg: Rgba = el instanceof SVGElement ? shapesBehind(el) : [0, 0, 0, 0];
    // Transparent text stays in: it blends into its background and is reported as 1:1.
    return textColors(el, getComputedStyle(el)).map((fg) => ({ fg: over(fg, bg), bg }));
  };
  const backgroundLayers = (style: CSSStyleDeclaration): Rgba[] => {
    const color = parse(style.backgroundColor);
    const stops = hasGradientText(style) ? [] : gradientColors(style.backgroundImage);
    // A gradient covers the background color, so the bare color is only visible without one.
    return stops.length > 0 ? stops.map((stop) => over(stop, color)) : [color];
  };
  /** What absolutely positioned siblings below `node` can show; one color without gradients. */
  const siblingsBehind = (node: Element, el: Element): Rgba[] =>
    [...(node.parentElement?.children ?? [])]
      .filter((sibling) => sibling !== node && isPositionedBox(sibling))
      .filter((sibling) => isBelow(sibling, node) && coversCenterOf(sibling, el))
      .map((sibling) => getComputedStyle(sibling))
      // Paint order; the sort is stable, so equal levels keep document order.
      .sort((a, b) => stackLevel(a) - stackLevel(b))
      .reduce<Rgba[]>(
        (below, style) =>
          unique(
            backgroundLayers(style).flatMap((layer) =>
              below.map((color) => over(fade(layer, Number(style.opacity)), color)),
            ),
          ),
        [CLEAR],
      );
  /** Drops duplicates only: an ancestor can still turn any translucent pair into the worst one. */
  const distinctPairs = (pairs: Pair[]): Pair[] => [
    ...new Map(pairs.map((pair) => [`${colorKey(pair.fg)}|${colorKey(pair.bg)}`, pair])).values(),
  ];
  /** Paints the background and opacity of `node`, an ancestor of `el` or `el` itself. */
  const compose = (pairs: Pair[], node: Element, el: Element): Pair[] => {
    const style = getComputedStyle(node);
    const paint = (color: Rgba, layer: Rgba, behind: Rgba): Rgba =>
      over(fade(over(color, layer), Number(style.opacity)), behind);
    const layers = backgroundLayers(style);
    return distinctPairs(
      siblingsBehind(node, el).flatMap((behind) =>
        layers.flatMap((layer) =>
          pairs.map(({ fg, bg }) => ({
            fg: paint(fg, layer, behind),
            bg: paint(bg, layer, behind),
          })),
        ),
      ),
    );
  };

  const worstRatio = (el: Element): number => {
    let pairs = initialPairs(el);
    for (let node: Element | null = el; node; node = node.parentElement) {
      pairs = compose(pairs, node, el);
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

  const requiredRatio = (el: Element): number => {
    const style = getComputedStyle(el);
    const size = Number.parseFloat(style.fontSize);
    return size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
  };

  const failures = new Map<string, ContrastFailure>();
  const visited = new Set<Element>();
  const judge = (el: Element, text: string): void => {
    // Symbols and emoji are not text for SC 1.4.3.
    if (visited.has(el) || !/[\p{L}\p{N}]/u.test(text)) return;
    visited.add(el);
    if (!isPainted(el) || isInactive(el)) return;
    const required = requiredRatio(el);
    const exact = worstRatio(el);
    // Rounding is for the report only: 4.496 must not pass as 4.5.
    if (exact >= required) return;
    const ratio = Math.round(exact * 100) / 100;
    const target = describe(el);
    const known = failures.get(target);
    if (!known || ratio < known.ratio) failures.set(target, { target, ratio, required });
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!el || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TITLE|TEXTAREA)$/i.test(el.tagName)) continue;
    judge(el, walker.currentNode.textContent ?? '');
  }
  // Form values are no text nodes. Types that show no readable value are left out.
  const WITHOUT_TEXT = /^(checkbox|radio|range|color|file|hidden|image|password)$/;
  for (const field of document.querySelectorAll('input, textarea, select')) {
    if (field instanceof HTMLSelectElement) judge(field, field.selectedOptions[0]?.text ?? '');
    else if (field instanceof HTMLTextAreaElement) judge(field, field.value);
    else if (field instanceof HTMLInputElement && !WITHOUT_TEXT.test(field.type)) {
      judge(field, field.value);
    }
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
