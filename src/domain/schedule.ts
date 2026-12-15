// Weekly practice schedule: times are minutes since midnight in the athlete's time zone.
// Pure functions only (no React Native imports), so `npm test` can run them under Node.

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, as Date#getDay

export type SlotDraft = { weekday: Weekday; start: number; end: number };

/** Monday first, the order most club schedules are written in. */
export const WEEKDAYS: readonly { value: Weekday; short: string; long: string }[] = [
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
  { value: 0, short: 'Sun', long: 'Sunday' },
];

export const TIME_STEP_MINUTES = 15;
const DAY = 24 * 60;

/** 960 → "4:00 PM" */
export function formatTime(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** 960 → "16:00", the form Postgres `time` accepts. */
export function toPgTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "16:00:00" or "16:00" → 960 */
export function fromPgTime(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Moves a time by whole steps, staying within the same day. */
export function stepTime(minutes: number, steps: number): number {
  const next = minutes + steps * TIME_STEP_MINUTES;
  return Math.min(Math.max(next, 0), DAY - TIME_STEP_MINUTES);
}

export function weekdayLabel(weekday: Weekday, form: 'short' | 'long' = 'long'): string {
  const day = WEEKDAYS.find((d) => d.value === weekday);
  return day ? day[form] : '';
}

/** Returns an error message, or null when the slot fits with the others. */
export function validateSlot(slot: SlotDraft, others: readonly SlotDraft[]): string | null {
  if (slot.end <= slot.start) return 'Practice has to end after it starts.';
  const clash = others.find(
    (o) => o.weekday === slot.weekday && slot.start < o.end && o.start < slot.end,
  );
  if (clash) {
    return `This overlaps the ${weekdayLabel(clash.weekday)} practice at ${formatTime(clash.start)}.`;
  }
  return null;
}

/** Sorted Monday first, then by start time. */
export function sortSlots<T extends SlotDraft>(slots: readonly T[]): T[] {
  const order = (d: Weekday) => (d === 0 ? 7 : d);
  return [...slots].sort((a, b) => order(a.weekday) - order(b.weekday) || a.start - b.start);
}
