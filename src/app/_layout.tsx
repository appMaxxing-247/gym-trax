import { Stack } from 'expo-router';

import { useSession } from '@/lib/use-session';

export default function RootLayout() {
  const { session, loading } = useSession();
  if (loading) return null; // keep the splash screen until the stored session is read

  const signedIn = !!session;
  return (
    <Stack screenOptions={{ headerTitleAlign: 'center' }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" options={{ title: 'Gym Trax' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
