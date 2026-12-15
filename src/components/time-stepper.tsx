import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatTime, stepTime } from '@/domain/schedule';
import { colors } from './form';

/** Picks a time in 15-minute steps. Plain JS, so no native picker or new build is needed. */
export function TimeStepper({ label, value, onChange }: {
  label: string;
  value: number;
  onChange: (minutes: number) => void;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <StepButton text="−" a11y={`${label} 15 minutes earlier`} onPress={() => onChange(stepTime(value, -1))} onLongPress={() => onChange(stepTime(value, -4))} />
        <Text style={styles.value} accessibilityLabel={`${label} ${formatTime(value)}`}>{formatTime(value)}</Text>
        <StepButton text="+" a11y={`${label} 15 minutes later`} onPress={() => onChange(stepTime(value, 1))} onLongPress={() => onChange(stepTime(value, 4))} />
      </View>
    </View>
  );
}

function StepButton({ text, a11y, onPress, onLongPress }: { text: string; a11y: string; onPress: () => void; onLongPress: () => void }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={a11y} style={styles.step}>
      <Text style={styles.stepText}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: 8 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, color: colors.primary },
  value: { fontSize: 16, fontWeight: '600', color: colors.text },
});
