import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, ErrorText, FormScreen, Intro, TextField } from '@/components/form';
import { CloseToolbar } from '@/components/header';
import { acceptCoachInvite } from '@/data/coaching';
import { errorMessage } from '@/lib/errors';
import { useFamily } from '@/state/family';

/** A coach enters (or arrives from a link with) a family's invite code. */
export default function JoinAsCoach() {
  const params = useLocalSearchParams<{ code?: string }>();
  const { refresh, setView } = useFamily();
  const [code, setCode] = useState(params.code ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const result = await acceptCoachInvite(code);
      await refresh();
      setJoined(result ? `You now coach ${result.athlete_name} as ${result.coach_name}.` : 'You are linked.');
    } catch (e) {
      setError(errorMessage(e, 'Could not accept this invite.'));
    }
    setBusy(false);
  }

  function done() {
    setView('coach');
    router.dismissTo('/coach');
  }

  return (
    <FormScreen>
      <Stack.Screen options={{ title: 'Join as a coach' }} />
      <CloseToolbar onPress={() => router.back()} />
      {joined ? (
        <>
          <Intro title="You're linked">{joined}</Intro>
          <Button title="Go to my athletes" onPress={done} />
        </>
      ) : (
        <>
          <Intro title="Enter your invite code">
            A family sends this code from the Gym Trax app. It looks like ABCD-EFGH-JKMN.
          </Intro>
          <TextField
            label="Invite code"
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="ABCD-EFGH-JKMN"
          />
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button title="Accept invite" onPress={accept} busy={busy} disabled={code.replace(/[^A-Za-z0-9]/g, '').length < 12} />
        </>
      )}
    </FormScreen>
  );
}
