import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, ErrorText, FormScreen, Intro, ListRow, TextField } from '@/components/form';
import { addCoachName } from '@/domain/profile';
import { useOnboardingDraft } from '@/features/onboarding/draft';

export default function CoachesStep() {
  const { draft, update } = useOnboardingDraft();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [triedNext, setTriedNext] = useState(false);

  function add() {
    const result = addCoachName(draft.coaches, name);
    if (!result.ok) return setError(result.error);
    update({ coaches: result.value });
    setName('');
    setError(null);
  }

  function next() {
    setTriedNext(true);
    if (draft.coaches.length > 0) router.push('/onboarding/schedule');
  }

  return (
    <FormScreen footer={<Button title="Next: schedule" onPress={next} />}>
      <Intro title={`${draft.firstName.trim() || 'Your athlete'}'s coaches`}>
        Add the coaches who might rate a practice. After practice, the coach picks their name from
        this list. You can change it later.
      </Intro>

      <TextField
        label="Coach name"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        onSubmitEditing={add}
        submitBehavior="submit"
        returnKeyType="done"
        autoCapitalize="words"
        placeholder="Coach Kim"
        error={error}
      />
      <Button title="Add coach" variant="secondary" onPress={add} disabled={!name.trim()} />

      <View style={{ gap: 8 }}>
        {draft.coaches.map((coach) => (
          <ListRow
            key={coach}
            text={coach}
            removeLabel={`Remove ${coach}`}
            onRemove={() => update({ coaches: draft.coaches.filter((c) => c !== coach) })}
          />
        ))}
      </View>
      {triedNext && draft.coaches.length === 0 && <ErrorText>Add at least one coach.</ErrorText>}
    </FormScreen>
  );
}
