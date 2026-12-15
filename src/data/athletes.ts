import type { Enums, Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { toPgTime, type SlotDraft } from '@/domain/schedule';

export type NewAthleteProfile = {
  familyId: string;
  firstName: string;
  birthYear: number;
  discipline: Enums<'discipline'>;
  programCode: string | null;
  levelCode: string | null;
  clubName: string | null;
  clubCity: string | null;
  coachNames: string[];
  slots: SlotDraft[];
  timeZone: string;
};

/** Saves the athlete, coaches and schedule in one transaction. Returns the athlete id. */
export async function createAthleteProfile(p: NewAthleteProfile): Promise<string> {
  const { data, error } = await supabase.rpc('create_athlete_profile', {
    p_family_id: p.familyId,
    p_first_name: p.firstName,
    p_birth_year: p.birthYear,
    p_discipline: p.discipline,
    p_program_code: p.programCode,
    p_level_code: p.levelCode,
    p_club_name: p.clubName,
    p_club_city: p.clubCity,
    p_coach_names: p.coachNames,
    p_slots: p.slots.map((s) => ({
      weekday: s.weekday,
      start_time: toPgTime(s.start),
      end_time: toPgTime(s.end),
      time_zone: p.timeZone,
    })),
  });
  if (error) throw error;
  return data;
}

export async function loadSchedule(athleteId: string): Promise<Tables<'practice_slot'>[]> {
  const { data, error } = await supabase
    .from('practice_slot')
    .select('*')
    .eq('athlete_id', athleteId);
  if (error) throw error;
  return data;
}

/** The device's IANA time zone, e.g. "America/Los_Angeles". */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
