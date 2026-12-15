import { Stack } from 'expo-router';
import { Button, StyleSheet, Text, View } from 'react-native';

import { RATINGS } from '@/domain/rating';
import { signOut } from '@/lib/auth';
import { useSession } from '@/lib/use-session';

// Placeholder Home until onboarding and the entry list land (build plan steps 4 and 5).
export default function Home() {
  const { session } = useSession();
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Gym Trax' }} />
      <Text style={styles.heading}>{"Today's Practice Effort"}</Text>
      <View style={styles.row}>
        {RATINGS.map((r) => (
          <View
            key={r.key}
            accessibilityLabel={r.label}
            style={[styles.circle, { backgroundColor: r.color }]}
          />
        ))}
      </View>
      <Text style={styles.caption}>Blue is the best practice, red the hardest.</Text>
      <Text style={styles.caption}>Signed in{session?.user.email ? ` as ${session.user.email}` : ''}</Text>
      <Button title="Sign out" onPress={() => signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  heading: { fontSize: 20, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 16 },
  circle: { width: 64, height: 64, borderRadius: 32 },
  caption: { color: '#666' },
});
