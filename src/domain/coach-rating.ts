// What a coach rates on their own phone (coach_rate_practice). A coach sets only their own
// colors: the overall color if no other coach gave it, and any event no other coach rated.
// Pure, tested under Node.

export type CoachParticipation = 'full' | 'limited';

export type CoachDraft = {
  participation: CoachParticipation;
  sentiment: string | null;
  /** This coach's overall color. */
  rating: number | null;
  notes: string;
  /** This coach's event colors, by event code. */
  events: Record<string, { rating: number | null; notes: string }>;
};

type ExistingEntry = {
  participation: string | null;
  sentiment: string | null;
  rating: number | null;
  coach_id: string | null;
  events: readonly { event_code: string; rating: number; coach_id: string | null; notes: string | null }[];
};

/** Starts from the report as it stands: this coach's own colors, the shared practice details. */
export function coachDraftFrom(entry: ExistingEntry | null, myCoachId: string): CoachDraft {
  return {
    participation: entry?.participation === 'limited' ? 'limited' : 'full',
    sentiment: entry?.sentiment && entry.sentiment !== 'not_applicable' ? entry.sentiment : null,
    rating: entry && entry.coach_id === myCoachId ? entry.rating : null,
    notes: '',
    events: Object.fromEntries(
      (entry?.events ?? [])
        .filter((r) => r.coach_id === myCoachId)
        .map((r) => [r.event_code, { rating: r.rating, notes: r.notes ?? '' }]),
    ),
  };
}

/** Colors other coaches already gave: the overall color and events this coach can't change. */
export function takenByOthers(entry: ExistingEntry | null, myCoachId: string) {
  const overall = entry && entry.rating !== null && entry.coach_id !== null && entry.coach_id !== myCoachId
    ? { rating: entry.rating, coachId: entry.coach_id }
    : null;
  const events: Record<string, { rating: number; coachId: string }> = {};
  for (const r of entry?.events ?? []) {
    if (r.coach_id !== null && r.coach_id !== myCoachId) events[r.event_code] = { rating: r.rating, coachId: r.coach_id };
  }
  return { overall, events };
}

export function coachErrors(d: CoachDraft): string | null {
  const anyEvent = Object.values(d.events).some((e) => e.rating !== null);
  if (d.rating === null && !anyEvent) return 'Pick at least one color.';
  if (d.notes.length > 2000) return 'Keep the note under 2,000 characters.';
  return null;
}

/** This coach's event colors to send. */
export function coachEventsToSend(d: CoachDraft): { event_code: string; rating: number; notes: string }[] {
  return Object.entries(d.events)
    .filter(([, e]) => e.rating !== null)
    .map(([code, e]) => ({ event_code: code, rating: e.rating as number, notes: e.notes.trim() }));
}
