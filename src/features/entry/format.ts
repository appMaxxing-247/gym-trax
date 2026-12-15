import type { Tables } from '@/lib/database.types';
import { parseLocalDate } from '@/domain/practice';
import { formatTime, fromPgTime } from '@/domain/schedule';

export type Slot = Tables<'practice_slot'> & { weekday: number; start: number; end: number };

/** Schedule rows with times as minutes since midnight. */
export function timedSlots(rows: Tables<'practice_slot'>[]): Slot[] {
  return rows.map((r) => ({ ...r, start: fromPgTime(r.start_time), end: fromPgTime(r.end_time) }));
}

/** "Tue, Dec 15" */
export function formatPracticeDate(date: string, weekday: 'short' | 'long' = 'short'): string {
  return parseLocalDate(date).toLocaleDateString(undefined, { weekday, month: 'short', day: 'numeric' });
}

/** "3:30 – 8:00 PM practice", or "Extra practice" when unscheduled. */
export function slotLabel(slot: { start: number; end: number } | null | undefined): string {
  return slot ? `${formatTime(slot.start)} – ${formatTime(slot.end)} practice` : 'Extra practice';
}
