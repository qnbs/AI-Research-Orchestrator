import React, { useEffect } from 'react';
import { SettingsProvider } from './contexts/SettingsContext';
import { PresetProvider } from './contexts/PresetContext';
import { KnowledgeBaseProvider } from './contexts/KnowledgeBaseContext';
import { OpenRouterSignInReturn } from './components/settings/OpenRouterSignIn';
import ErrorBoundary from './components/ErrorBoundary';
import { MemoizedAppLayout } from './app/AppLayout';
import { dismissBootSplash } from './lib/bootSplash';

const App: React.FC = () => {
  useEffect(() => {
    dismissBootSplash();
  }, []);

  return (
    <ErrorBoundary>
      <SettingsProvider>
        <OpenRouterSignInReturn />
        <PresetProvider>
          <KnowledgeBaseProvider>
            <MemoizedAppLayout />
          </KnowledgeBaseProvider>
        </PresetProvider>
      </SettingsProvider>
    </ErrorBoundary>
  );
};

export default App;
