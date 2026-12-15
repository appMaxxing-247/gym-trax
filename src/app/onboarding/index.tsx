import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, Chips, ErrorText, Field, FormScreen, Intro, TextField } from '@/components/form';
import { DISCIPLINE_LABELS } from '@/domain/labels';
import { optionalText, validateBirthYear, validateFirstName } from '@/domain/profile';
import { loadPrograms, programsFor, type Program } from '@/data/programs';
import { useOnboardingDraft } from '@/features/onboarding/draft';

const NOT_LISTED = '__not_listed__';

export default function AthleteStep() {
  const { draft, update } = useOnboardingDraft();
  const [programs, setPrograms] = useState<Program[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [triedNext, setTriedNext] = useState(false);

  const fetchPrograms = () =>
    loadPrograms().then(setPrograms, () => setLoadError("Couldn't load the level list. Check your connection."));
  useEffect(() => {
    fetchPrograms();
  }, []);
  const retryPrograms = () => {
    setLoadError(null);
    fetchPrograms();
  };

  const offered = draft.discipline && programs ? programsFor(programs, draft.discipline) : [];
  const program = offered.find((p) => p.code === draft.programCode);

  function next() {
    setTriedNext(true);
    const name = validateFirstName(draft.firstName);
    const year = validateBirthYear(draft.birthYear, new Date().getFullYear());
    const club = optionalText(draft.clubName);
    const city = optionalText(draft.clubCity);
    const found = {
      firstName: name.ok ? null : name.error,
      birthYear: year.ok ? null : year.error,
      discipline: draft.discipline ? null : 'Choose WAG or MAG.',
      program: draft.discipline && !draft.programPicked ? 'Choose a program, or Not listed.' : null,
      level: draft.programCode && !draft.levelCode ? 'Choose a level.' : null,
      clubName: club.ok ? null : club.error,
      clubCity: city.ok ? null : city.error,
    };
    setErrors(found);
    if (Object.values(found).every((e) => !e)) router.push('/onboarding/coaches');
  }

  return (
    <FormScreen footer={<Button title="Next: coaches" onPress={next} />}>
      <Intro title="Tell us about your athlete">
        You can add more athletes later. We only ask for a first name and birth year.
      </Intro>

      <TextField
        label="First name"
        value={draft.firstName}
        onChangeText={(firstName) => update({ firstName })}
        autoCapitalize="words"
        autoComplete="off"
        textContentType="none"
        error={triedNext ? errors.firstName : null}
      />
      <TextField
        label="Birth year"
        value={draft.birthYear}
        onChangeText={(birthYear) => update({ birthYear: birthYear.replace(/\D/g, '').slice(0, 4) })}
        keyboardType="number-pad"
        placeholder="2014"
        maxLength={4}
        error={triedNext ? errors.birthYear : null}
      />

      <Field label="Discipline" error={triedNext ? errors.discipline : null}>
        <Chips
          options={(['WAG', 'MAG'] as const).map((d) => ({ value: d, label: DISCIPLINE_LABELS[d] }))}
          selected={draft.discipline ? [draft.discipline] : []}
          onToggle={(discipline) =>
            discipline !== draft.discipline &&
            update({ discipline, programPicked: false, programCode: null, levelCode: null })
          }
        />
      </Field>

      {draft.discipline && (
        <Field
          label="Program"
          hint="Pick “Not listed” if your athlete's program isn't here yet."
          error={triedNext ? errors.program : null}
        >
          {programs ? (
            <Chips
              options={[
                ...offered.map((p) => ({ value: p.code, label: p.name.replace('USA Gymnastics ', '') })),
                { value: NOT_LISTED, label: 'Not listed' },
              ]}
              selected={draft.programPicked ? [draft.programCode ?? NOT_LISTED] : []}
              onToggle={(code) =>
                update({ programPicked: true, programCode: code === NOT_LISTED ? null : code, levelCode: null })
              }
            />
          ) : loadError ? (
            <>
              <ErrorText>{loadError}</ErrorText>
              <Button title="Try again" variant="secondary" onPress={retryPrograms} />
            </>
          ) : (
            <ActivityIndicator />
          )}
        </Field>
      )}

      {program && (
        <Field label="Level" error={triedNext ? errors.level : null}>
          <Chips
            options={program.levels.map((l) => ({ value: l.code, label: l.name }))}
            selected={draft.levelCode ? [draft.levelCode] : []}
            onToggle={(levelCode) => update({ levelCode })}
          />
        </Field>
      )}

      <TextField
        label="Club (optional)"
        value={draft.clubName}
        onChangeText={(clubName) => update({ clubName })}
        placeholder="Gym name"
        autoCapitalize="words"
        error={triedNext ? errors.clubName : null}
      />
      <TextField
        label="Club city (optional)"
        value={draft.clubCity}
        onChangeText={(clubCity) => update({ clubCity })}
        autoCapitalize="words"
        error={triedNext ? errors.clubCity : null}
      />
    </FormScreen>
  );
}
