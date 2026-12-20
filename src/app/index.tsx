import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorText, colors, readable } from '@/components/form';
import { sf } from '@/components/header';
import { RatingDot } from '@/components/rating';
import { loadSchedule } from '@/data/athletes';
import { loadCoaches, loadEntries, type Coach, type Entry } from '@/data/entries';
import { colorCounts, filterEntries, type ColorFilter, type SortOrder } from '@/domain/history';
import { formatCountdown, localDate, nextPractice, practiceToLog } from '@/domain/practice';
import { RATINGS } from '@/domain/rating';
import { formatTime, weekdayLabel, type Weekday } from '@/domain/schedule';
import { formatPracticeDate, slotLabel, timedSlots, type Slot } from '@/features/entry/format';
import { signOut } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { usePushNotifications } from '@/lib/notifications';
import { useFamily } from '@/state/family';

type Data = { slots: Slot[]; entries: Entry[]; coaches: Coach[] };

export default function Home() {
  const { athletes, coached, setView } = useFamily();
  const athlete = athletes[0];
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [filter, setFilter] = useState<ColorFilter>('all');
  const [order, setOrder] = useState<SortOrder>('newest');
  const push = usePushNotifications();

  const load = useCallback(async () => {
    if (!athlete) return;
    try {
      const [slots, entries, coaches] = await Promise.all([
        loadSchedule(athlete.id),
        loadEntries(athlete.id),
        loadCoaches(athlete.id, true),
      ]);
      setData({ slots: timedSlots(slots), entries, coaches });
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Could not load practices.'));
    }
    setNow(new Date());
  }, [athlete]);

  // Reload on focus, e.g. after logging or editing a practice.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Keep the countdown current.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const coachName = (id: string | null) => data?.coaches.find((c) => c.id === id)?.display_name ?? null;
  const counts = data ? colorCounts(data.entries) : null;
  const shown = data ? filterEntries(data.entries, filter, order) : [];

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <Stack.Screen options={{ title: athlete?.first_name ?? 'Gym Trax' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Menu icon={sf('person.crop.circle')} accessibilityLabel="Account">
          <Stack.Toolbar.MenuAction icon={sf('slider.horizontal.3')} onPress={() => router.push('/settings')}>
            Settings and coaches
          </Stack.Toolbar.MenuAction>
          {coached.length > 0 ? (
            <Stack.Toolbar.MenuAction icon={sf('figure.gymnastics')} onPress={() => setView('coach')}>
              Switch to coaching
            </Stack.Toolbar.MenuAction>
          ) : null}
          <Stack.Toolbar.MenuAction icon={sf('person.badge.plus')} onPress={() => router.push('/coach/join')}>
            I coach too: enter an invite code
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon={sf('rectangle.portrait.and.arrow.right')} destructive onPress={() => signOut()}>
            Sign out
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon={sf('plus')} accessibilityLabel="Log practice" onPress={() => router.push('/entry/new')}>
          Log practice
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {error ? <ErrorText>{error}</ErrorText> : null}
        {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}

        {data && <PracticeCard slots={data.slots} entries={data.entries} now={now} />}

        {push.status === 'undetermined' && (
          <View style={styles.notify}>
            <Text style={styles.notifyTitle}>Know when colors arrive</Text>
            <Text style={styles.muted}>
              Get a notification when a coach sends colors or a practice report is submitted.
            </Text>
            <Button title="Turn on notifications" variant="secondary" onPress={() => push.enable().catch(() => {})} />
          </View>
        )}

        {data && data.entries.length > 0 && counts && (
          <View style={styles.filters}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              <FilterChip label={`All ${data.entries.length}`} on={filter === 'all'} onPress={() => setFilter('all')} />
              {RATINGS.map((r) => (
                <FilterChip
                  key={r.key}
                  label={String(counts[r.value])}
                  dot={r.value}
                  accessibilityLabel={`${r.label}: ${counts[r.value]}`}
                  on={filter === r.value}
                  onPress={() => setFilter(filter === r.value ? 'all' : r.value)}
                />
              ))}
              <FilterChip
                label={`Absent ${counts.absent}`}
                on={filter === 'absent'}
                onPress={() => setFilter(filter === 'absent' ? 'all' : 'absent')}
              />
            </ScrollView>
            <Pressable
              onPress={() => setOrder(order === 'newest' ? 'oldest' : 'newest')}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={styles.sort}>{order === 'newest' ? 'Newest first ↓' : 'Oldest first ↑'}</Text>
            </Pressable>
          </View>
        )}

        {data && data.entries.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No practices logged yet</Text>
            <Text style={styles.muted}>After practice, hand the phone to a coach to pick a color.</Text>
          </View>
        )}

        {data && data.entries.length > 0 && shown.length === 0 && (
          <Text style={styles.muted}>No practices match this filter.</Text>
        )}

        {shown.map((e) => (
          <EntryRow
            key={e.id}
            entry={e}
            faces={athlete?.rating_style === 'faces'}
            coach={coachName(e.coach_id)}
            slot={data?.slots.find((s) => s.id === e.slot_id)}
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

/** The countdown to the next practice, and the button to log the one that has started. */
function PracticeCard({ slots, entries, now }: { slots: Slot[]; entries: Entry[]; now: Date }) {
  const toLog = practiceToLog(slots, now);
  const next = nextPractice(slots, now);
  const today = localDate(now);
  const logged = toLog ? entries.find((e) => e.practice_date === today && e.slot_id === toLog.slot.id) : undefined;

  let headline: string;
  let detail: string | null = null;
  if (slots.length === 0) headline = 'No practices scheduled';
  else if (!next) headline = 'No practice in the next week';
  else if (next.inProgress) headline = `Practice now · ends ${formatTime(next.slot.end)}`;
  else {
    const day = localDate(next.start) === today ? 'Today' : weekdayLabel(next.slot.weekday as Weekday);
    headline = `Next practice in ${formatCountdown(next.start.getTime() - now.getTime())}`;
    detail = `${day} ${formatTime(next.slot.start)} – ${formatTime(next.slot.end)}`;
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{headline}</Text>
      {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      <LogAction toLog={!!toLog} logged={logged} />
      {!toLog && <Text style={styles.muted}>Tap ＋ to log an extra practice.</Text>}
    </View>
  );
}

function LogAction({ toLog, logged }: { toLog: boolean; logged: Entry | undefined }) {
  if (logged?.status === 'final') {
    return (
      <Pressable onPress={() => router.push(`/entry/${logged.id}`)} accessibilityRole="button">
        <Text style={styles.done}>✓ Today&apos;s practice is logged</Text>
      </Pressable>
    );
  }
  if (!toLog) return null;
  return (
    <Button
      title={logged ? 'Finish today’s draft' : 'Log today’s practice'}
      onPress={() => router.push('/entry/new')}
    />
  );
}

function FilterChip({ label, on, onPress, dot, accessibilityLabel }: {
  label: string;
  on: boolean;
  onPress: () => void;
  dot?: number;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[styles.chip, on && styles.chipOn]}
    >
      {dot !== undefined && <RatingDot value={dot} size={14} />}
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function EntryRow({ entry, coach, slot, faces }: {
  entry: Entry;
  coach: string | null;
  slot: Slot | undefined;
  faces: boolean;
}) {
  const absent = entry.participation === 'absent';
  const sub = [entry.slot_id ? slotLabel(slot).replace(' practice', '') : 'Extra practice', !absent && coach]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      onPress={() => router.push(`/entry/${entry.id}`)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {absent ? (
        <Text style={styles.absent}>—</Text>
      ) : entry.rating === null && entry.events.length > 0 ? (
        // Events only: a small cluster of the event colors in the overall dot's place.
        <View style={styles.cluster} accessibilityLabel="Event colors only">
          {entry.events.slice(0, 6).map((r) => (
            <RatingDot key={r.id} value={r.rating} size={11} />
          ))}
        </View>
      ) : (
        <RatingDot value={entry.rating} size={28} faces={faces} />
      )}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>
          {formatPracticeDate(entry.practice_date)}
          {absent ? '  ·  Absent' : ''}
        </Text>
        <Text style={styles.muted} numberOfLines={1}>{sub}</Text>
        {entry.events.length > 0 && entry.rating !== null && (
          <View style={styles.eventDots}>
            {entry.events.map((r) => (
              <RatingDot key={r.id} value={r.rating} size={10} />
            ))}
          </View>
        )}
      </View>
      {entry.status === 'draft' && <Text style={styles.badge}>Draft</Text>}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { ...readable, padding: 20, gap: 12 },
  loading: { marginTop: 40 },
  notify: { gap: 8, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  notifyTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  card: { gap: 10, padding: 16, borderRadius: 14, backgroundColor: colors.surface, marginBottom: 8 },
  cardTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  done: { fontSize: 16, color: '#2E9E4F', fontWeight: '600' },
  muted: { fontSize: 14, color: colors.muted },
  filters: { gap: 8 },
  filterRow: { gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  chipOn: { borderColor: colors.primary, backgroundColor: '#E8F0FC' },
  chipText: { fontSize: 14, color: colors.text },
  chipTextOn: { color: colors.primary, fontWeight: '600' },
  sort: { fontSize: 14, color: colors.primary, alignSelf: 'flex-end' },
  empty: { gap: 6, paddingVertical: 24, alignItems: 'center' },
  emptyTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.surface },
  pressed: { opacity: 0.6 },
  absent: { width: 28, textAlign: 'center', fontSize: 20, color: colors.muted },
  rowText: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  cluster: { width: 28, flexDirection: 'row', flexWrap: 'wrap', gap: 3, justifyContent: 'center' },
  eventDots: { flexDirection: 'row', gap: 4, marginTop: 2 },
  badge: { fontSize: 12, fontWeight: '700', color: '#8A6D00', backgroundColor: '#FFF4CC', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  chevron: { fontSize: 22, color: colors.muted },
});
