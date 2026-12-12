import { RefreshCw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { BottomNav } from './components/BottomNav';
import { LogoMark, ToastProvider } from './components/ui';
import { StoreProvider, useStore } from './hooks/store';
import { Bilan } from './pages/Bilan';
import { CertDetail } from './pages/CertDetail';
import { ImportPage } from './pages/Import';
import { Onboarding } from './pages/Onboarding';
import { Parcours } from './pages/Parcours';
import { Planning } from './pages/Planning';
import { Progress } from './pages/Progress';
import { SessionPage } from './pages/Session';
import { SettingsPage } from './pages/Settings';
import { Today } from './pages/Today';
import { reconcile } from './services/actions';
import { requestSync } from './services/google';

const NO_NAV = ['/demarrage', '/session', '/bilan', '/import'];

function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div style={{ padding: '8px 16px 0' }}>
      <div className="banner info">
        <RefreshCw size={18} />
        <div className="grow small">Une nouvelle version de Nova est prête.</div>
        <button className="btn sm" onClick={() => updateServiceWorker(true)}>
          Mettre à jour
        </button>
      </div>
    </div>
  );
}

function Shell() {
  const store = useStore();
  const location = useLocation();
  const reconciled = useRef(false);

  // Chaque page s'ouvre en haut.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!store.ready || !store.settings.onboarded || reconciled.current) return;
    reconciled.current = true;
    void reconcile().then(() => requestSync());
  }, [store.ready, store.settings.onboarded]);

  // Chaque jour, compléter le planning glissant.
  const day = store.now.toDateString();
  useEffect(() => {
    if (store.ready && store.settings.onboarded) void reconcile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  if (!store.ready) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
        <div className="backdrop" />
        <LogoMark size={56} />
      </div>
    );
  }

  const onboarding = location.pathname.startsWith('/demarrage');
  if (!store.settings.onboarded && !onboarding) return <Navigate to="/demarrage" replace />;
  const hideNav = NO_NAV.some((p) => location.pathname.startsWith(p));

  return (
    <div className={`app${hideNav ? ' no-nav' : ''}`}>
      <div className="backdrop" aria-hidden />
      <UpdateBanner />
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/demarrage" element={<Onboarding />} />
        <Route path="/session" element={<SessionPage />} />
        <Route path="/bilan/:id" element={<Bilan />} />
        <Route path="/planning" element={<Planning />} />
        <Route path="/parcours" element={<Parcours />} />
        <Route path="/parcours/:code" element={<CertDetail />} />
        <Route path="/progres" element={<Progress />} />
        <Route path="/reglages" element={<SettingsPage />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!hideNav && <BottomNav />}
    </div>
  );
}

export function App() {
  return (
    <HashRouter>
      <StoreProvider>
        <ToastProvider>
          <Shell />
        </ToastProvider>
      </StoreProvider>
    </HashRouter>
  );
}
