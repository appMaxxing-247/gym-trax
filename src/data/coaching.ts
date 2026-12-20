import type { Enums, Tables } from '@/lib/database.types';
import { markSavedHere } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';

export type CoachRow = Tables<'coach'>;
export type CoachedAthlete = { coach: CoachRow; athlete: Tables<'athlete'> };

/** The athletes this account coaches (coach rows linked to it), across any families. */
export async function loadCoached(userId: string): Promise<CoachedAthlete[]> {
  const { data: coaches, error } = await supabase
    .from('coach')
    .select('*')
    .eq('user_id', userId)
    .eq('active', true);
  if (error) throw error;
  if (coaches.length === 0) return [];
  const { data: athletes, error: aError } = await supabase
    .from('athlete')
    .select('*')
    .in('id', coaches.map((c) => c.athlete_id))
    .order('first_name');
  if (aError) throw aError;
  return athletes.map((athlete) => ({ athlete, coach: coaches.find((c) => c.athlete_id === athlete.id)! }));
}

/** Family side: an invite code for one coach on the athlete's list. */
export async function createCoachInvite(coachId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_coach_invite', { p_coach_id: coachId });
  if (error) throw error;
  return data;
}

/** "ABCDEFGHJKMN" → "ABCD-EFGH-JKMN", easier to read aloud or type. */
export function formatInviteCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? code;
}

/** Coach side: accept an invite. Returns who they now coach. */
export async function acceptCoachInvite(code: string) {
  const { data, error } = await supabase.rpc('accept_coach_invite', { p_code: code });
  if (error) throw error;
  return data[0];
}

export async function unlinkCoach(coachId: string) {
  const { error } = await supabase.rpc('unlink_coach', { p_coach_id: coachId });
  if (error) throw error;
}

/** Family side: add a coach to the athlete's list. */
export async function addCoach(familyId: string, athleteId: string, name: string) {
  const { error } = await supabase
    .from('coach')
    .insert({ family_id: familyId, athlete_id: athleteId, display_name: name.trim() });
  if (error) throw error;
}

export type CoachRating = {
  athleteId: string;
  practiceDate: string;
  slotId: string | null;
  newEntryId: string;
  participation: Enums<'participation'> | null;
  sentiment: Enums<'sentiment'> | null;
  /** This coach's overall color, or null. */
  rating: number | null;
  notes: string;
  /** This coach's event colors. */
  events: { event_code: string; rating: number; notes: string }[];
};

/** A linked coach sends their colors; starts the report if there is none yet. */
export async function coachRatePractice(r: CoachRating): Promise<string> {
  const { data, error } = await supabase.rpc('coach_rate_practice', {
    p_athlete_id: r.athleteId,
    p_practice_date: r.practiceDate,
    p_slot_id: r.slotId,
    p_new_entry_id: r.newEntryId,
    p_participation: r.participation,
    p_sentiment: r.sentiment,
    p_rating: r.rating,
    p_notes: r.notes.trim() || null,
    p_events: r.events.map((e) => ({ ...e, notes: e.notes.trim() || null })),
  });
  if (error) throw error;
  markSavedHere(data);
  return data;
}
