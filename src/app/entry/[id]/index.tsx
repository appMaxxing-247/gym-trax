import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorText, colors, readable } from '@/components/form';
import { sf } from '@/components/header';
import { RatingDot } from '@/components/rating';
import { loadSchedule } from '@/data/athletes';
import { isEditable, loadCoaches, loadEntry, loadEventTypes, type Coach, type Entry, type EventType } from '@/data/entries';
import { PARTICIPATION_LABELS, SENTIMENT_LABELS } from '@/domain/labels';
import { ratingFor } from '@/domain/rating';
import { formatPracticeDate, slotLabel, timedSlots, type Slot } from '@/features/entry/format';
import { errorMessage } from '@/lib/errors';
import { useAllAthletes, useFamily } from '@/state/family';

type Loaded = { entry: Entry | null; coaches: Coach[]; events: EventType[]; slot: Slot | null };

export default function EntryView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { view } = useFamily();
  // A family member, or a linked coach reading a report.
  const athletes = useAllAthletes();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reload whenever the screen comes back into view, e.g. after editing.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const entry = await loadEntry(id);
          const athlete = athletes.find((a) => a.id === entry?.athlete_id);
          const [coaches, events, slots] = entry && athlete
            ? await Promise.all([loadCoaches(athlete.id, true), loadEventTypes(athlete.discipline), loadSchedule(athlete.id)])
            : [[], [], []];
          if (cancelled) return;
          setLoaded({ entry, coaches, events, slot: timedSlots(slots).find((s) => s.id === entry?.slot_id) ?? null });
          setError(null);
        } catch (e) {
          if (!cancelled) setError(errorMessage(e, 'Could not load this practice.'));
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [id, athletes]),
  );

  const entry = loaded?.entry;
  // Coaches change their colors from their own rating screen, not here.
  const editable = view === 'family' && entry ? isEditable(entry) : false;

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <Stack.Screen options={{ title: 'Practice' }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={sf('pencil')}
          accessibilityLabel="Edit"
          hidden={!editable}
          onPress={() => router.push(`/entry/${id}/edit`)}
        >
          Edit
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        {error ? <ErrorText>{error}</ErrorText> : null}
        {!loaded && !error ? <ActivityIndicator /> : null}
        {loaded && !entry ? <ErrorText>This practice was not found.</ErrorText> : null}
        {entry && loaded && (
          <EntryDetails
            {...loaded}
            entry={entry}
            faces={athletes.find((a) => a.id === entry.athlete_id)?.rating_style === 'faces'}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function EntryDetails({ entry, coaches, events, slot, faces }: Loaded & { entry: Entry; faces: boolean }) {
  const coachName = (id: string | null) => coaches.find((c) => c.id === id)?.display_name ?? null;
  const absent = entry.participation === 'absent';
  const overall = entry.rating === null ? undefined : ratingFor(entry.rating);
  // Coaches who rate events only leave the overall color empty: show the practice, not "no color".
  const eventsOnly = entry.rating === null && entry.events.length > 0;
  const rated = events
    .map((ev) => ({ ev, r: entry.events.find((r) => r.event_code === ev.code) }))
    .filter((x) => x.r);

  return (
    <>
      <View style={styles.block}>
        <Text style={styles.title}>{formatPracticeDate(entry.practice_date, 'long')}</Text>
        <Text style={styles.muted}>{slotLabel(slot)}</Text>
        <Text style={styles.muted}>{statusLine(entry)}</Text>
      </View>

      {absent ? (
        <Text style={styles.big}>{PARTICIPATION_LABELS.absent}</Text>
      ) : (
        <View style={styles.card}>
          <View style={styles.row}>
            {!eventsOnly && <RatingDot value={entry.rating} size={40} faces={faces} />}
            <View style={styles.flex}>
              <Text style={styles.big}>
                {overall
                  ? overall.label
                  : eventsOnly && entry.participation
                    ? PARTICIPATION_LABELS[entry.participation]
                    : 'No color yet'}
              </Text>
              <Text style={styles.muted}>
                {[coachName(entry.coach_id) && `Rated by ${coachName(entry.coach_id)}`, !eventsOnly && entry.participation && PARTICIPATION_LABELS[entry.participation]]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          </View>
          {entry.sentiment && entry.sentiment !== 'not_applicable' ? (
            <Text style={styles.body}>{SENTIMENT_LABELS[entry.sentiment]}</Text>
          ) : null}
        </View>
      )}

      {rated.length > 0 && (
        <View style={styles.block}>
          <Text style={styles.section}>Events</Text>
          {rated.map(({ ev, r }) => (
            <View key={ev.code} style={styles.card}>
              <View style={styles.row}>
                <RatingDot value={r!.rating} size={24} faces={faces} />
                <Text style={[styles.body, styles.flex, styles.strong]}>{ev.name}</Text>
                <Text style={styles.muted}>{coachName(r!.coach_id) ?? ''}</Text>
              </View>
              {r!.notes ? <Text style={styles.body}>{r!.notes}</Text> : null}
            </View>
          ))}
        </View>
      )}

      {entry.notes ? (
        <View style={styles.block}>
          <Text style={styles.section}>Comments</Text>
          <Text style={styles.body}>{entry.notes}</Text>
        </View>
      ) : null}
    </>
  );
}

function statusLine(e: Entry): string {
  if (e.status === 'draft') return 'Draft: not submitted yet';
  if (!e.finalized_at) return 'Submitted';
  const until = new Date(new Date(e.finalized_at).getTime() + 24 * 3600_000);
  if (isEditable(e)) {
    return `Submitted · can be edited until ${until.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`;
  }
  return 'Submitted · locked';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { ...readable, padding: 20, gap: 20 },
  flex: { flex: 1 },
  block: { gap: 8 },
  card: { gap: 10, padding: 14, borderRadius: 12, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  section: { fontSize: 17, fontWeight: '700', color: colors.text },
  big: { fontSize: 20, fontWeight: '700', color: colors.text },
  body: { fontSize: 16, color: colors.text, lineHeight: 22 },
  strong: { fontWeight: '600' },
  muted: { fontSize: 14, color: colors.muted },
});
