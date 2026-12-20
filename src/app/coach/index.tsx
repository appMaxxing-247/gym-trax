import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorText, colors, readable } from '@/components/form';
import { sf } from '@/components/header';
import { RatingDot } from '@/components/rating';
import { loadSchedule } from '@/data/athletes';
import type { CoachedAthlete } from '@/data/coaching';
import { findEntryFor, type Entry } from '@/data/entries';
import { formatCountdown, nextPractice, practiceFor } from '@/domain/practice';
import { formatTime } from '@/domain/schedule';
import { slotLabel, timedSlots, type Slot } from '@/features/entry/format';
import { signOut } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { useFamily } from '@/state/family';

/** Today's practice for one athlete, as of `at` (when the list loaded). */
type Today = { slots: Slot[]; slot: Slot | null; entry: Entry | null; at: Date };

/** The coach's view: their linked athletes, today's practice for each, and what's been rated. */
export default function CoachHome() {
  const { coached, familyId, setView } = useFamily();
  const [today, setToday] = useState<Record<string, Today>>({});
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const now = new Date();
      const rows = await Promise.all(
        coached.map(async ({ athlete }) => {
          const slots = timedSlots(await loadSchedule(athlete.id));
          const target = practiceFor(slots, now, 'today');
          const entry = await findEntryFor(athlete.id, target.date, target.occurrence?.slot.id ?? null);
          return [athlete.id, { slots, slot: target.occurrence?.slot ?? null, entry, at: now }] as const;
        }),
      );
      setToday(Object.fromEntries(rows));
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Could not load your athletes.'));
    }
    setLoaded(true);
  }, [coached]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <Stack.Screen options={{ title: 'My athletes' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Menu icon={sf('person.crop.circle')} accessibilityLabel="Account">
          {familyId ? (
            <Stack.Toolbar.MenuAction icon={sf('house')} onPress={() => setView('family')}>
              Switch to my family
            </Stack.Toolbar.MenuAction>
          ) : null}
          <Stack.Toolbar.MenuAction icon={sf('person.badge.plus')} onPress={() => router.push('/coach/join')}>
            Enter an invite code
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon={sf('rectangle.portrait.and.arrow.right')} destructive onPress={() => signOut()}>
            Sign out
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {error ? <ErrorText>{error}</ErrorText> : null}
        {!loaded && !error ? <ActivityIndicator style={styles.loading} /> : null}
        <Text style={styles.muted}>Tap an athlete to send your colors for today&apos;s practice.</Text>
        {coached.map((c) => (
          <AthleteRow key={c.athlete.id} item={c} today={today[c.athlete.id]} />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function AthleteRow({ item, today }: { item: CoachedAthlete; today: Today | undefined }) {
  const { athlete, coach } = item;
  const entry = today?.entry ?? null;
  const mine = entry
    ? [
        ...(entry.coach_id === coach.id && entry.rating !== null ? [entry.rating] : []),
        ...entry.events.filter((r) => r.coach_id === coach.id).map((r) => r.rating),
      ]
    : [];

  let status: string;
  if (!today) status = '';
  else if (mine.length > 0) status = 'You sent your colors';
  else if (entry?.participation === 'absent') status = 'Absent today';
  else if (today.slot) status = `${slotLabel(today.slot)} · not rated by you yet`;
  else {
    const next = nextPractice(today.slots, today.at);
    status = next
      ? next.inProgress
        ? `Practicing now, until ${formatTime(next.slot.end)}`
        : `Next practice in ${formatCountdown(next.start.getTime() - today.at.getTime())}`
      : 'No practice scheduled';
  }

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => router.push({ pathname: '/coach/rate/[athleteId]', params: { athleteId: athlete.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Rate ${athlete.first_name}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.flex}>
          <Text style={styles.name}>{athlete.first_name}</Text>
          <Text style={styles.muted}>{status}</Text>
          {mine.length > 0 && (
            <View style={styles.dots}>
              {mine.map((r, i) => (
                <RatingDot key={i} value={r} size={14} />
              ))}
            </View>
          )}
        </View>
        <Text style={styles.action}>{mine.length > 0 ? 'Change' : 'Rate'}</Text>
      </Pressable>
      {entry && entry.status === 'final' ? (
        <Pressable onPress={() => router.push(`/entry/${entry.id}`)} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.link}>View today&apos;s report</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { ...readable, padding: 20, gap: 12 },
  loading: { marginTop: 40 },
  card: { gap: 8, padding: 14, borderRadius: 14, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.6 },
  flex: { flex: 1, gap: 3 },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  dots: { flexDirection: 'row', gap: 4, marginTop: 2 },
  action: { fontSize: 16, fontWeight: '600', color: colors.primary },
  link: { fontSize: 15, color: colors.primary },
});
