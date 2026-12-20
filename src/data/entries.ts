import type { Enums, Tables } from '@/lib/database.types';
import { markSavedHere } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import { eventsToSave, type EntryDraft } from '@/domain/entry';

export type Coach = Tables<'coach'>;
export type EventType = Tables<'event_type'>;
export type EventRating = Tables<'event_rating'>;
export type Entry = Tables<'practice_entry'> & { events: EventRating[] };

/** The athlete's coaches. Pass `includeInactive` to name coaches on older entries. */
export async function loadCoaches(athleteId: string, includeInactive = false): Promise<Coach[]> {
  let query = supabase.from('coach').select('*').eq('athlete_id', athleteId);
  if (!includeInactive) query = query.eq('active', true);
  const { data, error } = await query.order('created_at');
  if (error) throw error;
  return data;
}

/** Events rated for this discipline (WAG only in v1; MAG gets an empty list). */
export async function loadEventTypes(discipline: Enums<'discipline'>): Promise<EventType[]> {
  const { data, error } = await supabase
    .from('event_type')
    .select('*')
    .contains('disciplines', [discipline])
    .order('sort_order');
  if (error) throw error;
  return data;
}

async function attachEvents(entries: Tables<'practice_entry'>[]): Promise<Entry[]> {
  if (entries.length === 0) return [];
  const { data, error } = await supabase
    .from('event_rating')
    .select('*')
    .in('entry_id', entries.map((e) => e.id));
  if (error) throw error;
  return entries.map((e) => ({ ...e, events: data.filter((r) => r.entry_id === e.id) }));
}

/** All of an athlete's entries, newest practice first. */
export async function loadEntries(athleteId: string): Promise<Entry[]> {
  const { data, error } = await supabase
    .from('practice_entry')
    .select('*')
    .eq('athlete_id', athleteId)
    .order('practice_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return attachEvents(data);
}

export async function loadEntry(id: string): Promise<Entry | null> {
  const { data, error } = await supabase.from('practice_entry').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? (await attachEvents([data]))[0] : null;
}

/** The entry already logged for this practice, if any (one per athlete, date and slot). */
export async function findEntryFor(athleteId: string, date: string, slotId: string | null): Promise<Entry | null> {
  let query = supabase.from('practice_entry').select('*').eq('athlete_id', athleteId).eq('practice_date', date);
  query = slotId ? query.eq('slot_id', slotId) : query.is('slot_id', null);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? (await attachEvents([data]))[0] : null;
}

export type SaveEntryInput = {
  id: string;
  familyId: string;
  athleteId: string;
  practiceDate: string;
  slotId: string | null;
  draft: EntryDraft;
  status: Enums<'entry_status'>;
};

/** Inserts or updates an entry and its event colors in one transaction. */
export async function saveEntry({ id, familyId, athleteId, practiceDate, slotId, draft, status }: SaveEntryInput) {
  const absent = draft.participation === 'absent';
  const { error } = await supabase.rpc('save_practice_entry', {
    p_id: id,
    p_family_id: familyId,
    p_athlete_id: athleteId,
    p_practice_date: practiceDate,
    p_slot_id: slotId,
    p_participation: draft.participation,
    p_sentiment: absent ? 'not_applicable' : draft.sentiment,
    p_rating: absent ? null : draft.rating,
    p_coach_id: absent ? null : draft.coachId,
    p_notes: draft.notes.trim() || null,
    p_status: status,
    p_events: eventsToSave(draft),
  });
  if (error) throw error;
  markSavedHere(id);
}

/** Back into form state, for editing. */
export function entryToDraft(e: Entry): EntryDraft {
  return {
    participation: e.participation ?? 'full',
    sentiment: e.sentiment === 'not_applicable' ? null : e.sentiment,
    rating: e.rating,
    coachId: e.coach_id,
    notes: e.notes ?? '',
    events: Object.fromEntries(
      e.events.map((r) => [r.event_code, { rating: r.rating, coachId: r.coach_id, notes: r.notes ?? '' }]),
    ),
  };
}

/** Drafts are always editable; submitted entries for 24 hours (matches the database rule). */
export function isEditable(e: Tables<'practice_entry'>, now = Date.now()): boolean {
  if (e.status === 'draft') return true;
  return !!e.finalized_at && now - new Date(e.finalized_at).getTime() < 24 * 3600_000;
}
