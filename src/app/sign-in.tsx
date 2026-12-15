import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoogleSigninButton } from '@react-native-google-signin/google-signin';

import {
  isAppleAvailable,
  isGoogleConfigured,
  signInWithApple,
  signInWithGoogle,
  type SignInResult,
} from '@/lib/auth';
import { errorMessage } from '@/lib/errors';

export default function SignIn() {
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [isAdult, setIsAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    isAppleAvailable().then(setAppleAvailable);
  }, []);

  async function run(signIn: () => Promise<SignInResult>) {
    setBusy(true);
    setError(null);
    try {
      await signIn(); // on success the layout switches to Home
    } catch (e) {
      setError(errorMessage(e, 'Sign-in failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  const noProviders = !appleAvailable && !isGoogleConfigured;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.intro}>
        <Text style={styles.title}>Gym Trax</Text>
        <Text style={styles.body}>
          Track how practice went, with a rating and notes from your athlete&apos;s coach.
        </Text>
      </View>

      <View style={styles.confirm}>
        <Switch value={isAdult} onValueChange={setIsAdult} accessibilityLabel="Parent or guardian confirmation" />
        <Text style={styles.confirmText}>
          I&apos;m a parent or guardian, 18 or older. Gym Trax accounts belong to an adult, with each
          athlete as a profile.
        </Text>
      </View>

      <View style={[styles.buttons, !isAdult && styles.disabled]} pointerEvents={isAdult && !busy ? 'auto' : 'none'}>
        {appleAvailable && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={8}
            style={styles.appleButton}
            onPress={() => run(signInWithApple)}
          />
        )}
        {isGoogleConfigured && (
          <GoogleSigninButton
            size={GoogleSigninButton.Size.Wide}
            style={styles.googleButton}
            disabled={!isAdult || busy}
            onPress={() => run(signInWithGoogle)}
          />
        )}
        {noProviders && (
          <Text style={styles.body}>
            No sign-in method is set up on this device yet. Apple sign-in needs an iOS development
            build; Google sign-in needs its client IDs in .env.
          </Text>
        )}
      </View>

      {busy && <ActivityIndicator />}
      {error && <Text style={styles.error}>{error}</Text>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 32 },
  intro: { gap: 8 },
  title: { fontSize: 32, fontWeight: '700' },
  body: { fontSize: 16, color: '#444' },
  confirm: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  confirmText: { flex: 1, fontSize: 14, color: '#444' },
  buttons: { gap: 12, alignItems: 'stretch' },
  disabled: { opacity: 0.4 },
  appleButton: { height: 48 },
  googleButton: { alignSelf: 'stretch', height: 52 },
  error: { color: '#B3261E', textAlign: 'center' },
});
