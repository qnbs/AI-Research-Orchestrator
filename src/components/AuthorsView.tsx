import React from 'react';
import { AuthorProfile } from '../types';
import { useTranslation } from '../hooks/useTranslation';
import { useAuthorsViewLogic } from './authors/useAuthorsViewLogic';
import { AuthorsViewProvider } from './authors/AuthorsViewContext';
import {
  LandingView,
  FeaturedAuthorsView,
  DisambiguationView,
  AuthorProfileView,
} from './authors/AuthorsSubComponents';
import { LoadingIndicator } from './LoadingIndicator';
import { PageHeader } from './ui/PageHeader';
import { useAuthorsView } from './authors/AuthorsViewContext';

interface AuthorsViewProps {
  initialProfile: AuthorProfile | null;
  onViewedInitialProfile: () => void;
}

const AuthorsViewContent: React.FC = () => {
  const { view, isLoading, loadingPhase, authorLoadingPhases, authorPhaseDetails } =
    useAuthorsView();
  const { t } = useTranslation();
  // A profile has its own heading, the name of the author.
  const header = <PageHeader title={t('authors.title')} description={t('authors.subtitle')} />;

  if (isLoading) {
    return (
      <>
        {header}
        <LoadingIndicator
          title={t('authors.loading.title')}
          phase={loadingPhase}
          phases={authorLoadingPhases}
          phaseDetails={authorPhaseDetails}
          footerText={t('authors.loading.footer')}
          swipeHintText={t('authors.loading.swipe_hint')}
        />
      </>
    );
  }

  switch (view) {
    case 'disambiguation':
      return (
        <>
          {header}
          <DisambiguationView />
        </>
      );
    case 'profile':
      return <AuthorProfileView />;
    case 'landing':
    default:
      return (
        <div>
          {header}
          <div className="space-y-12">
            <LandingView />
            <div className="my-12 h-px w-1/2 mx-auto bg-border"></div>
            <FeaturedAuthorsView />
          </div>
        </div>
      );
  }
};

const AuthorsView: React.FC<AuthorsViewProps> = (props) => {
  const logic = useAuthorsViewLogic(props.initialProfile, props.onViewedInitialProfile);

  return (
    <AuthorsViewProvider value={logic}>
      <div className="max-w-6xl mx-auto animate-fadeIn">
        <AuthorsViewContent />
      </div>
    </AuthorsViewProvider>
  );
};

export default AuthorsView;
