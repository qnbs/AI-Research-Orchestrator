import type { jsPDF } from 'jspdf';
import { BRAND_MARK_COLORS } from './brand';

type Point = [number, number];

/** The tube with its two lenses, before it is moved and tilted: x, y, width, height, corner. */
const TUBE_RECTS: [number, number, number, number, number][] = [
  [-8.5, 0, 17, 8, 2.5],
  [-6.5, 10, 13, 25, 2.5],
  [-7.5, 41, 5.5, 8, 1.5],
  [2, 41, 5.5, 6, 1.5],
];
const TUBE_CONE: Point[] = [
  [-9, 37],
  [9, 37],
  [6, 42],
  [-6, 42],
];
const TILT = (-20 * Math.PI) / 180;

/** Draws the app icon, the same shapes as `public/icons/app-icon.svg`, as vectors. */
export function drawPdfBrandMark(doc: jsPDF, left: number, top: number, size: number): void {
  const tile = size / 100;
  // The drawing sits in the tile at 80 %.
  const scale = tile * 0.8;
  const place = ([x, y]: Point): Point => [
    left + 10 * tile + x * scale,
    top + 9 * tile + y * scale,
  ];
  const placeTube = ([x, y]: Point): Point =>
    place([
      30 + x * Math.cos(TILT) - y * Math.sin(TILT),
      9 + x * Math.sin(TILT) + y * Math.cos(TILT),
    ]);
  const polygon = (points: Point[], corner: number): void => {
    const [start, ...rest] = points.map(placeTube);
    const steps = rest.map(([x, y], i): Point => {
      const [fromX, fromY] = i === 0 ? start : placeTube(points[i]);
      return [x - fromX, y - fromY];
    });
    // A round outline in the fill color gives the round corners.
    if (corner > 0) doc.setLineWidth(corner * 2 * scale);
    doc.lines(steps, start[0], start[1], [1, 1], corner > 0 ? 'FD' : 'F', true);
  };

  const lineWidth = doc.getLineWidth();
  const drawColor = doc.getDrawColor();
  doc.saveGraphicsState();
  doc.setFillColor(BRAND_MARK_COLORS.tile);
  doc.roundedRect(left, top, size, size, 20 * tile, 20 * tile, 'F');

  doc.setDrawColor(BRAND_MARK_COLORS.stand);
  doc.setLineCap('round').setLineJoin('round');
  doc.setLineWidth(6.5 * scale);
  const stroke = (from: Point, ...steps: number[][]): void => {
    const [x, y] = place(from);
    doc.lines(
      steps.map((step) => step.map((value) => value * scale)),
      x,
      y,
      [1, 1],
      'S',
    );
  };
  stroke([20, 88], [60, 0]);
  stroke([32, 88], [0, -8]);
  stroke([26, 70], [30, 0]);
  // The quadratic curve of the arm, written as a cubic one.
  stroke([52, 31], [12, 10], [8 / 3, 8 / 3, 4, 17 / 3, 4, 9], [0, 38]);

  doc.setFillColor(BRAND_MARK_COLORS.accent).setDrawColor(BRAND_MARK_COLORS.accent);
  for (const [x, y, width, height, corner] of TUBE_RECTS) {
    const right = x + width - corner;
    const bottom = y + height - corner;
    polygon(
      [
        [x + corner, y + corner],
        [right, y + corner],
        [right, bottom],
        [x + corner, bottom],
      ],
      corner,
    );
  }
  polygon(TUBE_CONE, 0);
  const [jointX, jointY] = place([68, 60]);
  doc.circle(jointX, jointY, 7.5 * scale, 'F');
  doc.restoreGraphicsState();
  // jsPDF writes its own copy of these settings on every new page.
  doc.setLineWidth(lineWidth).setDrawColor(drawColor).setLineCap('butt').setLineJoin('miter');
}
