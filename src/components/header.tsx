import { Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

// Native header buttons (UIBarButtonItem on iOS). Unlike custom header views, these follow the
// system's placement: on iPhone Duo, iOS moves them into a vertical bar at the side, with Close
// first. Apple asks for an icon plus a title on each item: the title is the accessibility label.

type Icon = ComponentProps<typeof Stack.Toolbar.Button>['icon'];

/** An SF Symbol on iOS. Android shows the button's title instead. */
export function sf(name: Icon & string): Icon | undefined {
  return Platform.OS === 'ios' ? name : undefined;
}

/** Close for modal screens: the top of the vertical bar on iPhone Duo. */
export function CloseToolbar({ onPress }: { onPress: () => void }) {
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button icon={sf('xmark')} accessibilityLabel="Cancel" onPress={onPress}>
        Cancel
      </Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
}
