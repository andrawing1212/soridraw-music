import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { auth } from '../src/firebase';
import { GlobalPlayerProvider } from '../src/contexts/GlobalPlayerContext';
import SunoLibraryPage from '../src/pages/SunoLibraryPage';
import '../src/index.css';
import '../src/components/studio/studioLayout.css';
import '../src/components/explore/exploreNavigation.css';
import '../src/styles/classicLightVisualFixes.css';

const syntheticUser = {
  uid: 'LOCAL_QA_SYNTHETIC_LIBRARY_USER_NOT_REAL',
  email: 'qa-synthetic@example.invalid',
  displayName: 'Local QA fixture',
  emailVerified: true,
  isAnonymous: false,
  getIdToken: async () => '',
  getIdTokenResult: async () => ({ token: '', claims: {}, expirationTime: '', authTime: '', issuedAtTime: '', signInProvider: null }),
  providerData: [],
} as any;

(async () => {
  // Isolated browser context only: never authenticate to Firebase or obtain a real token.
  await auth.authStateReady();
  const fakeAuth = auth as any;
  Object.defineProperty(fakeAuth, 'currentUser', {
    configurable: true, writable: true, value: syntheticUser,
  });
  fakeAuth.onAuthStateChanged = (listener: (user: any) => void) => {
    queueMicrotask(() => listener(syntheticUser));
    return () => {};
  };
  (window as any).__librarySyntheticFixture = {
    initialized: true, syntheticIdentity: true, uidSuffix: 'NOT_REAL',
  };
  createRoot(document.getElementById('root')!).render(
    <MemoryRouter initialEntries={['/suno-library']}>
      <GlobalPlayerProvider>
        <SunoLibraryPage appUser={syntheticUser} />
      </GlobalPlayerProvider>
    </MemoryRouter>,
  );
})().catch((error) => {
  (window as any).__librarySyntheticFixture = {
    initialized: false, error: String(error?.name || 'Error'),
  };
  console.error('LIBRARY_SYNTHETIC_FIXTURE_ERROR', error?.name);
});
