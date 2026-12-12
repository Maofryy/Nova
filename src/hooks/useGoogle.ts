import { useEffect, useState } from 'react';
import { getSyncStatus, hasValidToken, subscribeGoogle, type SyncStatus } from '../services/google';

export function useGoogle(): { tokenValid: boolean; status: SyncStatus } {
  const [, force] = useState(0);
  useEffect(() => {
    const unsub = subscribeGoogle(() => force((n) => n + 1));
    // Le jeton expire au bout d'une heure : on rafraîchit l'affichage régulièrement.
    const id = setInterval(() => force((n) => n + 1), 60000);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, []);
  return { tokenValid: hasValidToken(), status: getSyncStatus() };
}
