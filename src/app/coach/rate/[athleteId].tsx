import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chips, ErrorText, Field, FormScreen, TextField, colors } from '@/components/form';
import { CloseToolbar, sf } from '@/components/header';
import { RatingDot, RatingPicker } from '@/components/rating';
import { loadSchedule, ratingSettings } from '@/data/athletes';
import { coachRatePractice, type CoachedAthlete, type CoachRating } from '@/data/coaching';
import { findEntryFor, loadCoaches, loadEventTypes, type Coach, type Entry, type EventType } from '@/data/entries';
import {
  coachDraftFrom,
  coachErrors,
  coachEventsToSend,
  takenByOthers,
  type CoachDraft,
  type CoachParticipation,
} from '@/domain/coach-rating';
import { visibleEvents } from '@/domain/entry';
import { SENTIMENT_LABELS } from '@/domain/labels';
import { practiceFor } from '@/domain/practice';
import { ratingFor } from '@/domain/rating';
import { formatPracticeDate, slotLabel, timedSlots, type Slot } from '@/features/entry/format';
import { errorMessage } from '@/lib/errors';
import { useFamily } from '@/state/family';

type Day = 'today' | 'yesterday';
const DAYS = [
  { value: 'today' as const, label: 'Today' },
  { value: 'yesterday' as const, label: 'Yesterday' },
];
const PARTICIPATION = [
  { value: 'full' as const, label: 'Full' },
  { value: 'limited' as const, label: 'Limited' },
];
const SENTIMENTS = Object.entries(SENTIMENT_LABELS)
  .filter(([k]) => k !== 'not_applicable')
  .map(([value, label]) => ({ value, label }));

/** A linked coach rates one athlete's practice on their own phone. */
export default function CoachRate() {
  const { athleteId } = useLocalSearchParams<{ athleteId: string }>();
  const { coached } = useFamily();
  const item = coached.find((c) => c.athlete.id === athleteId);
  const [now] = useState(() => new Date());
  const [day, setDay] = useState<Day>('today');
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [events, setEvents] = useState<EventType[]>([]);
  const [found, setFound] = useState<{ key: string; entry: Entry | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    Promise.all([loadSchedule(item.athlete.id), loadCoaches(item.athlete.id, true), loadEventTypes(item.athlete.discipline)])
      .then(([s, c, e]) => {
        setSlots(timedSlots(s));
        setCoaches(c);
        setEvents(e);
      })
      .catch((e) => setError(errorMessage(e, 'Could not load this athlete.')));
  }, [item]);

  const target = slots ? practiceFor(slots, now, day) : null;
  const slotId = target?.occurrence?.slot.id ?? null;
  const key = target ? `${target.date}/${slotId ?? 'extra'}` : null;

  useEffect(() => {
    if (!item || !target || !key) return;
    let cancelled = false;
    findEntryFor(item.athlete.id, target.date, slotId)
      .then((entry) => !cancelled && setFound({ key, entry }))
      .catch((e) => !cancelled && setError(errorMessage(e, 'Could not load the report.')));
    return () => {
      cancelled = true;
    };
    // key decides when to look again; target and slotId are derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, key]);

  const header = (
    <>
      <Stack.Screen options={{ title: item ? `Rate ${item.athlete.first_name}` : 'Rate' }} />
      <CloseToolbar onPress={() => router.back()} />
    </>
  );

  if (!item) {
    return (
      <SafeAreaView style={styles.center}>
        {header}
        <ErrorText>You are not linked to this athlete.</ErrorText>
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.center}>
        {header}
        <ErrorText>{error}</ErrorText>
      </SafeAreaView>
    );
  }
  if (!target || !found || found.key !== key) {
    return (
      <SafeAreaView style={styles.center}>
        {header}
        <ActivityIndicator />
      </SafeAreaView>
    );
  }

  return (
    <>
      {header}
      <CoachForm
        key={`${key}/${found.entry?.id ?? 'new'}`}
        item={item}
        date={target.date}
        slotId={slotId}
        slot={target.occurrence?.slot ?? null}
        entry={found.entry}
        coaches={coaches}
        events={events}
        day={day}
        onDay={setDay}
      />
    </>
  );
}

