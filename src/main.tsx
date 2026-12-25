import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter as Router } from 'react-router-dom';
import App from './App.tsx';
import './index.css';
import './components/studio/studioLayout.css';
import './components/explore/exploreNavigation.css';
import './styles/classicLightVisualFixes.css';
import './styles/exploreProfileHeroParity.css';
import './components/studio/tabletTouchPacedContent';
import './services/userDomainSyncService';
import { startPreviewVersionSignal } from './services/versionSignalService';
import { startAppUpdateNotice } from './services/appUpdateNotice';
import { installChunkLoadRecovery } from './services/chunkLoadRecovery';
import { installExploreRevisionRequestCache } from './services/exploreRevisionRequestCache';
import { startExploreFollowPendingResume681 } from './services/exploreFollowPendingResume681';
import { installExploreDormantResumeClock424 } from './services/exploreDormantResume424';
import { hydrateLargeCacheStore } from './lib/largeCacheStore';
import { initAnimationScale } from './lib/animationScale';

installChunkLoadRecovery();
initAnimationScale();
installExploreRevisionRequestCache();
installExploreDormantResumeClock424();
// Recovery happens on any route, and is idle unless a real follow intent exists.
startExploreFollowPendingResume681();
void startPreviewVersionSignal();
startAppUpdateNotice();

// Large display caches (Music Note list, recent songs) live in IndexedDB, not localStorage.
// Load them into memory before the first render so synchronous readers see them. Bounded wait;
// on failure or timeout the app keeps using localStorage exactly as before.
void hydrateLargeCacheStore().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Router>
        <App />
      </Router>
    </StrictMode>,
  );
});
