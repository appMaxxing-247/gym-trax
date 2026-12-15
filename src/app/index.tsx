import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { RATINGS } from '@/domain/rating';

// Placeholder Home until onboarding and the entry list land (build plan steps 4 and 5).
export default function Home() {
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
