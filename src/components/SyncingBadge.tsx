/**
 * Syncing Badge - Shows sync status in header
 */

import { Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MotiView } from 'moti';
import { useColors } from '@/store/theme';
import { useTripStore } from '@/store/trips';
import { useOutbox } from '@/lib/db/outbox';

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

  return (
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
