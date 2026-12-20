import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { Button, FormScreen, Intro } from '@/components/form';
import { formatInviteCode } from '@/data/coaching';
import { useSession } from '@/lib/use-session';

/**
 * Opened from an invite link (gymtrax://invite/CODE). Signed in: on to the code screen with the
 * code filled in. Signed out: sign in first, then open the link again.
 */
export default function InviteLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session } = useSession();

  if (session) return <Redirect href={{ pathname: '/coach/join', params: { code } }} />;
  return (
    <FormScreen>
      <Intro title="You've been invited to coach">
        Sign in first, then open the invite link again, or enter code {formatInviteCode(code ?? '')} after signing in.
      </Intro>
      <Button title="Sign in" onPress={() => router.replace('/sign-in')} />
    </FormScreen>
  );
}
