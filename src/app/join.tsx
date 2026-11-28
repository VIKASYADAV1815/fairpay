import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, Alert, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SoftCard } from '@/components/SoftCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FadeIn } from '@/components/FadeIn';
import { MemberAvatar } from '@/components/MemberAvatar';
import { useTripStore } from '@/store/trips';
import { useAuthStore } from '@/store/auth';
import { useColors } from '@/store/theme';
import { parseInvitePayload } from '@/lib/invite';
import { invitePreview, type InvitePreview } from '@/lib/db/remote';
import { ensureSession } from '@/lib/account';
import { space, type } from '@/theme/tokens';

/**
 * Join a group with a code / link / QR.
 * Step 1: code → preview.  Step 2: "Which one is you?" — claim the name
 * the group already added for you, or join as someone new.
 */
export default function JoinScreen() {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const params = useLocalSearchParams<{ code?: string }>();
  const joinByInviteCodeAsync = useTripStore((s) => s.joinByInviteCodeAsync);
  const myName = useAuthStore((s) => s.name);
  const [code, setCode] = useState(params.code ?? '');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [claimId, setClaimId] = useState<string | null>(null);
  const [newName, setNewName] = useState(myName || '');
  const [loading, setLoading] = useState(false);

  const lookup = async (raw: string) => {
    const parsed = parseInvitePayload(raw);
    if (!parsed) {
      Alert.alert('Invalid code', 'Enter the 6-character code from your friend.');
      return;
    }
    setLoading(true);
    try {
      await ensureSession();
      const p = await invitePreview(parsed);
      if (!p) {
        Alert.alert('Group not found', 'Check the code and try again.');
        return;
      }
      if (p.alreadyMember) {
        await useTripStore.getState().sync();
        router.replace({ pathname: '/trip/[id]', params: { id: p.tripId } });
        return;
      }
      setCode(parsed);
      setPreview(p);
      // pre-select the slot whose name matches mine
      const mine = p.members.find(
        (m) => !m.claimed && myName && m.name.trim().toLowerCase() === myName.trim().toLowerCase(),
      );
      setClaimId(mine?.id ?? null);
    } catch (err: any) {
      Alert.alert('No connection', err?.message?.includes('fetch') ? 'Check your internet and try again.' : err?.message ?? 'Try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (params.code) lookup(params.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code]);

  const join = async () => {
    if (!preview) return;
    if (!claimId && !newName.trim()) {
      Alert.alert('Your name', 'Tell the group what to call you.');
      return;
    }
    setLoading(true);
    try {
      const claimedName = preview.members.find((m) => m.id === claimId)?.name;
      const nameToUse = claimedName ?? newName.trim();
      if (!myName && nameToUse) useAuthStore.getState().updateProfile({ name: nameToUse });
      const trip = await joinByInviteCodeAsync(code, nameToUse, claimId);
      router.replace({ pathname: '/trip/[id]', params: { id: trip?.id ?? preview.tripId } });
    } catch (err: any) {
      Alert.alert('Could not join', err?.message || 'Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const open = preview?.members.filter((m) => !m.claimed) ?? [];
  const onApp = preview?.members.filter((m) => m.claimed) ?? [];

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom + space.xl },
      ]}
    >
      <ScreenHeader title="Join group" />

      {!preview ? (
        <>
          <FadeIn>
            <Text style={[styles.hero, { color: c.text }]}>Enter invite code</Text>
            <Text style={[styles.sub, { color: c.textSecondary }]}>
              A friend shared a Fairpay link or code? Paste it here.
            </Text>
          </FadeIn>

          <SoftCard tone="fill" style={styles.codeCard}>
            <TextInput
              value={code}
              onChangeText={setCode}
              placeholder="ABC123"
              placeholderTextColor={c.textTertiary}
              style={[styles.codeInput, { color: c.text }]}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={80}
              selectionColor={c.accent}
              onSubmitEditing={() => lookup(code)}
            />
          </SoftCard>

          <View style={styles.orRow}>
            <View style={[styles.line, { backgroundColor: c.fillSecondary }]} />
            <Text style={[styles.or, { color: c.textTertiary }]}>or</Text>
            <View style={[styles.line, { backgroundColor: c.fillSecondary }]} />
          </View>

          <Pressable onPress={() => router.push('/scan')}>
            <SoftCard style={styles.scan}>
              <View style={[styles.scanIcon, { backgroundColor: c.accent }]}>
                <Ionicons name="qr-code-outline" size={22} color={c.accentInk} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.scanTitle, { color: c.text }]}>Scan QR</Text>
                <Text style={[styles.scanBody, { color: c.textSecondary }]}>
                  Point your camera at the invite QR
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
            </SoftCard>
          </Pressable>

          <View style={{ flex: 1 }} />
          <PrimaryButton
            label={loading ? 'Finding group…' : 'Continue'}
            variant="accent"
            disabled={code.trim().length < 4 || loading}
            onPress={() => lookup(code)}
          />
        </>
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space.xl }}>
            <FadeIn>
              <Text style={[styles.sub, { color: c.textSecondary, marginBottom: 4 }]}>You're joining</Text>
              <Text style={[styles.hero, { color: c.text }]}>{preview.name}</Text>
              <Text style={[styles.meta, { color: c.textSecondary }]}>
                {preview.members.length} {preview.members.length === 1 ? 'person' : 'people'} · {preview.currency}
                {onApp.length ? ` · ${onApp.map((m) => m.name).join(', ')}` : ''}
              </Text>
            </FadeIn>

            {open.length > 0 ? (
              <>
                <Text style={[styles.section, { color: c.textSecondary }]}>Which one is you?</Text>
                {open.map((m) => {
                  const on = claimId === m.id;
                  return (
                    <Pressable key={m.id} onPress={() => setClaimId(on ? null : m.id)}>
                      <SoftCard style={[styles.person, on && { backgroundColor: c.accent }]}>
                        <MemberAvatar name={m.name} size={36} />
                        <Text style={[styles.personName, { color: on ? c.accentInk : c.text }]}>{m.name}</Text>
                        <Ionicons
                          name={on ? 'checkmark-circle' : 'ellipse-outline'}
                          size={22}
                          color={on ? c.accentInk : c.textTertiary}
                        />
                      </SoftCard>
                    </Pressable>
                  );
                })}
                <Text style={[styles.hint, { color: c.textTertiary }]}>
                  Picking your name keeps the expenses already added for you.
                </Text>
              </>
            ) : null}

            {!claimId ? (
              <>
                <Text style={[styles.section, { color: c.textSecondary }]}>
                  {open.length ? "I'm not on the list — call me" : 'Your name'}
                </Text>
                <SoftCard tone="fill" style={{ paddingHorizontal: space.lg }}>
                  <TextInput
                    value={newName}
                    onChangeText={setNewName}
                    placeholder="Your name"
                    placeholderTextColor={c.textTertiary}
                    style={[styles.nameInput, { color: c.text }]}
                    maxLength={60}
                    selectionColor={c.accent}
                  />
                </SoftCard>
              </>
            ) : null}
          </ScrollView>

          {loading ? <ActivityIndicator color={c.accent} style={{ marginBottom: space.md }} /> : null}
          <PrimaryButton
            label={loading ? 'Joining…' : claimId ? `Join as ${open.find((m) => m.id === claimId)?.name}` : 'Join group'}
            variant="accent"
            disabled={loading || (!claimId && !newName.trim())}
            onPress={join}
          />
          <Pressable onPress={() => setPreview(null)} style={{ marginTop: space.md }}>
            <Text style={[styles.footnote, { color: c.textTertiary }]}>Use a different code</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.xl },
  hero: { ...type.title1 },
  sub: { ...type.body, marginTop: space.sm, marginBottom: space.xxxl },
  meta: { ...type.footnote, marginTop: space.xs },
  section: { ...type.footnote, marginTop: space.xxl, marginBottom: space.sm, marginLeft: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
  personName: { ...type.body, flex: 1, fontWeight: '600' },
  hint: { ...type.caption1, marginTop: space.xs, marginLeft: 4 },
  nameInput: { fontSize: 17, paddingVertical: space.md },
  codeCard: { paddingHorizontal: space.lg },
  codeInput: {
    ...type.largeTitle,
    letterSpacing: 4,
    textAlign: 'center',
    paddingVertical: space.xl,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginVertical: space.xxl,
  },
  line: { flex: 1, height: 1 },
  or: { ...type.caption1, fontWeight: '700' },
  scan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  scanIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanTitle: { ...type.subheadline },
  scanBody: { ...type.caption1, marginTop: 2 },
  footnote: {
    ...type.caption1,
    textAlign: 'center',
  },
});
