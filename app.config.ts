import type { ConfigContext, ExpoConfig } from 'expo/config';

// Extends app.json. The Google sign-in plugin needs the iOS URL scheme, which is the iOS
// OAuth client ID reversed, so it's added only once EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is set.
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins: ExpoConfig['plugins'] = [...(config.plugins ?? [])];

  if (iosClientId) {
    const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace('.apps.googleusercontent.com', '')}`;
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  }

  return { ...config, name: config.name ?? 'Gym Trax', slug: config.slug ?? 'gym-trax', plugins };
};
