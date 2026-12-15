import { useEffect, useState, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const colors = {
  text: '#1C1C1E',
  muted: '#6B6B70',
  border: '#D1D1D6',
  surface: '#F2F2F7',
  primary: '#1E6FD9',
  error: '#B3261E',
  white: '#FFFFFF',
};

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/**
 * Widest a column of content gets. Wide windows (the iPhone Duo's inner display, landscape,
 * iPad) center the column instead of stretching forms and buttons edge to edge.
 */
export const READABLE_WIDTH = 640;
export const readable = { width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' } as const;

/**
 * Scrolling form page with a fixed footer for the main action. The footer hides while the
 * keyboard is up, so the field being typed in stays visible above the keyboard.
 */
export function FormScreen({ children, footer, scrollRef }: {
  children: ReactNode;
  footer?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
}) {
  const keyboard = useKeyboardVisible();
  // Left and right safe-area edges too: some phones (e.g. iPhone Duo) put system UI at the side.
  // iOS: the scroll view makes room for the keyboard itself (automaticallyAdjustKeyboardInsets).
  return (
    <SafeAreaView edges={['left', 'right']} style={styles.flex}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {children}
      </ScrollView>
      {footer && !keyboard && (
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <View style={readable}>{footer}</View>
        </SafeAreaView>
      )}
    </SafeAreaView>
  );
}

export function Intro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={styles.intro}>
      <Text style={styles.title}>{title}</Text>
      {children ? <Text style={styles.body}>{children}</Text> : null}
    </View>
  );
}

export function Field({ label, hint, error, children }: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function TextField({ label, hint, error, style, ...input }: TextInputProps & {
  label: string;
  hint?: string;
  error?: string | null;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        {...input}
        style={[styles.input, error ? styles.inputError : null, style]}
      />
    </Field>
  );
}

export type Choice<T> = { value: T; label: string };

/** Tappable chips. Single-select unless `multiple` is set. */
export function Chips<T extends string | number>({ options, selected, onToggle }: {
  options: readonly Choice<T>[];
  selected: readonly T[];
  onToggle: (value: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onToggle(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({ title, onPress, disabled, busy, variant = 'primary' }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      style={[styles.button, primary ? styles.buttonPrimary : styles.buttonSecondary, (disabled || busy) && styles.dim]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? colors.white : colors.primary} />
      ) : (
        <Text style={[styles.buttonText, !primary && styles.buttonTextSecondary]}>{title}</Text>
      )}
    </Pressable>
  );
}

/** A removable row, e.g. a coach or a practice. */
export function ListRow({ text, onRemove, removeLabel }: { text: string; onRemove: () => void; removeLabel: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowText}>{text}</Text>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={removeLabel} hitSlop={12}>
        <Text style={styles.remove}>Remove</Text>
      </Pressable>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <Text style={styles.error}>{children}</Text>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.white },
  scroll: { ...readable, padding: 20, gap: 20 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.white },
  intro: { gap: 6 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  field: { gap: 8 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  hint: { fontSize: 13, color: colors.muted },
  error: { fontSize: 13, color: colors.error },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, color: colors.text },
  inputError: { borderColor: colors.error },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, color: colors.text },
  chipTextOn: { color: colors.white, fontWeight: '600' },
  button: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surface },
  buttonText: { fontSize: 17, fontWeight: '600', color: colors.white },
  buttonTextSecondary: { color: colors.primary },
  dim: { opacity: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.surface },
  rowText: { fontSize: 16, color: colors.text, flex: 1 },
  remove: { fontSize: 15, color: colors.error },
});
