import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { AutoSaveStatus } from './AutoSaveStatus';

const view = { isDirty: false, handleDiscardHeld: vi.fn(), t: (key: string) => key };
let saveFailed = false;

vi.mock('./SettingsViewContext', () => ({ useSettingsView: () => view }));
vi.mock('../../store/hooks', () => ({ useAppSelector: () => saveFailed }));

describe('AutoSaveStatus', () => {
  it('states that changes are saved and offers nothing to discard', () => {
    view.isDirty = false;
    saveFailed = false;
    render(<AutoSaveStatus />);

    expect(screen.getByRole('status')).toHaveTextContent('settings.autosave.on');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lets the user discard input that is not applied', () => {
    view.isDirty = true;
    saveFailed = false;
    render(<AutoSaveStatus />);

    expect(screen.getByRole('status')).toHaveTextContent('settings.autosave.held');
    fireEvent.click(screen.getByRole('button', { name: 'settings.autosave.discard' }));
    expect(view.handleDiscardHeld).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveFocus();
  });

  it('keeps naming held input while a write has failed', () => {
    view.isDirty = true;
    saveFailed = true;
    render(<AutoSaveStatus />);

    expect(screen.getByRole('alert')).toHaveTextContent('settings.autosave.failed');
    expect(screen.getByRole('status')).toHaveTextContent('settings.autosave.held');
  });

  it('announces a failed write as an alert', () => {
    view.isDirty = false;
    saveFailed = true;
    render(<AutoSaveStatus />);

    expect(screen.getByRole('alert')).toHaveTextContent('settings.autosave.failed');
  });
});
