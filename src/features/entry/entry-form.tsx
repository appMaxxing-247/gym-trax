import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { Chips, ErrorText, Field, FormScreen, TextField, colors } from '@/components/form';
import { sf } from '@/components/header';
import { RatingPicker } from '@/components/rating';
import { loadCoaches, loadEventTypes, saveEntry, type Coach, type EventType } from '@/data/entries';
import type { Athlete } from '@/data/family';
import {
  entryErrors,
  setEventRating,
  visibleEvents,
  type EntryDraft,
  type Participation,
  type Sentiment,
} from '@/domain/entry';
import { PARTICIPATION_LABELS, SENTIMENT_LABELS } from '@/domain/labels';
import { ratingSettings } from '@/data/athletes';
import { errorMessage } from '@/lib/errors';

const PARTICIPATION = (['full', 'limited', 'absent'] as const).map((value) => ({
  value,
  label: value === 'full' ? 'Full' : value === 'limited' ? 'Limited' : 'Absent',
}));
const SENTIMENTS = (Object.keys(SENTIMENT_LABELS) as Sentiment[])
  .filter((s) => s !== 'not_applicable')
  .map((value) => ({ value, label: SENTIMENT_LABELS[value] }));

/**
 * The practice entry sheet, for new entries and edits. Saves through `save_practice_entry`
 * (entry plus event colors in one transaction) and calls `onSaved` after. Submit and Save draft
 * are native header buttons (right); the screen supplies Close (left, `CloseToolbar`).
 * Native bar items keep the actions reachable on every iPhone Duo pose, keyboard up or not.
 */
