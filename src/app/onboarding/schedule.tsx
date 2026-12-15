import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Chips, ErrorText, Field, FormScreen, Intro, ListRow, colors } from '@/components/form';
import { TimeStepper } from '@/components/time-stepper';
import { validateBirthYear } from '@/domain/profile';
import {
  WEEKDAYS,
  formatTime,
  sortSlots,
  validateSlot,
  weekdayLabel,
  type SlotDraft,
  type Weekday,
} from '@/domain/schedule';
import { createAthleteProfile, deviceTimeZone } from '@/data/athletes';
import { useOnboardingDraft } from '@/features/onboarding/draft';
import { useFamily } from '@/state/family';
import { errorMessage } from '@/lib/errors';

const DEFAULT_START = 16 * 60; // 4:00 PM
const DEFAULT_END = 19 * 60; // 7:00 PM

export default function ScheduleStep() {
  const { draft, update } = useOnboardingDraft();
  const family = useFamily();
  const timeZone = deviceTimeZone();

  const [days, setDays] = useState<Weekday[]>([]);
  const [start, setStart] = useState(DEFAULT_START);
  const [end, setEnd] = useState(DEFAULT_END);
  const [addError, setAddError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [triedFinish, setTriedFinish] = useState(false);

  function addPractices() {
    if (days.length === 0) return setAddError('Choose at least one day.');
    const added: SlotDraft[] = [];
    for (const weekday of days) {
      const slot = { weekday, start, end };
      const problem = validateSlot(slot, [...draft.slots, ...added]);
      if (problem) return setAddError(problem);
      added.push(slot);
    }
    update({ slots: sortSlots([...draft.slots, ...added]) });
    setDays([]);
    setAddError(null);
  }

  async function finish() {
    setTriedFinish(true);
    if (draft.slots.length === 0 || !family.familyId || !draft.discipline) return;
    const year = validateBirthYear(draft.birthYear, new Date().getFullYear());
    if (!year.ok) return setSaveError(year.error);

    setSaving(true);
    setSaveError(null);
    try {
      await createAthleteProfile({
        familyId: family.familyId,
        firstName: draft.firstName.trim(),
        birthYear: year.value,
        discipline: draft.discipline,
        programCode: draft.programCode,
        levelCode: draft.levelCode,
        clubName: draft.clubName.trim() || null,
        clubCity: draft.clubCity.trim() || null,
        coachNames: draft.coaches,
        slots: draft.slots,
        timeZone,
      });
      await family.refresh(); // the root layout then moves on to Home
    } catch (e) {
      setSaveError(errorMessage(e, 'Saving failed. Check your connection and try again.'));
      setSaving(false);
    }
  }

  return (
    <FormScreen footer={<Button title="Finish" onPress={finish} busy={saving} />}>
      <Intro title="Practice schedule">
        Add the regular weekly practices. Gym Trax uses them for the countdown and to know when a
        practice can be logged.
      </Intro>

      <Field label="Days">
        <Chips
          options={WEEKDAYS.map((d) => ({ value: d.value, label: d.short }))}
          selected={days}
          onToggle={(day) => {
            setDays((ds) => (ds.includes(day) ? ds.filter((d) => d !== day) : [...ds, day]));
            setAddError(null);
          }}
        />
      </Field>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TimeStepper label="Starts" value={start} onChange={(v) => { setStart(v); setAddError(null); }} />
        <TimeStepper label="Ends" value={end} onChange={(v) => { setEnd(v); setAddError(null); }} />
      </View>
      {addError && <ErrorText>{addError}</ErrorText>}
      <Button
        title={days.length > 1 ? `Add ${days.length} practices` : 'Add practice'}
        variant="secondary"
        onPress={addPractices}
      />

      <View style={{ gap: 8 }}>
        {draft.slots.map((s) => (
          <ListRow
            key={`${s.weekday}-${s.start}`}
            text={`${weekdayLabel(s.weekday)}  ${formatTime(s.start)} – ${formatTime(s.end)}`}
            removeLabel={`Remove ${weekdayLabel(s.weekday)} practice`}
            onRemove={() => update({ slots: draft.slots.filter((o) => o !== s) })}
          />
        ))}
      </View>
      {triedFinish && draft.slots.length === 0 && <ErrorText>Add at least one practice.</ErrorText>}

      <Text style={{ fontSize: 13, color: colors.muted }}>Times are in {timeZone.replace(/_/g, ' ')}.</Text>
      {saveError && <ErrorText>{saveError}</ErrorText>}
    </FormScreen>
  );
}
