import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RATINGS, ratingFor } from '@/domain/rating';
import { colors } from './form';

/**
 * Four colored circles, blue (best) to red. Large for the overall effort, small for events.
 * With `allowClear`, tapping the chosen circle again clears it (skips the event).
 */
export function RatingPicker({ value, onChange, size = 'large', allowClear = false, label }: {
  value: number | null;
  onChange: (value: number | null) => void;
  size?: 'large' | 'small';
  allowClear?: boolean;
  label: string;
}) {
  const d = size === 'large' ? 64 : 40;
  return (
    <View style={[styles.row, size === 'large' && styles.rowLarge]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {RATINGS.map((r) => {
        const on = value === r.value;
        return (
          <Pressable
            key={r.key}
            onPress={() => onChange(on && allowClear ? null : r.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${label}: ${r.label}`}
            hitSlop={6}
            style={[
              styles.ring,
              { width: d + 10, height: d + 10, borderRadius: (d + 10) / 2 },
              on && { borderColor: r.color },
            ]}
          >
            <View
              style={[
                { width: d, height: d, borderRadius: d / 2, backgroundColor: r.color },
                value !== null && !on && styles.faded,
              ]}
            >
              {on && <Text style={[styles.check, size === 'small' && styles.checkSmall]}>✓</Text>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A small read-only dot for lists. Shows a dashed outline when there is no rating. */
export function RatingDot({ value, size = 14 }: { value: number | null; size?: number }) {
  const r = value === null ? undefined : ratingFor(value);
  return (
    <View
      accessibilityLabel={r ? r.label : 'Not rated'}
      style={[
        { width: size, height: size, borderRadius: size / 2 },
        r ? { backgroundColor: r.color } : styles.empty,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  rowLarge: { paddingHorizontal: 4 },
  ring: { borderWidth: 3, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.35 },
  check: { color: colors.white, fontSize: 28, fontWeight: '800', textAlign: 'center', lineHeight: 64 },
  checkSmall: { fontSize: 18, lineHeight: 40 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.muted },
});
