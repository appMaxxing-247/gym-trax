import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, ErrorText, FormScreen, Intro, colors } from '@/components/form';
import { signOut } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { useFamily } from '@/state/family';

/** First screen for a new account: set up an athlete (parent), or join as a coach. */
export default function Welcome() {
  const { startFamily } = useFamily();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function parent() {
    setBusy(true);
    setError(null);
    try {
      await startFamily(); // the layout then shows onboarding
    } catch (e) {
      setError(errorMessage(e, 'Could not set up your family.'));
      setBusy(false);
    }
  }

  return (
    <FormScreen>
      <Intro title="Welcome to Gym Trax">How will you use the app?</Intro>
      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={styles.choice}>
        <Text style={styles.choiceTitle}>I&apos;m a parent or guardian</Text>
        <Text style={styles.body}>Set up your athlete, their coaches and practice schedule, and see every practice report.</Text>
        <Button title="Set up my athlete" onPress={parent} busy={busy} />
      </View>

      <View style={styles.choice}>
        <Text style={styles.choiceTitle}>I&apos;m a coach</Text>
        <Text style={styles.body}>Enter the invite code a family sent you, then rate their athlete&apos;s practices on your phone.</Text>
        <Button title="Enter an invite code" variant="secondary" onPress={() => router.push('/coach/join')} disabled={busy} />
      </View>

      <Button title="Sign out" variant="secondary" onPress={() => signOut()} disabled={busy} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  choice: { gap: 10, padding: 16, borderRadius: 14, backgroundColor: colors.surface },
  choiceTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, color: colors.muted, lineHeight: 21 },
});
