/**
 * Push notifications: register this phone's Expo push token so friends'
 * actions ("Virat added Fuel ₹1,500 — your share ₹500") arrive instantly.
 * Sending happens in the database (see supabase/migrations), not here.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { savePushToken } from '@/lib/db/remote';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let registeredFor: string | null = null;

export async function registerForPush(userId: string): Promise<string | null> {
  if (registeredFor === userId) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Group activity',
        // eslint-disable-next-line import/namespace -- re-exported; typecheck verifies it
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted;
    if (!granted && current.canAskAgain) {
      granted = (await Notifications.requestPermissionsAsync()).granted;
    }
    if (!granted) return null;

    const projectId =
      (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    if (!projectId) {
      console.warn('[push] No EAS projectId — run `npx eas-cli init` once. Push disabled.');
      return null;
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await savePushToken(userId, token, Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web');
    registeredFor = userId;
    return token;
  } catch (e) {
    // Expo Go / simulator / no Firebase config: app still works without push
    console.warn('[push] not available:', (e as Error)?.message);
    return null;
  }
}

function openFromNotification(data: any) {
  const tripId = data?.tripId;
  if (typeof tripId !== 'string') return;
  router.push({ pathname: '/trip/[id]', params: { id: tripId } });
}

/** Tap on a notification → open that group. Returns an unsubscribe fn. */
export function listenForNotificationTaps(): () => void {
  Notifications.getLastNotificationResponseAsync()
    .then((r) => r && openFromNotification(r.notification.request.content.data))
    .catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener((r) =>
    openFromNotification(r.notification.request.content.data),
  );
  return () => sub.remove();
}
