import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { supabase } from './supabase';

// Push notifications: "report ready" when a coach sends colors or the family submits a report.
// The server queues and sends them (supabase migration 20261220000100); this module registers
// the phone's Expo push token and opens the report when a notification is tapped.

/** The report this phone just saved: its own "report ready" alert is not shown while open. */
let savedHere: string | null = null;
export function markSavedHere(entryId: string) {
  savedHere = entryId;
}

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const fromThisPhone = n.request.content.data?.entryId === savedHere;
    return { shouldShowBanner: !fromThisPhone, shouldShowList: true, shouldPlaySound: !fromThisPhone, shouldSetBadge: false };
  },
});

let registeredToken: string | null = null;

async function register(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Practice reports',
      importance: AndroidImportance.HIGH,
    });
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw error;
  registeredToken = token;
}

/** Forgets this phone on sign-out, so the next account's reports don't arrive here by mistake. */
export async function unregisterPush(): Promise<void> {
  if (!registeredToken) return;
  await supabase.from('push_token').delete().eq('token', registeredToken);
  registeredToken = null;
}

export type PushStatus = 'unknown' | 'undetermined' | 'granted' | 'denied';

/**
 * Notification permission for this phone. Registers the token whenever permission is granted
 * (every launch, so a new token or account is picked up). `enable` asks for permission.
 */
export function usePushNotifications() {
  const [status, setStatus] = useState<PushStatus>('unknown');

  useEffect(() => {
    let cancelled = false;
    Notifications.getPermissionsAsync().then(async (p) => {
      if (cancelled) return;
      setStatus(p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied');
      if (p.granted) await register().catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    const p = await Notifications.requestPermissionsAsync();
    setStatus(p.granted ? 'granted' : 'denied');
    if (p.granted) await register();
  }, []);

  return { status, enable };
}

/** Opens the report when a notification is tapped, including one that launched the app. */
export function useOpenTappedReport(enabled: boolean) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!enabled || !response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const entryId = response.notification.request.content.data?.entryId;
    if (typeof entryId === 'string') {
      router.push(`/entry/${entryId}`);
      Notifications.clearLastNotificationResponse();
    }
  }, [enabled, response]);
}
