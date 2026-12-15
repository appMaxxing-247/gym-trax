import type { Enums, Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Program = Tables<'program'> & { levels: Tables<'program_level'>[] };

/** Programs offered in the app (placeholders hidden), each with its levels in order. */
export async function loadPrograms(): Promise<Program[]> {
  const [programs, levels] = await Promise.all([
    supabase.from('program').select('*').eq('available', true).order('sort_order'),
    supabase.from('program_level').select('*').order('sort_order'),
  ]);
  if (programs.error) throw programs.error;
  if (levels.error) throw levels.error;
  return programs.data.map((p) => ({
    ...p,
    levels: levels.data.filter((l) => l.program_code === p.code),
  }));
}

export function programsFor(programs: Program[], discipline: Enums<'discipline'>): Program[] {
  return programs.filter((p) => p.disciplines.includes(discipline));
}
