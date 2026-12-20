import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

import { unregisterPush } from './notifications';
import { supabase } from './supabase';

export type SignInResult = 'signed_in' | 'cancelled';

const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/** Google sign-in works once its client IDs are configured (see .env). */
export const isGoogleConfigured =
  Platform.OS !== 'web' && !!googleWebClientId && (Platform.OS !== 'ios' || !!googleIosClientId);

if (isGoogleConfigured) {
  GoogleSignin.configure({ webClientId: googleWebClientId, iosClientId: googleIosClientId });
}

/** Sign in with Apple is offered on iOS devices that support it. */
export async function isAppleAvailable(): Promise<boolean> {
  return Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync());
}

export async function signInWithApple(): Promise<SignInResult> {
  // Apple signs a hash of the nonce into its token; Supabase checks it against the raw value.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      // Email only: we don't need the parent's name.
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw e;
  }
  if (!credential.identityToken) throw new Error('Apple did not return an identity token.');

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;
  return 'signed_in';
}

export async function signInWithGoogle(): Promise<SignInResult> {
  if (!isGoogleConfigured) throw new Error('Google sign-in is not configured.');

  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return 'cancelled';
    if (!response.data.idToken) throw new Error('Google did not return an ID token.');

    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: response.data.idToken,
    });
    if (error) throw error;
    return 'signed_in';
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return 'cancelled';
    throw e;
  }
}

export async function signOut(): Promise<void> {
  await unregisterPush().catch(() => undefined);
  if (isGoogleConfigured) {
    await GoogleSignin.signOut().catch(() => undefined);
  }
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
