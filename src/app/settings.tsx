import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Chips, ErrorText, Field, FormScreen, Intro, colors } from '@/components/form';
import { RatingDot } from '@/components/rating';
import { CoachList } from '@/features/coaches/coach-list';
import { ratingSettings, updateAthleteSettings, type AthleteSettings } from '@/data/athletes';
import { loadEventTypes, type EventType } from '@/data/entries';
import { RATINGS } from '@/domain/rating';
import { errorMessage } from '@/lib/errors';
import { useFamily } from '@/state/family';

const STYLES = [
  { value: 'colors' as const, label: 'Color circles' },
  { value: 'faces' as const, label: 'Smiley faces' },
];

/**
 * Per-athlete rating settings: what coaches rate (overall color, event colors, or both), which
 * events appear, and color circles or smiley faces. Each change saves right away.
 */
export default function Settings() {
  const { athletes, refresh } = useFamily();
  const athlete = athletes[0];
  const [events, setEvents] = useState<EventType[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!athlete) return;
    loadEventTypes(athlete.discipline)
      .then(setEvents)
      .catch((e) => setError(errorMessage(e, 'Could not load events.')));
  }, [athlete]);

  if (!athlete) return null;
  const s = ratingSettings(athlete);
  const style = athlete.rating_style === 'faces' ? 'faces' : 'colors';

  async function save(patch: Partial<AthleteSettings>) {
    setError(null);
    try {
      await updateAthleteSettings(athlete.id, patch);
      await refresh();
    } catch (e) {
      setError(errorMessage(e, 'Could not save this setting.'));
    }
  }

  function toggleEvent(code: string, on: boolean) {
    const hidden = on ? s.hiddenEvents.filter((c) => c !== code) : [...s.hiddenEvents, code];
    save({ hidden_events: hidden });
  }

  return (
    <FormScreen>
      <Intro title={`${athlete.first_name}'s settings`}>
        Choose what {athlete.first_name}&apos;s coaches rate, and invite coaches to rate on their own phones.
      </Intro>
      {error ? <ErrorText>{error}</ErrorText> : null}

      <Field label="What coaches rate" hint="Keep at least one on.">
        <View style={styles.group}>
          <SwitchRow
            label="Overall practice color"
            value={s.showOverall}
            disabled={!s.showEvents}
            onChange={(v) => save({ show_overall: v })}
          />
          <SwitchRow
            label="Event colors"
            value={s.showEvents}
            disabled={!s.showOverall || events.length === 0}
            onChange={(v) => save({ show_events: v })}
          />
        </View>
      </Field>

      {s.showEvents && events.length > 0 && (
        <Field
          label="Events"
          hint="Turn off events the coaches don't rate. Conditioning can roll into the overall practice color instead."
        >
          <View style={styles.group}>
            {events.map((ev) => {
              const on = !s.hiddenEvents.includes(ev.code);
              const lastOn = on && events.filter((e) => !s.hiddenEvents.includes(e.code)).length === 1;
              return (
                <SwitchRow
                  key={ev.code}
                  label={ev.name}
                  value={on}
                  disabled={lastOn}
                  onChange={(v) => toggleEvent(ev.code, v)}
                />
              );
            })}
          </View>
        </Field>
      )}

      <Field label="Rating style" hint="Smiley faces suit younger athletes. The colors stay the same.">
        <Chips<'colors' | 'faces'> options={STYLES} selected={[style]} onToggle={(v) => save({ rating_style: v })} />
        <View style={styles.preview}>
          {RATINGS.map((r) => (
            <RatingDot key={r.key} value={r.value} size={44} faces={style === 'faces'} />
          ))}
        </View>
      </Field>

      <CoachList athlete={athlete} />
    </FormScreen>
  );
}

function SwitchRow({ label, value, onChange, disabled }: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowText, disabled && styles.dim]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: 12, backgroundColor: colors.surface, paddingHorizontal: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  rowText: { flex: 1, fontSize: 16, color: colors.text },
  dim: { color: colors.muted },
  preview: { flexDirection: 'row', gap: 16, paddingTop: 4 },
});
