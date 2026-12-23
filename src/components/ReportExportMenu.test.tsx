import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReportExportMenu } from './ReportExportMenu';

vi.mock('../hooks/useTranslation', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const open = () => {
  const onSelect = vi.fn();
  render(<ReportExportMenu onSelect={onSelect} />);
  fireEvent.click(screen.getByRole('button', { name: 'report.export' }));
  return onSelect;
};

describe('ReportExportMenu', () => {
  it.each([
    ['report.export.pdf', 'pdf'],
    ['report.export.csv', 'csv'],
    ['report.export.insightsCsv', 'insights'],
  ])('%s selects %s and closes the menu', (label, type) => {
    const onSelect = open();
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(onSelect).toHaveBeenCalledWith(type);
    expect(screen.queryByRole('button', { name: label })).toBeNull();
  });

  it('closes with a click elsewhere, not with one inside', () => {
    open();
    fireEvent.mouseDown(screen.getByRole('button', { name: 'report.export.pdf' }));
    expect(screen.getByRole('button', { name: 'report.export.pdf' })).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('button', { name: 'report.export.pdf' })).toBeNull();
  });
});
