import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, colors, readable } from '@/components/form';
import { signOut } from '@/lib/auth';
import { useSession } from '@/lib/use-session';
import { FamilyProvider, useFamily } from '@/state/family';

export default function RootLayout() {
  const { session, loading } = useSession();
  if (loading) return null; // keep the splash screen until the stored session is read

  return (
    <FamilyProvider key={session?.user.id ?? 'signed-out'} userId={session?.user.id ?? null}>
      <RootStack signedIn={!!session} />
    </FamilyProvider>
  );
}

function RootStack({ signedIn }: { signedIn: boolean }) {
  const family = useFamily();
  if (signedIn && family.status === 'loading') return null;
  if (signedIn && family.status === 'error') {
    return <LoadError message={family.error} onRetry={family.retry} />;
  }

  const onboarded = family.athletes.length > 0;
  return (
    <Stack screenOptions={{ headerTitleAlign: 'center' }}>
      <Stack.Protected guard={signedIn && onboarded}>
        <Stack.Screen name="index" />
        <Stack.Screen name="settings" options={{ title: 'Settings', headerBackTitle: 'Back' }} />
        <Stack.Screen name="entry/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="entry/[id]/index" options={{ title: 'Practice', headerBackTitle: 'Back' }} />
        <Stack.Screen name="entry/[id]/edit" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

function LoadError({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  return (
    <SafeAreaView style={styles.error}>
      <View style={styles.column}>
        <Text style={styles.errorTitle}>Couldn&apos;t load your account</Text>
        <Text style={styles.errorBody}>{message ?? 'Check your connection and try again.'}</Text>
        <Button title="Try again" onPress={onRetry} />
        <Button title="Sign out" variant="secondary" onPress={() => signOut()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.white },
  column: { ...readable, gap: 12 },
  errorTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  errorBody: { fontSize: 15, color: colors.muted },
});