export function EntryForm({ athlete, familyId, entryId, practiceDate, slotId, heading, initial, submitted, onSaved }: {
  athlete: Athlete;
  familyId: string;
  entryId: string;
  practiceDate: string;
  slotId: string | null;
  /** e.g. "Tue, Dec 15 · 3:30 PM practice" */
  heading: React.ReactNode;
  initial: EntryDraft;
  /** Already submitted: can't go back to draft. */
  submitted: boolean;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [events, setEvents] = useState<EventType[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState<'draft' | 'final' | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Where each section sits in the scroll view, to bring the first problem into view.
  const positions = useRef<{ top: number; events: number; event: Record<string, number> }>({ top: 0, events: 0, event: {} });

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadCoaches(athlete.id), loadEventTypes(athlete.discipline)])
      .then(([c, e]) => {
        if (cancelled) return;
        setCoaches(c);
        setEvents(e);
      })
      .catch((e) => !cancelled && setLoadError(errorMessage(e, 'Could not load coaches.')));
    return () => {
      cancelled = true;
    };
  }, [athlete.id, athlete.discipline]);

  const settings = ratingSettings(athlete);
  const faces = athlete.rating_style === 'faces';
  const shownEvents = visibleEvents(events, settings);
  const errors = entryErrors(draft, true, settings);
  const shown = showErrors ? errors : {};
  const absent = draft.participation === 'absent';
  const coachChoices = coaches.map((c) => ({ value: c.id, label: c.display_name }));

  function update(patch: Partial<EntryDraft>) {
    setDraft((d) => ({ ...d, ...patch }));
  }

  function updateEvent(code: string, patch: Partial<EntryDraft['events'][string]>) {
    setDraft((d) => ({ ...d, events: { ...d.events, [code]: { ...d.events[code], ...patch } } }));
  }

  async function save(status: 'draft' | 'final') {
    const problems = entryErrors(draft, status === 'final', settings);
    if (Object.keys(problems).length > 0) {
      setShowErrors(true);
      const firstEvent = events.find((ev) => problems[`event:${ev.code}`]);
      const p = positions.current;
      const y = problems.rating || problems.coach
        ? p.top
        : firstEvent
          ? p.events + (p.event[firstEvent.code] ?? 0)
          : problems.events
            ? p.events
            : null;
      if (y !== null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 80), animated: true });
      setSaveError(null);
      return;
    }
    setSaving(status);
    setSaveError(null);
    try {
      await saveEntry({ id: entryId, familyId, athleteId: athlete.id, practiceDate, slotId, draft, status });
      onSaved();
    } catch (e) {
      setSaveError(errorMessage(e, 'Could not save this practice.'));
      setSaving(null);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }

  return (
    <FormScreen scrollRef={scrollRef}>
      <Stack.Toolbar placement="right">
        {!submitted && (
          <Stack.Toolbar.Button
            icon={sf('tray.and.arrow.down')}
            accessibilityLabel="Save draft"
            disabled={!!saving}
            onPress={() => save('draft')}
          >
            Save draft
          </Stack.Toolbar.Button>
        )}
        <Stack.Toolbar.Button
          icon={sf('checkmark')}
          variant="prominent"
          accessibilityLabel={submitted ? 'Save changes' : 'Submit'}
          disabled={!!saving}
          onPress={() => save('final')}
        >
          {submitted ? 'Save' : 'Submit'}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      {heading}
      {saving ? <Text style={styles.hint}>Saving…</Text> : null}
      {saveError ? <ErrorText>{saveError}</ErrorText> : null}
      {showErrors && Object.keys(errors).length > 0 ? (
        <ErrorText>Fill in the highlighted items to submit, or save a draft.</ErrorText>
      ) : null}
      {loadError ? <ErrorText>{loadError}</ErrorText> : null}

      <Field label="Participation">
        <Chips<Participation>
          options={PARTICIPATION}
          selected={[draft.participation]}
          onToggle={(participation) => update({ participation })}
        />
      </Field>

      {absent ? (
        <Text style={styles.hint}>{PARTICIPATION_LABELS.absent}: no colors for this practice.</Text>
      ) : (
        <>
          <View onLayout={(e) => (positions.current.top = e.nativeEvent.layout.y)} />
          {settings.showOverall && (
            <Field label="Today's effort" error={shown.rating}>
              <RatingPicker label="Today's effort" faces={faces} value={draft.rating} onChange={(rating) => update({ rating })} />
            </Field>
          )}

          <Field label="How did it go? (optional)">
            <Chips<Sentiment>
              options={SENTIMENTS}
              selected={draft.sentiment ? [draft.sentiment] : []}
              onToggle={(s) => update({ sentiment: draft.sentiment === s ? null : s })}
            />
          </Field>

          {settings.showOverall && (
            <Field label="Rated by" error={shown.coach} hint={coaches.length === 0 ? 'No coaches on this profile yet.' : undefined}>
              <Chips<string>
                options={coachChoices}
                selected={draft.coachId ? [draft.coachId] : []}
                onToggle={(coachId) => update({ coachId })}
              />
            </Field>
          )}

          {shownEvents.length > 0 && (
            <View style={styles.events} onLayout={(e) => (positions.current.events = e.nativeEvent.layout.y)}>
              <Text style={styles.sectionTitle}>{settings.showOverall ? 'Events (optional)' : 'Events'}</Text>
              <Text style={styles.hint}>Tap a color for each event worked today. Tap it again to clear.</Text>
              {shown.events ? <ErrorText>{shown.events}</ErrorText> : null}
              {shownEvents.map((ev) => {
                const value = draft.events[ev.code];
                const rated = value?.rating != null;
                const error = shown[`event:${ev.code}`];
                return (
                  <View
                    key={ev.code}
                    style={styles.event}
                    onLayout={(e) => (positions.current.event[ev.code] = e.nativeEvent.layout.y)}
                  >
                    <Text style={styles.eventName}>{ev.name}</Text>
                    <RatingPicker
                      size="small"
                      allowClear
                      faces={faces}
                      label={ev.name}
                      value={value?.rating ?? null}
                      onChange={(rating) => setDraft((d) => setEventRating(d, ev.code, rating))}
                    />
                    {rated && (
                      <>
                        <Chips<string>
                          options={coachChoices}
                          selected={value.coachId ? [value.coachId] : []}
                          onToggle={(coachId) => updateEvent(ev.code, { coachId })}
                        />
                        <TextField
                          label={`${ev.name} note`}
                          placeholder="Optional"
                          value={value.notes}
                          onChangeText={(notes) => updateEvent(ev.code, { notes })}
                          multiline
                          maxLength={1000}
                        />
                      </>
                    )}
                    {error ? <ErrorText>{error}</ErrorText> : null}
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}

      <TextField
        label="Comments"
        placeholder="Optional"
        value={draft.notes}
        onChangeText={(notes) => update({ notes })}
        multiline
        maxLength={2000}
        error={shown.notes}
        style={styles.notes}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 13, color: colors.muted },
  events: { gap: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  event: { gap: 10, padding: 14, borderRadius: 12, backgroundColor: colors.surface },
  eventName: { fontSize: 16, fontWeight: '600', color: colors.text },
  notes: { minHeight: 90, textAlignVertical: 'top' },
});
