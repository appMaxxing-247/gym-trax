// The practice entry form: an overall color from one coach and/or (WAG) event colors, each with
// its own coach and note. Which of them an athlete's coaches give is a per-athlete setting.
// Pure, tested under Node.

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

/** What an athlete's coaches rate (athlete.show_overall, show_events, hidden_events). */
export type RatingSettings = { showOverall: boolean; showEvents: boolean; hiddenEvents: readonly string[] };
export const RATE_BOTH: RatingSettings = { showOverall: true, showEvents: true, hiddenEvents: [] };

/** The events shown on the entry form for these settings, in their given order. */
export function visibleEvents<T extends { code: string }>(events: readonly T[], s: RatingSettings): T[] {
  return s.showEvents ? events.filter((e) => !s.hiddenEvents.includes(e.code)) : [];
}

export type EntryErrors = Partial<Record<'rating' | 'coach' | 'events' | 'notes' | `event:${string}`, string>>;

/**
 * Drafts can be saved incomplete. Submitting needs a color: the overall color, at least one
 * event color, or either when coaches give both. Every color given needs its coach.
 */
export function entryErrors(d: EntryDraft, submitting: boolean, s: RatingSettings = RATE_BOTH): EntryErrors {
  const errors: EntryErrors = {};
  if (d.notes.length > 2000) errors.notes = 'Keep comments under 2,000 characters.';
  if (d.participation === 'absent') return errors;

  const anyEvent = Object.values(d.events).some((e) => e.rating !== null);
  if (submitting && d.rating === null && !anyEvent) {
    if (!s.showEvents) errors.rating = "Pick today's effort color.";
    else if (!s.showOverall) errors.events = 'Pick a color for at least one event.';
    else errors.rating = 'Pick an overall color or at least one event color.';
  }
  if (submitting && d.rating !== null && d.coachId === null) errors.coach = 'Pick the coach giving the rating.';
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
