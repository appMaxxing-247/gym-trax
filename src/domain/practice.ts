// When practices happen, relative to now: the countdown and which practice can be logged.
// Times use the device clock; slots are minutes since midnight. Pure, tested under Node.

export type TimedSlot = { weekday: number; start: number; end: number };
export type Occurrence<T extends TimedSlot> = { slot: T; start: Date; end: Date };

function atMinutes(day: Date, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
}

/** Every practice from yesterday through the next week, in time order. */
export function occurrences<T extends TimedSlot>(slots: readonly T[], now: Date, daysAhead = 7): Occurrence<T>[] {
  const result: Occurrence<T>[] = [];
  for (let offset = -1; offset <= daysAhead; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    for (const slot of slots) {
      if (slot.weekday === day.getDay()) {
        result.push({ slot, start: atMinutes(day, slot.start), end: atMinutes(day, slot.end) });
      }
    }
  }
  return result.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** The practice going on now, or else the next one. */
export function nextPractice<T extends TimedSlot>(
  slots: readonly T[],
  now: Date,
): (Occurrence<T> & { inProgress: boolean }) | null {
  const next = occurrences(slots, now).find((o) => o.end > now);
  return next ? { ...next, inProgress: next.start <= now } : null;
}

/**
 * The scheduled practice that can be logged now: today's latest practice that has started.
 * Logging stays open until midnight, since practices run late. Null = unscheduled practice.
 */
export function practiceToLog<T extends TimedSlot>(slots: readonly T[], now: Date): Occurrence<T> | null {
  const today = localDate(now);
  const started = occurrences(slots, now, 0).filter((o) => localDate(o.start) === today && o.start <= now);
  return started.at(-1) ?? null;
}

/** 'YYYY-MM-DD' in the device's time zone. */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "45 min", "3 hr 20 min", "2 days 4 hr" */
export function formatCountdown(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const m = minutes % 60;
    return m ? `${hours} hr ${m} min` : `${hours} hr`;
  }
  const days = Math.floor(hours / 24);
  const h = hours % 24;
  return `${days} ${days === 1 ? 'day' : 'days'}${h ? ` ${h} hr` : ''}`;
}

/**
 * Which practice a new entry is for. Today: the latest practice that has started (logging stays
 * open until midnight). Yesterday: that day's last practice, for a log that was forgotten.
 * A null occurrence means an unscheduled practice on that date.
 */
export function practiceFor<T extends TimedSlot>(
  slots: readonly T[],
  now: Date,
  day: 'today' | 'yesterday',
): { date: string; occurrence: Occurrence<T> | null } {
  if (day === 'today') return { date: localDate(now), occurrence: practiceToLog(slots, now) };
  const date = localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const onDate = occurrences(slots, now, 0).filter((o) => localDate(o.start) === date);
  return { date, occurrence: onDate.at(-1) ?? null };
}

/** 'YYYY-MM-DD' to a local Date at midnight. */
export function parseLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Today's next practice that hasn't started yet, if any. */
export function laterToday<T extends TimedSlot>(slots: readonly T[], now: Date): Occurrence<T> | null {
  const today = localDate(now);
  return occurrences(slots, now, 0).find((o) => localDate(o.start) === today && o.start > now) ?? null;
}
