import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { ensureFamily, loadAthletes, type Athlete } from '@/data/family';
import { errorMessage } from '@/lib/errors';

type FamilyState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  familyId: string | null;
  athletes: Athlete[];
  error: string | null;
  /** Reloads athletes without going back to the loading state. */
  refresh: () => Promise<void>;
  retry: () => void;
};

const FamilyContext = createContext<FamilyState | null>(null);

/**
 * Loads (and on first sign-in creates) the signed-in user's family and its athletes.
 * Give it `key={userId}` so a different user starts from fresh state.
 */
export function FamilyProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [status, setStatus] = useState<FamilyState['status']>(userId ? 'loading' : 'idle');
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const id = await ensureFamily();
        const list = await loadAthletes(id);
        if (cancelled) return;
        setFamilyId(id);
        setAthletes(list);
        setStatus('ready');
      } catch (e) {
        if (cancelled) return;
        setError(errorMessage(e, 'Could not load your family.'));
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const refresh = useCallback(async () => {
    if (familyId) setAthletes(await loadAthletes(familyId));
  }, [familyId]);

  const retry = useCallback(() => {
    setStatus('loading');
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  return (
    <FamilyContext.Provider value={{ status, familyId, athletes, error, refresh, retry }}>
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily(): FamilyState {
  const value = useContext(FamilyContext);
  if (!value) throw new Error('useFamily must be used inside FamilyProvider');
  return value;
}
