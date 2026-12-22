import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { View } from '../../types/ui';

interface NotificationState {
  id: number;
  message: string;
  type: 'success' | 'error';
}

interface UiState {
  currentView: View;
  notification: NotificationState | null;
  isSettingsDirty: boolean;
  settingsSaveFailed: boolean;
  pendingNavigation: View | null;
  isCommandPaletteOpen: boolean;
  commandPaletteSuppressed: boolean;
}

const initialState: UiState = {
  currentView: 'home',
  notification: null,
  isSettingsDirty: false,
  settingsSaveFailed: false,
  pendingNavigation: null,
  isCommandPaletteOpen: false,
  commandPaletteSuppressed: false,
};

export const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setCurrentView: (state, action: PayloadAction<View>) => {
      state.currentView = action.payload;
    },
    setNotification: (state, action: PayloadAction<NotificationState | null>) => {
      state.notification = action.payload;
    },
    setIsSettingsDirty: (state, action: PayloadAction<boolean>) => {
      state.isSettingsDirty = action.payload;
    },
    setSettingsSaveFailed: (state, action: PayloadAction<boolean>) => {
      state.settingsSaveFailed = action.payload;
    },
    setPendingNavigation: (state, action: PayloadAction<View | null>) => {
      state.pendingNavigation = action.payload;
    },
    setCommandPaletteSuppressed: (state, action: PayloadAction<boolean>) => {
      state.commandPaletteSuppressed = action.payload;
      if (action.payload) {
        state.isCommandPaletteOpen = false;
      }
    },
    setIsCommandPaletteOpen: (state, action: PayloadAction<boolean>) => {
      if (action.payload && state.commandPaletteSuppressed) {
        return;
      }
      state.isCommandPaletteOpen = action.payload;
    },
  },
});

export const {
  setCurrentView,
  setNotification,
  setIsSettingsDirty,
  setSettingsSaveFailed,
  setPendingNavigation,
  setCommandPaletteSuppressed,
  setIsCommandPaletteOpen,
} = uiSlice.actions;

export default uiSlice.reducer;
