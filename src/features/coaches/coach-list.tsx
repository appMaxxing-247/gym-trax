import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Button, ErrorText, Field, TextField, colors } from '@/components/form';
import { addCoach, createCoachInvite, formatInviteCode, unlinkCoach } from '@/data/coaching';
import { loadCoaches, type Coach } from '@/data/entries';
import type { Athlete } from '@/data/family';
import { errorMessage } from '@/lib/errors';

/**
 * The athlete's coaches, for the family: invite a coach to rate on their own phone (share a
 * code and link), see who is linked, unlink, or add a coach to the list.
 */
export function CoachList({ athlete }: { athlete: Athlete }) {
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      loadCoaches(athlete.id)
        .then(setCoaches)
        .catch((e) => setError(errorMessage(e, 'Could not load coaches.'))),
    [athlete.id],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  async function invite(c: Coach) {
    setBusy(c.id);
    setError(null);
    try {
      const code = await createCoachInvite(c.id);
      await Share.share({
        message:
          `${c.display_name}, you're invited to rate ${athlete.first_name}'s practices on Gym Trax. ` +
          `Install the app, sign in, choose "I'm a coach" and enter code ${formatInviteCode(code)}. ` +
          `With the app installed you can also open gymtrax://invite/${code} (valid 14 days).`,
      });
    } catch (e) {
      setError(errorMessage(e, 'Could not create an invite.'));
    }
    setBusy(null);
  }

  function unlink(c: Coach) {
    Alert.alert(
      `Unlink ${c.display_name}?`,
      `${c.display_name} will no longer see ${athlete.first_name}'s reports or rate on their own phone. Their past colors stay.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unlink',
          style: 'destructive',
          onPress: async () => {
            try {
              await unlinkCoach(c.id);
              await reload();
            } catch (e) {
              setError(errorMessage(e, 'Could not unlink this coach.'));
            }
          },
        },
      ],
    );
  }

  async function add() {
    setBusy('add');
    setError(null);
    try {
      await addCoach(athlete.family_id, athlete.id, newName);
      setNewName('');
      await reload();
    } catch (e) {
      setError(errorMessage(e, 'Could not add this coach.'));
    }
    setBusy(null);
  }

  return (
    <Field
      label="Coaches"
      hint={`Invite a coach to rate ${athlete.first_name}'s practices on their own phone. You get a notification each time they send colors.`}
    >
      <View style={styles.group}>
        {coaches.map((c) => (
          <View key={c.id} style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.name}>{c.display_name}</Text>
              <Text style={styles.status}>{c.user_id ? 'Rates on their own phone' : 'Not invited yet, or invite not accepted'}</Text>
            </View>
            {c.user_id ? (
              <Pressable onPress={() => unlink(c)} accessibilityRole="button" hitSlop={10}>
                <Text style={styles.unlink}>Unlink</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => invite(c)} disabled={busy !== null} accessibilityRole="button" hitSlop={10}>
                <Text style={styles.invite}>{busy === c.id ? 'Inviting…' : 'Invite'}</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>
      <View style={styles.addRow}>
        <View style={styles.flex}>
          <TextField label="Add a coach" placeholder="Coach's name" value={newName} onChangeText={setNewName} maxLength={60} />
        </View>
      </View>
      <Button title="Add coach" variant="secondary" onPress={add} busy={busy === 'add'} disabled={!newName.trim() || busy !== null} />
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Field>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: 12, backgroundColor: colors.surface, paddingHorizontal: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  flex: { flex: 1 },
  name: { fontSize: 16, color: colors.text, fontWeight: '600' },
  status: { fontSize: 13, color: colors.muted, marginTop: 2 },
  invite: { fontSize: 16, color: colors.primary, fontWeight: '600' },
  unlink: { fontSize: 15, color: colors.error },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
});
