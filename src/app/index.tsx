import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, colors } from '@/components/form';
import { loadSchedule } from '@/data/athletes';
import { formatTime, fromPgTime, sortSlots, weekdayLabel, type Weekday } from '@/domain/schedule';
import { signOut } from '@/lib/auth';
import { useFamily } from '@/state/family';

// Placeholder Home: shows the saved profile until the entry list and countdown land (step 5).
export default function Home() {
  const { athletes } = useFamily();
  const athlete = athletes[0];
  const [practices, setPractices] = useState<string[]>([]);

  useEffect(() => {
    if (!athlete) return;
    loadSchedule(athlete.id).then((slots) =>
      setPractices(
        sortSlots(
          slots.map((s) => ({ weekday: s.weekday as Weekday, start: fromPgTime(s.start_time), end: fromPgTime(s.end_time) })),
        ).map((s) => `${weekdayLabel(s.weekday)}  ${formatTime(s.start)} – ${formatTime(s.end)}`),
      ),
    );
  }, [athlete]);

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.container}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Stack.Screen options={{ title: athlete?.first_name ?? 'Gym Trax' }} />
        <Text style={styles.heading}>Practices</Text>
        {practices.map((p) => (
          <Text key={p} style={styles.item}>{p}</Text>
        ))}
        <Text style={styles.note}>The practice log and countdown come next.</Text>
        <Button title="Sign out" variant="secondary" onPress={() => signOut()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  container: { padding: 24, gap: 12 },
  heading: { fontSize: 20, fontWeight: '700', color: colors.text },
  item: { fontSize: 16, color: colors.text },
  note: { fontSize: 14, color: colors.muted, marginVertical: 12 },
});
