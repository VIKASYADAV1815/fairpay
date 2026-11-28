/**
 * Syncing Badge - Shows sync status in header
 */

import { Text, StyleSheet, ActivityIndicator, Pressable, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MotiView } from 'moti';
import { useColors } from '@/store/theme';
import { useTripStore } from '@/store/trips';
import { useOutbox } from '@/lib/db/outbox';

/** Plain-language hint for the most common setup mistakes. */
function hintFor(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('anonymous')) return 'Supabase → Authentication → Sign In / Providers → turn ON "Allow anonymous sign-ins".';
  if (m.includes('relation') || m.includes('does not exist') || m.includes('could not find the function') || m.includes('schema cache'))
    return 'The database is missing the Fairpay tables. Run supabase/migrations/20261128000000_fairpay_v2.sql in the Supabase SQL Editor.';
  if (m.includes('invalid api key') || m.includes('jwt') || m.includes('apikey'))
    return 'The anon key in .env looks wrong. Copy it again from Settings → API, then restart with: npx expo start --clear';
  if (m.includes('network') || m.includes('fetch') || m.includes('failed to fetch'))
    return 'Cannot reach Supabase. Check EXPO_PUBLIC_SUPABASE_URL and your internet, then restart with --clear.';
  if (m.includes('permission') || m.includes('rls') || m.includes('row-level'))
    return 'Database permissions rejected the request. Re-run the v2 migration SQL.';
  return 'Pull to refresh to retry. If it keeps happening, send this message to support.';
}

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

/** idle when everything is on the server; offline when changes are waiting */
function useSyncStatus(): SyncStatus {
  const syncing = useTripStore((s) => s.syncing);
  const error = useTripStore((s) => s.error);
  const queued = useOutbox((s) => s.queue.length);
  if (syncing && queued > 0) return 'syncing';
  if (queued > 0) return 'offline';
  if (error) return 'error';
  return 'idle';
}

export function SyncingBadge() {
  const colors = useColors();
  const status = useSyncStatus();
  const error = useTripStore((st) => st.error);
  const outboxError = useOutbox((st) => st.lastError);

  if (status === 'idle') return null;
  const label = status === 'offline' ? 'Will sync when online' : undefined;

  const config = {
    syncing: {
      icon: null,
      text: 'Syncing...',
      color: colors.accent,
    },
    offline: {
      icon: 'cloud-offline-outline' as const,
      text: 'Offline',
      color: colors.textSecondary,
    },
    error: {
      icon: 'alert-circle-outline' as const,
      text: 'Sync error',
      color: colors.danger,
    },
  }[status];

  if (!config) return null;

  const showError = () => {
    const msg = error || outboxError || 'Unknown error';
    Alert.alert('Sync problem', `${msg}\n\n${hintFor(msg)}`);
  };

  const body = (
    <MotiView
      from={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      style={[
        styles.badge,
        {
          backgroundColor: status === 'syncing' ? '#0A0A0A' : colors.fillSecondary,
        },
      ]}
    >
      {status === 'syncing' ? (
        <ActivityIndicator size="small" color={config.color} />
      ) : (
        <Ionicons name={config.icon!} size={14} color={config.color} />
      )}
      <Text style={[styles.text, { color: config.color }]}>
        {label ?? config.text}
      </Text>
    </MotiView>
  );
  return status === 'error' || (status === 'offline' && outboxError) ? <Pressable onPress={showError}>{body}</Pressable> : body;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
  },
});
