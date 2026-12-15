import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorText, colors } from '@/components/form';
import { loadSchedule } from '@/data/athletes';
import { entryToDraft, isEditable, loadEntry, type Entry } from '@/data/entries';
import { EntryForm } from '@/features/entry/entry-form';
import { formatPracticeDate, slotLabel, timedSlots, type Slot } from '@/features/entry/format';
import { errorMessage } from '@/lib/errors';
import { useFamily } from '@/state/family';

export default function EditEntry() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { athletes, familyId } = useFamily();
  const [loaded, setLoaded] = useState<{ entry: Entry | null; slot: Slot | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const entry = await loadEntry(id);
        const slots = entry?.slot_id ? timedSlots(await loadSchedule(entry.athlete_id)) : [];
        if (!cancelled) setLoaded({ entry, slot: slots.find((s) => s.id === entry?.slot_id) ?? null });
      } catch (e) {
        if (!cancelled) setError(errorMessage(e, 'Could not load this practice.'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const header = (
    <Stack.Screen
      options={{
        title: 'Edit practice',
        headerLeft: () => (
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
            <Text style={styles.headerButton}>Cancel</Text>
          </Pressable>
        ),
      }}
    />
  );

  const entry = loaded?.entry;
  const athlete = athletes.find((a) => a.id === entry?.athlete_id);
  if (error || (loaded && (!entry || !athlete || !familyId || !isEditable(entry)))) {
    return (
      <SafeAreaView style={styles.center}>
        {header}
        <ErrorText>
          {error ?? (entry && !isEditable(entry) ? 'This entry is locked: entries can be changed for 24 hours after submitting.' : 'This practice was not found.')}
        </ErrorText>
        <Button title="Close" variant="secondary" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }
  if (!entry || !athlete || !familyId) {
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
      <EntryForm
        athlete={athlete}
        familyId={familyId}
        entryId={entry.id}
        practiceDate={entry.practice_date}
        slotId={entry.slot_id}
        heading={
          <View style={styles.heading}>
            <Text style={styles.title}>{formatPracticeDate(entry.practice_date, 'long')}</Text>
            <Text style={styles.subtitle}>{slotLabel(loaded?.slot)}</Text>
          </View>
        }
        initial={entryToDraft(entry)}
        submitted={entry.status === 'final'}
        onSaved={() => router.back()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: colors.white },
  heading: { gap: 6 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 15, color: colors.muted },
  headerButton: { fontSize: 17, color: colors.primary },
});
