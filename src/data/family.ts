import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Athlete = Tables<'athlete'>;

/** Creates the signed-in user's family, or returns the one they have (idempotent). */
export async function ensureFamily(): Promise<string> {
  const { data, error } = await supabase.rpc('create_family');
  if (error) throw error;
  return data;
}

/** The family this user belongs to, without creating one (coaches may have none). */
export async function findFamily(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('family_member')
    .select('family_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.family_id ?? null;
}

export async function loadAthletes(familyId: string): Promise<Athlete[]> {
  const { data, error } = await supabase
    .from('athlete')
    .select('*')
    .eq('family_id', familyId)
    .order('created_at');
  if (error) throw error;
  return data;
}
