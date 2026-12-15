import { createContext, useContext, useState, type ReactNode } from 'react';

import type { Enums } from '@/lib/database.types';
import type { SlotDraft } from '@/domain/schedule';

/** Answers collected across the onboarding screens, saved together at the end. */
export type OnboardingDraft = {
  firstName: string;
  birthYear: string;
  discipline: Enums<'discipline'> | null;
  /** True once the parent has picked a program or "Not listed". */
  programPicked: boolean;
  programCode: string | null;
  levelCode: string | null;
  clubName: string;
  clubCity: string;
  coaches: string[];
  slots: SlotDraft[];
};

const empty: OnboardingDraft = {
  firstName: '',
  birthYear: '',
  discipline: null,
  programPicked: false,
  programCode: null,
  levelCode: null,
  clubName: '',
  clubCity: '',
  coaches: [],
  slots: [],
};

type DraftContextValue = {
  draft: OnboardingDraft;
  update: (patch: Partial<OnboardingDraft>) => void;
};

const DraftContext = createContext<DraftContextValue | null>(null);

export function OnboardingDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<OnboardingDraft>(empty);
  const update = (patch: Partial<OnboardingDraft>) => setDraft((d) => ({ ...d, ...patch }));
  return <DraftContext.Provider value={{ draft, update }}>{children}</DraftContext.Provider>;
}

export function useOnboardingDraft(): DraftContextValue {
  const value = useContext(DraftContext);
  if (!value) throw new Error('useOnboardingDraft must be used inside OnboardingDraftProvider');
  return value;
}
