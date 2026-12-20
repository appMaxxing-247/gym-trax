import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { loadCoached, type CoachedAthlete } from '@/data/coaching';
import { ensureFamily, findFamily, loadAthletes, type Athlete } from '@/data/family';
import { errorMessage } from '@/lib/errors';

/** Which side of the app is showing: the family's log, or the coach's athletes. */
export type View = 'family' | 'coach';

type FamilyState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** Null until the user sets up a family (coaches may never have one). */
  familyId: string | null;
  athletes: Athlete[];
  /** Athletes this account coaches through accepted invites. */
  coached: CoachedAthlete[];
  /** The view to show, adjusted to what the account has (see `effectiveView`). */
  view: View;
  setView: (view: View) => void;
  error: string | null;
  /** Creates the family (the parent path on the welcome screen). */
  startFamily: () => Promise<void>;
  /** Reloads athletes and coached athletes without going back to the loading state. */
  refresh: () => Promise<void>;
  retry: () => void;
};

const FamilyContext = createContext<FamilyState | null>(null);

/**
 * A family view needs a family; a coach view needs coached athletes. Falls back to the other
 * side when the preferred one isn't there, so a parent-only or coach-only account just works.
 */
export function effectiveView(preferred: View | null, hasFamily: boolean, onboarded: boolean, isCoach: boolean): View {
  if (preferred === 'coach' && isCoach) return 'coach';
  if (preferred === 'family' && hasFamily) return 'family';
  if (onboarded) return 'family';
  if (isCoach) return 'coach';
  return 'family';
}

/**
 * Loads the signed-in user's family (if any), its athletes, and the athletes they coach.
 * Give it `key={userId}` so a different user starts from fresh state.
 */
export function FamilyProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [status, setStatus] = useState<FamilyState['status']>(userId ? 'loading' : 'idle');
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [coached, setCoached] = useState<CoachedAthlete[]>([]);
  const [preferred, setPreferred] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const [id, coaching] = await Promise.all([findFamily(userId), loadCoached(userId)]);
        const list = id ? await loadAthletes(id) : [];
        if (cancelled) return;
        setFamilyId(id);
        setAthletes(list);
        setCoached(coaching);
        setStatus('ready');
      } catch (e) {
        if (cancelled) return;
        setError(errorMessage(e, 'Could not load your account.'));
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const [list, coaching] = await Promise.all([
      familyId ? loadAthletes(familyId) : Promise.resolve([]),
      loadCoached(userId),
    ]);
    setAthletes(list);
    setCoached(coaching);
  }, [familyId, userId]);

  const startFamily = useCallback(async () => {
    const id = await ensureFamily();
    setFamilyId(id);
    setAthletes(await loadAthletes(id));
    setPreferred('family');
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  const view = effectiveView(preferred, familyId !== null, athletes.length > 0, coached.length > 0);

  return (
    <FamilyContext.Provider
      value={{ status, familyId, athletes, coached, view, setView: setPreferred, error, startFamily, refresh, retry }}
    >
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily(): FamilyState {
  const value = useContext(FamilyContext);
  if (!value) throw new Error('useFamily must be used inside FamilyProvider');
  return value;
}

/** Every athlete this account can see: its family's and the ones it coaches. */
export function useAllAthletes(): Athlete[] {
  const { athletes, coached } = useFamily();
  // Memoized: screens use this list in effect dependencies.
  return useMemo(
    () => [...athletes, ...coached.map((c) => c.athlete).filter((a) => !athletes.some((x) => x.id === a.id))],
    [athletes, coached],
  );
}
