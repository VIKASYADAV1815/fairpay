import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { SoftCard } from '@/components/SoftCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FadeIn } from '@/components/FadeIn';
import { useColors } from '@/store/theme';
import {
  FREE_FEATURES,
  PAYWALL_ENABLED,
  PRO_FEATURES,
  TRIP_PASS_FEATURES,
  useProStore,
} from '@/store/pro';
import { initBilling, loadPrices, purchasePro, purchaseTripPass, restorePurchases, type PlanPrices } from '@/lib/billing';
import { space, type } from '@/theme/tokens';

function Bullets({ items, color, icon }: { items: readonly string[]; color: string; icon: string }) {
  return (
    <>
      {items.map((t) => (
        <View key={t} style={styles.row}>
          <Ionicons name={icon as any} size={18} color={color} />
          <Text style={[styles.rowText, { color }]}>{t}</Text>
        </View>
      ))}
    </>
  );
}

export default function ProScreen() {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const isPro = useProStore((s) => s.isPro);
  const scansLeft = useProStore((s) => s.scansLeft());
  const [prices, setPrices] = useState<PlanPrices>({});
  const [busy, setBusy] = useState<null | 'pro' | 'trip' | 'restore'>(null);

  useEffect(() => {
    if (!PAYWALL_ENABLED) return;
    initBilling().then(() => loadPrices().then(setPrices));
  }, []);

  const done = (msg: string) => Alert.alert('Done', msg, [{ text: 'OK', onPress: () => router.back() }]);

  const buyPro = async () => {
    setBusy('pro');
    const r = await purchasePro();
    if (r.ok) {
      useProStore.getState().setPro(true);
      done('Fairpay Pro is active. Thank you!');
    } else if (!r.cancelled) Alert.alert('Purchase failed', r.reason);
    setBusy(null);
  };

  const buyTrip = async () => {
    if (!tripId) return;
    setBusy('trip');
    const r = await purchaseTripPass();
    if (r.ok) {
      useProStore.getState().unlockTrip(String(tripId));
      done('Trip Pass unlocked for this group.');
    } else if (!r.cancelled) Alert.alert('Purchase failed', r.reason);
    setBusy(null);
  };

  const restore = async () => {
    setBusy('restore');
    const ok = await restorePurchases();
    useProStore.getState().setPro(ok);
    setBusy(null);
    Alert.alert(ok ? 'Restored' : 'Nothing to restore', ok ? 'Fairpay Pro is active again.' : 'No earlier purchase found on this store account.');
  };

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
        <Ionicons name="close" size={24} color={c.text} />
      </Pressable>
    </View>
  );

  // billing not set up yet → everything is free, nothing to buy
  if (!PAYWALL_ENABLED) {
    return (
      <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
        {header}
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}>
          <FadeIn>
            <Text style={[styles.kicker, { color: c.textSecondary }]}>Early access</Text>
            <Text style={[styles.title, { color: c.text }]}>Everything is free</Text>
            <Text style={[styles.body, { color: c.textSecondary }]}>
              Fairpay is new. While we grow, every feature is unlocked for you and your friends.
            </Text>
          </FadeIn>
          <SoftCard style={{ marginTop: space.xxl }}>
            <Bullets items={[...FREE_FEATURES, ...TRIP_PASS_FEATURES.slice(2), 'Everything in Pro']} color={c.text} icon="checkmark-circle" />
          </SoftCard>
          <Text style={[styles.note, { color: c.textTertiary }]}>
            Fairpay never holds your money. Payments go straight from friend to friend.
          </Text>
          <PrimaryButton label="Got it" variant="accent" onPress={() => router.back()} />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      {header}
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}>
        <FadeIn>
          <Text style={[styles.kicker, { color: c.textSecondary }]}>Fairpay plans</Text>
          <Text style={[styles.title, { color: c.text }]}>{isPro ? 'You are on Pro' : 'Free for everyday splitting'}</Text>
          <Text style={[styles.body, { color: c.textSecondary }]}>
            Splitting, notifications and pay links stay free, with no daily limits.
            {!isPro ? ` You have ${scansLeft} free receipt scan${scansLeft === 1 ? '' : 's'} left this month.` : ''}
          </Text>
        </FadeIn>

        <SoftCard style={{ marginTop: space.xl }}>
          <Text style={[styles.planName, { color: c.text }]}>Free</Text>
          <Bullets items={FREE_FEATURES} color={c.textSecondary} icon="checkmark" />
        </SoftCard>

        {tripId && !isPro ? (
          <SoftCard style={{ marginTop: space.md }}>
            <View style={styles.planHead}>
              <Text style={[styles.planName, { color: c.text }]}>Trip Pass</Text>
              <Text style={[styles.price, { color: c.text }]}>{prices.tripPass ?? '…'}</Text>
            </View>
            <Bullets items={TRIP_PASS_FEATURES} color={c.textSecondary} icon="checkmark" />
            <PrimaryButton label={busy === 'trip' ? 'Please wait…' : 'Unlock this trip'} onPress={buyTrip} disabled={busy !== null || !prices.tripPass} style={{ marginTop: space.md }} />
          </SoftCard>
        ) : null}

        {!isPro ? (
          <SoftCard style={{ marginTop: space.md, borderWidth: 2, borderColor: c.accent }}>
            <View style={styles.planHead}>
              <Text style={[styles.planName, { color: c.text }]}>Pro · yearly</Text>
              <Text style={[styles.price, { color: c.text }]}>{prices.pro ?? '…'}</Text>
            </View>
            <Bullets items={PRO_FEATURES} color={c.textSecondary} icon="checkmark" />
            <PrimaryButton label={busy === 'pro' ? 'Please wait…' : 'Go Pro'} variant="accent" onPress={buyPro} disabled={busy !== null || !prices.pro} style={{ marginTop: space.md }} />
          </SoftCard>
        ) : null}

        {busy === 'restore' ? <ActivityIndicator style={{ marginTop: space.lg }} color={c.text} /> : (
          <Pressable onPress={restore} style={{ alignItems: 'center', marginTop: space.lg }}>
            <Text style={[styles.link, { color: c.textSecondary }]}>Restore purchases</Text>
          </Pressable>
        )}
        <Text style={[styles.note, { color: c.textTertiary }]}>
          Pro renews every year until you cancel in Google Play or the App Store. Fairpay never holds your money.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.xl },
  header: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: space.sm, marginBottom: space.lg },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  kicker: { ...type.footnote, textTransform: 'uppercase', letterSpacing: 1 },
  title: { ...type.title1, marginTop: space.xs },
  body: { ...type.body, marginTop: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 5 },
  rowText: { ...type.subheadline, flex: 1 },
  planHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planName: { ...type.headline, marginBottom: space.xs },
  price: { ...type.headline },
  link: { ...type.footnote, fontWeight: '600' },
  note: { ...type.caption1, textAlign: 'center', marginVertical: space.xl },
});
