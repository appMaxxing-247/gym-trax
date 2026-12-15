import type { Enums } from '@/lib/database.types';

export const DISCIPLINE_LABELS: Record<Enums<'discipline'>, string> = {
  WAG: "Women's Artistic Gymnastics",
  MAG: "Men's Artistic Gymnastics",
};

export const PARTICIPATION_LABELS: Record<Enums<'participation'>, string> = {
  full: 'Full participation',
  limited: 'Limited participation',
  absent: 'Absent',
};

export const SENTIMENT_LABELS: Record<Enums<'sentiment'>, string> = {
  maximum_effort: 'Maximum effort',
  focused: 'Focused',
  supportive: 'Supportive',
  unfocused: 'Unfocused',
  disruptive: 'Disruptive',
  injured: 'Injured',
  not_applicable: 'N/A (absent)',
};
