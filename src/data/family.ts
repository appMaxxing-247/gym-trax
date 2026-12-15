import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Athlete = Tables<'athlete'>;

/** The signed-in user's family id, creating the family on first sign-in. */
export async function ensureFamily(): Promise<string> {
  const { data, error } = await supabase.rpc('create_family');
  if (error) throw error;
  return data;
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
