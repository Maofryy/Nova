import './styles/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { db } from './db/db';
import { trackAppOpen } from './services/actions';
import { applyTheme, watchSystemTheme } from './theme';

applyTheme();
watchSystemTheme();
trackAppOpen();
// Demande au navigateur de ne pas effacer les données locales.
void navigator.storage?.persist?.().catch(() => undefined);
void db.open();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
