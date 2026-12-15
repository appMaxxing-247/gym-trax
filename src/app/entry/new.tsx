import * as Crypto from 'expo-crypto';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chips, ErrorText, colors } from '@/components/form';
import { loadSchedule } from '@/data/athletes';
import { entryToDraft, findEntryFor, isEditable, type Entry } from '@/data/entries';
import { emptyEntry } from '@/domain/entry';
import { laterToday, practiceFor } from '@/domain/practice';
import { formatTime } from '@/domain/schedule';
import { EntryForm } from '@/features/entry/entry-form';
import { formatPracticeDate, slotLabel, timedSlots, type Slot } from '@/features/entry/format';
import { errorMessage } from '@/lib/errors';
import { useFamily } from '@/state/family';

type Day = 'today' | 'yesterday';
const DAYS = [
  { value: 'today' as const, label: 'Today' },
  { value: 'yesterday' as const, label: 'Yesterday' },
];

/**
 * Log a practice: today's practice that has started (or yesterday's last), else an extra
 * practice. If that practice already has an entry, this edits it instead of adding another.
 */
export default function NewEntry() {
  const { athletes, familyId } = useFamily();
  const athlete = athletes[0];
  const [now] = useState(() => new Date());
  const [day, setDay] = useState<Day>('today');
  const [newId, setNewId] = useState(() => Crypto.randomUUID());
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [found, setFound] = useState<{ key: string; entry: Entry | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const target = slots ? practiceFor(slots, now, day) : null;
  const slotId = target?.occurrence?.slot.id ?? null;
  const key = target ? `${target.date}/${slotId ?? 'extra'}` : null;

  useEffect(() => {
    if (!athlete) return;
    loadSchedule(athlete.id)
      .then((rows) => setSlots(timedSlots(rows)))
      .catch((e) => setError(errorMessage(e, 'Could not load the schedule.')));
  }, [athlete]);

  useEffect(() => {
    if (!athlete || !target || !key) return;
    let cancelled = false;
    findEntryFor(athlete.id, target.date, slotId)
      .then((entry) => !cancelled && setFound({ key, entry }))
      .catch((e) => !cancelled && setError(errorMessage(e, 'Could not check for an existing entry.')));
    return () => {
      cancelled = true;
    };
    // target is derived from key; key alone decides when to look again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athlete, key]);

  const header = (
    <Stack.Screen
      options={{
        title: 'Log practice',
        headerLeft: () => (
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
            <Text style={styles.headerButton}>Cancel</Text>
          </Pressable>
        ),
      }}
    />
  );

  if (!athlete || !familyId) return null;
  if (error) {
    return (
      <SafeAreaView style={styles.center}>
        {header}
        <ErrorText>{error}</ErrorText>
        <Button title="Close" variant="secondary" onPress={() => router.back()} />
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

  const existing = found.entry;
  const upcoming = day === 'today' && !target.occurrence ? laterToday(slots ?? [], now) : null;
  const heading = (
    <View style={styles.heading}>
      <Chips<Day>
        options={DAYS}
        selected={[day]}
        onToggle={(d) => {
          setDay(d);
          setNewId(Crypto.randomUUID());
        }}
      />
      <Text style={styles.title}>{formatPracticeDate(target.date, 'long')}</Text>
      <Text style={styles.subtitle}>
        {slotLabel(target.occurrence?.slot)}
        {existing ? ` · ${existing.status === 'draft' ? 'continuing your draft' : 'already submitted'}` : ''}
      </Text>
      {upcoming && (
        <Text style={styles.notice}>
          {`Today's ${formatTime(upcoming.slot.start)} practice hasn't started yet, so this logs an extra practice. To log the ${formatTime(upcoming.slot.start)} practice, come back once it starts.`}
        </Text>
      )}
    </View>
  );

  if (existing && !isEditable(existing)) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.center}>
        {header}
        {heading}
        <Text style={styles.subtitle}>This practice was submitted more than 24 hours ago and is locked.</Text>
        <Button title="View entry" onPress={() => router.replace(`/entry/${existing.id}`)} />
      </SafeAreaView>
    );
  }

  return (
    <>
      {header}
      <EntryForm
        key={`${key}/${existing?.id ?? newId}`}
        athlete={athlete}
        familyId={familyId}
        entryId={existing?.id ?? newId}
        practiceDate={target.date}
        slotId={slotId}
        heading={heading}
        initial={existing ? entryToDraft(existing) : emptyEntry}
        submitted={existing?.status === 'final'}
        onSaved={() => router.back()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: colors.white },
  heading: { gap: 6 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text, marginTop: 8 },
  subtitle: { fontSize: 15, color: colors.muted },
  notice: { fontSize: 14, color: '#6B5400', backgroundColor: '#FFF4CC', padding: 12, borderRadius: 10, overflow: 'hidden', marginTop: 4 },
  headerButton: { fontSize: 17, color: colors.primary },
});
