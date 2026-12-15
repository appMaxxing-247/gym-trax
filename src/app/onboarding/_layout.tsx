import { Stack } from 'expo-router';

import { OnboardingDraftProvider } from '@/features/onboarding/draft';

export default function OnboardingLayout() {
  return (
    <OnboardingDraftProvider>
      <Stack screenOptions={{ headerTitleAlign: 'center', headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="index" options={{ title: 'Athlete (1 of 3)' }} />
        <Stack.Screen name="coaches" options={{ title: 'Coaches (2 of 3)' }} />
        <Stack.Screen name="schedule" options={{ title: 'Schedule (3 of 3)' }} />
      </Stack>
    </OnboardingDraftProvider>
  );
}
