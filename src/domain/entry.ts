// The practice entry form: one overall color from one coach, plus (WAG) optional event colors,
// each with its own coach and note. Pure, tested under Node.

export type Participation = 'full' | 'limited' | 'absent';
export type Sentiment =
  | 'maximum_effort' | 'focused' | 'supportive' | 'unfocused' | 'disruptive' | 'injured' | 'not_applicable';

export type EventDraft = { rating: number | null; coachId: string | null; notes: string };

export type EntryDraft = {
  participation: Participation;
  sentiment: Sentiment | null;
  rating: number | null;
  coachId: string | null;
  notes: string;
  /** Keyed by event code, e.g. "bars". */
  events: Record<string, EventDraft>;
};

export const emptyEntry: EntryDraft = {
  participation: 'full',
  sentiment: null,
  rating: null,
  coachId: null,
  notes: '',
  events: {},
};

export type EntryErrors = Partial<Record<'rating' | 'coach' | 'notes' | `event:${string}`, string>>;

/** Drafts can be saved incomplete; submitting needs the overall color and its coach. */
export function entryErrors(d: EntryDraft, submitting: boolean): EntryErrors {
  const errors: EntryErrors = {};
  if (d.notes.length > 2000) errors.notes = 'Keep comments under 2,000 characters.';
  if (d.participation === 'absent') return errors;

  if (submitting && d.rating === null) errors.rating = "Pick today's effort color.";
  if (submitting && d.coachId === null) errors.coach = 'Pick the coach giving the rating.';
  for (const [code, e] of Object.entries(d.events)) {
    if (e.rating !== null && e.coachId === null) errors[`event:${code}`] = 'Pick the coach for this event.';
    else if (e.notes.length > 1000) errors[`event:${code}`] = 'Keep event notes under 1,000 characters.';
  }
  return errors;
}

/** Setting an event color fills in the overall coach if no event coach is chosen yet. */
export function setEventRating(d: EntryDraft, code: string, rating: number | null): EntryDraft {
  const current = d.events[code] ?? { rating: null, coachId: null, notes: '' };
  return {
    ...d,
    events: { ...d.events, [code]: { ...current, rating, coachId: current.coachId ?? d.coachId } },
  };
}

/** Rated events for saving. An absent practice has none, and no overall color either. */
export function eventsToSave(d: EntryDraft): { event_code: string; rating: number; coach_id: string | null; notes: string }[] {
  if (d.participation === 'absent') return [];
  return Object.entries(d.events)
    .filter(([, e]) => e.rating !== null)
    .map(([code, e]) => ({ event_code: code, rating: e.rating as number, coach_id: e.coachId, notes: e.notes.trim() }));
}