function CoachForm({ item, date, slotId, slot, entry, coaches, events, day, onDay }: {
  item: CoachedAthlete;
  date: string;
  slotId: string | null;
  slot: Slot | null;
  entry: Entry | null;
  coaches: Coach[];
  events: EventType[];
  day: Day;
  onDay: (day: Day) => void;
}) {
  const { athlete, coach: me } = item;
  const [draft, setDraft] = useState<CoachDraft>(() => coachDraftFrom(entry, me.id));
  const [newId] = useState(() => Crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const settings = ratingSettings(athlete);
  const faces = athlete.rating_style === 'faces';
  const taken = takenByOthers(entry, me.id);
  const coachName = (id: string) => coaches.find((c) => c.id === id)?.display_name ?? 'Another coach';
  const absent = entry?.participation === 'absent';

  function setEvent(code: string, patch: Partial<CoachDraft['events'][string]>) {
    setDraft((d) => ({
      ...d,
      events: { ...d.events, [code]: { ...(d.events[code] ?? { rating: null, notes: '' }), ...patch } },
    }));
  }

  async function send() {
    const err = coachErrors(draft);
    if (err) {
      setProblem(err);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      await coachRatePractice({
        athleteId: athlete.id,
        practiceDate: date,
        slotId,
        newEntryId: newId,
        participation: draft.participation,
        sentiment: draft.sentiment as CoachRating['sentiment'],
        rating: draft.rating,
        notes: draft.notes,
        events: coachEventsToSend(draft),
      });
      router.back();
    } catch (e) {
      setProblem(errorMessage(e, 'Could not send your colors.'));
      setSaving(false);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }

  return (
    <FormScreen scrollRef={scrollRef}>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={sf('paperplane.fill')}
          variant="prominent"
          accessibilityLabel="Send colors"
          disabled={saving || absent}
          onPress={send}
        >
          Send
        </Stack.Toolbar.Button>
      </Stack.Toolbar>

      <View style={styles.heading}>
        <Chips<Day> options={DAYS} selected={[day]} onToggle={onDay} />
        <Text style={styles.title}>{formatPracticeDate(date, 'long')}</Text>
        <Text style={styles.subtitle}>
          {slotLabel(slot)} · as {me.display_name}
        </Text>
      </View>
      {saving ? <Text style={styles.hint}>Sending…</Text> : null}
      {problem ? <ErrorText>{problem}</ErrorText> : null}

      {absent ? (
        <Text style={styles.hint}>{athlete.first_name} is marked absent for this practice.</Text>
      ) : (
        <>
          <Field label="Participation">
            <Chips<CoachParticipation>
              options={PARTICIPATION}
              selected={[draft.participation]}
              onToggle={(participation) => setDraft((d) => ({ ...d, participation }))}
            />
          </Field>

          {settings.showOverall &&
            (taken.overall ? (
              <TakenRow label="Today's effort" rating={taken.overall.rating} by={coachName(taken.overall.coachId)} faces={faces} />
            ) : (
              <Field label="Today's effort">
                <RatingPicker
                  label="Today's effort"
                  faces={faces}
                  allowClear
                  value={draft.rating}
                  onChange={(rating) => setDraft((d) => ({ ...d, rating }))}
                />
              </Field>
            ))}

          <Field label="How did it go? (optional)">
            <Chips<string>
              options={SENTIMENTS}
              selected={draft.sentiment ? [draft.sentiment] : []}
              onToggle={(s) => setDraft((d) => ({ ...d, sentiment: d.sentiment === s ? null : s }))}
            />
          </Field>

          {visibleEvents(events, settings).length > 0 && (
            <View style={styles.events}>
              <Text style={styles.sectionTitle}>Events</Text>
              <Text style={styles.hint}>Rate the events you coached today. Tap a color again to clear it.</Text>
              {visibleEvents(events, settings).map((ev) => {
                const other = taken.events[ev.code];
                if (other) {
                  return <TakenRow key={ev.code} label={ev.name} rating={other.rating} by={coachName(other.coachId)} faces={faces} />;
                }
                const mine = draft.events[ev.code];
                return (
                  <View key={ev.code} style={styles.event}>
                    <Text style={styles.eventName}>{ev.name}</Text>
                    <RatingPicker
                      size="small"
                      allowClear
                      faces={faces}
                      label={ev.name}
                      value={mine?.rating ?? null}
                      onChange={(rating) => setEvent(ev.code, { rating })}
                    />
                    {mine?.rating != null && (
                      <TextField
                        label={`${ev.name} note`}
                        placeholder="Optional"
                        value={mine.notes}
                        onChangeText={(notes) => setEvent(ev.code, { notes })}
                        multiline
                        maxLength={1000}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          )}

          <TextField
            label="Note to the family (optional)"
            placeholder="Anything they should know from today"
            value={draft.notes}
            onChangeText={(notes) => setDraft((d) => ({ ...d, notes }))}
            multiline
            maxLength={2000}
            style={styles.notes}
          />
        </>
      )}
    </FormScreen>
  );
}

function TakenRow({ label, rating, by, faces }: { label: string; rating: number; by: string; faces: boolean }) {
  return (
    <View style={styles.taken}>
      <RatingDot value={rating} size={28} faces={faces} />
      <View style={styles.flex}>
        <Text style={styles.eventName}>{label}</Text>
        <Text style={styles.hint}>
          {ratingFor(rating)?.label} from {by}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16, backgroundColor: colors.white },
  heading: { gap: 6 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text, marginTop: 8 },
  subtitle: { fontSize: 15, color: colors.muted },
  hint: { fontSize: 13, color: colors.muted },
  events: { gap: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  event: { gap: 10, padding: 14, borderRadius: 12, backgroundColor: colors.surface },
  eventName: { fontSize: 16, fontWeight: '600', color: colors.text },
  taken: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, backgroundColor: colors.surface },
  flex: { flex: 1 },
  notes: { minHeight: 90, textAlignVertical: 'top' },
});
