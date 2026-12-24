import { readFileSync } from 'node:fs';
import { jsPDF } from 'jspdf';
import { describe, expect, it } from 'vitest';
import { BRAND_MARK_COLORS } from './brand';
import { drawPdfBrandMark } from './pdfBrandMark';

/** A color as jsPDF writes it, for areas (`rg`) and lines (`RG`). */
const operator = (hex: string): RegExp => {
  const parts = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(2));
  return new RegExp(`^${parts.join(' ')} rg$`, 'im');
};

describe('drawPdfBrandMark', () => {
  it('uses the colors of the app icon', () => {
    const icon = readFileSync('public/icons/app-icon.svg', 'utf8');
    for (const color of Object.values(BRAND_MARK_COLORS)) expect(icon).toContain(color);
  });

  it('draws the mark as vectors and leaves the colors of the page as they were', () => {
    const doc = new jsPDF({ unit: 'pt', compress: false });
    drawPdfBrandMark(doc, 10, 10, 32);
    const pdf = doc.output();
    for (const color of Object.values(BRAND_MARK_COLORS)) expect(pdf).toMatch(operator(color));
    const drawing = pdf.slice(pdf.indexOf('stream'), pdf.indexOf('endstream'));
    expect(drawing.match(/^q$/gm)).toHaveLength(drawing.match(/^Q$/gm)?.length ?? -1);
  });

  it('leaves lines and areas of the next page as they were', () => {
    const nextPage = (withMark: boolean): string => {
      const doc = new jsPDF({ compress: false });
      if (withMark) drawPdfBrandMark(doc, 10, 10, 28);
      doc.addPage();
      doc.line(10, 10, 100, 10).rect(10, 20, 30, 30, 'F');
      const pdf = doc.output();
      const page = pdf.slice(pdf.lastIndexOf('\nstream'), pdf.lastIndexOf('endstream'));
      return page.replace(/^0\. G$/m, '0 G'); // The same black, written differently.
    };
    expect(nextPage(true)).toBe(nextPage(false));
  });
});
