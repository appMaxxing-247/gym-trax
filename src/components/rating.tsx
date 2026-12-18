import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RATINGS, ratingFor } from '@/domain/rating';
import { colors } from './form';

export type RatingStyle = 'colors' | 'faces';

/** Face for each rating: 4 big smile, 3 small smile, 2 neutral, 1 frown. */
const FACE_NAMES: Record<number, string> = { 4: 'big smile', 3: 'smile', 2: 'neutral face', 1: 'frown' };

/**
 * Four colored circles, blue (best) to red. Large for the overall effort, small for events.
 * With `allowClear`, tapping the chosen circle again clears it (skips the event).
 * `faces` draws a smiley face on each circle for younger athletes (athlete.rating_style).
 */
export function RatingPicker({ value, onChange, size = 'large', allowClear = false, label, faces = false }: {
  value: number | null;
  onChange: (value: number | null) => void;
  size?: 'large' | 'small';
  allowClear?: boolean;
  label: string;
  faces?: boolean;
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
            accessibilityLabel={`${label}: ${r.label}${faces ? `, ${FACE_NAMES[r.value]}` : ''}`}
            hitSlop={6}
            style={[
              styles.ring,
              { width: d + 10, height: d + 10, borderRadius: (d + 10) / 2 },
              on && { borderColor: r.color },
            ]}
          >
            <View
              style={[
                styles.center,
                { width: d, height: d, borderRadius: d / 2, backgroundColor: r.color },
                value !== null && !on && styles.faded,
              ]}
            >
              {faces ? (
                <Face value={r.value} size={d} />
              ) : (
                on && <Text style={[styles.check, size === 'small' && styles.checkSmall]}>✓</Text>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A read-only dot for lists. Dashed outline when there is no rating; a face if asked and big enough. */
export function RatingDot({ value, size = 14, faces = false }: { value: number | null; size?: number; faces?: boolean }) {
  const r = value === null ? undefined : ratingFor(value);
  return (
    <View
      accessibilityLabel={r ? `${r.label}${faces ? `, ${FACE_NAMES[r.value]}` : ''}` : 'Not rated'}
      style={[
        styles.center,
        { width: size, height: size, borderRadius: size / 2 },
        r ? { backgroundColor: r.color } : styles.empty,
      ]}
    >
      {r && faces && size >= 24 ? <Face value={r.value} size={size} /> : null}
    </View>
  );
}

/**
 * A simple face drawn with views, sized to its circle: two eyes and a mouth that goes from a big
 * open smile (4) to a frown (1). Dark features on yellow, white on the other colors.
 */
function Face({ value, size: d }: { value: number; size: number }) {
  const ink = value === 2 ? '#3A3000' : colors.white;
  const eye = Math.max(3, d * 0.12);
  const stroke = Math.max(2, d * 0.07);
  const mouthWidth = d * 0.46;

  let mouth;
  if (value === 4) {
    // Big smile: a filled half-disc.
    mouth = (
      <View
        style={{
          width: mouthWidth,
          height: mouthWidth / 2,
          backgroundColor: ink,
          borderBottomLeftRadius: mouthWidth / 2,
          borderBottomRightRadius: mouthWidth / 2,
        }}
      />
    );
  } else if (value === 3) {
    // Small smile: a shallow U.
    mouth = (
      <View
        style={{
          width: mouthWidth,
          height: d * 0.16,
          borderColor: ink,
          borderBottomWidth: stroke,
          borderLeftWidth: stroke,
          borderRightWidth: stroke,
          borderBottomLeftRadius: mouthWidth / 2,
          borderBottomRightRadius: mouthWidth / 2,
          borderTopWidth: 0,
        }}
      />
    );
  } else if (value === 2) {
    mouth = <View style={{ width: mouthWidth * 0.85, height: stroke, borderRadius: stroke / 2, backgroundColor: ink }} />;
  } else {
    // Frown: an upside-down U.
    mouth = (
      <View
        style={{
          width: mouthWidth,
          height: d * 0.16,
          marginTop: d * 0.06,
          borderColor: ink,
          borderTopWidth: stroke,
          borderLeftWidth: stroke,
          borderRightWidth: stroke,
          borderTopLeftRadius: mouthWidth / 2,
          borderTopRightRadius: mouthWidth / 2,
          borderBottomWidth: 0,
        }}
      />
    );
  }

  return (
    <View style={[styles.center, { gap: d * 0.12 }]} pointerEvents="none">
      <View style={{ flexDirection: 'row', gap: d * 0.22 }}>
        <View style={{ width: eye, height: eye, borderRadius: eye / 2, backgroundColor: ink }} />
        <View style={{ width: eye, height: eye, borderRadius: eye / 2, backgroundColor: ink }} />
      </View>
      {mouth}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  rowLarge: { paddingHorizontal: 4 },
  ring: { borderWidth: 3, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.35 },
  check: { color: colors.white, fontSize: 28, fontWeight: '800', textAlign: 'center', lineHeight: 64 },
  checkSmall: { fontSize: 18, lineHeight: 40 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.muted },
});
