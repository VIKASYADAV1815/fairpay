import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { useColors, useThemeStore } from '@/store/theme';
import { useAuthStore } from '@/store/auth';
import { supabase } from '@/lib/supabase';
import { startSessionSync } from '@/lib/session';
import { listenForNotificationTaps } from '@/lib/push';

function useAuthDeepLink() {
  useEffect(() => {
    const handle = async (url: string | null) => {
      if (!url) return;
      
      // Handle Supabase Auth callback links
      if (
        url.includes('access_token=') ||
        url.includes('refresh_token=') ||
        url.includes('type=signup') ||
        url.includes('type=magiclink')
      ) {
        try {
          const hashIdx = url.indexOf('#');
          const queryIdx = url.indexOf('?');
          const paramsStr =
            hashIdx !== -1
              ? url.slice(hashIdx + 1)
              : queryIdx !== -1
              ? url.slice(queryIdx + 1)
              : '';
          const params = new URLSearchParams(paramsStr);
          const accessToken = params.get('access_token');
          const refreshToken = params.get('refresh_token');
          if (accessToken && refreshToken) {
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            useAuthStore.getState().setShowWelcomeModal(true);
            router.replace('/');
            return;
          }
        } catch (e) {
          console.warn('Failed to handle auth deep link:', e);
        }
      }
      // invite and payment links are routed by +native-intent.tsx
    };

    Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, []);
}

export default function RootLayout() {
  const c = useColors();
  const darkMode = useThemeStore((s) => s.darkMode);
  useAuthDeepLink();

  // Account (guest if needed) → sync → realtime → push
  useEffect(() => {
    startSessionSync();
    return listenForNotificationTaps();
  }, []);

  return (
    <>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen
          name="scan"
          options={{ animation: 'slide_from_bottom', presentation: 'fullScreenModal' }}
        />
        <Stack.Screen name="pro" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="privacy" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="faq" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="about" options={{ animation: 'slide_from_right' }} />
      </Stack>
    </>
  );
}
