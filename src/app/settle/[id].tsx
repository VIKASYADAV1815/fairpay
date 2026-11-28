import { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MotiView } from 'moti';
import { SoftCard } from '@/components/SoftCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FadeIn } from '@/components/FadeIn';
import { SettledUp } from '@/assets/illustrations';
import { useTripStore } from '@/store/trips';
import { useColors, useThemeStore } from '@/store/theme';
import { computeBalances, minimizeTransfers, settleAction, type Transfer } from '@/lib/settle';
import {
  buildPayLink,
  buildWhatsAppSettleMessage,
  openWhatsAppWithMessage,
} from '@/lib/settlePay';
import { formatMoney } from '@/lib/currency';
import { settleHint } from '@/lib/payments';
import { space, type } from '@/theme/tokens';
import { enter } from '@/theme/motion';

export default function SettleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const darkMode = useThemeStore((s) => s.darkMode);
  const trip = useTripStore((s) => s.trips.find((t) => t.id === id));
  const markTransferPaid = useTripStore((s) => s.markTransferPaid);
  const unmarkTransferPaid = useTripStore((s) => s.unmarkTransferPaid);

  // Balances already include confirmed shares and recorded settle-ups,
  // so whatever transfers remain are still owed.
  const balances = useMemo(
    () => (trip ? computeBalances(trip.members, trip.expenses, trip.paidTransfers) : []),
    [trip],
  );
  // "who pays whom" treats pending payments as sent, so nobody is asked to pay twice
  const unpaid = useMemo(
    () =>
      trip
        ? minimizeTransfers(
            computeBalances(trip.members, trip.expenses, trip.paidTransfers.map((p) => ({ ...p, pending: undefined }))),
          )
        : [],
    [trip],
  );
  const recorded = useMemo<(Transfer & { paidId: string; pending?: boolean })[]>(
    () =>
      (trip?.paidTransfers ?? []).map((p) => {
        const from = trip!.members.find((m) => m.id === p.fromId);
        const to = trip!.members.find((m) => m.id === p.toId);
        return {
          paidId: p.id,
          pending: p.pending,
          fromId: p.fromId,
          fromName: from?.name ?? 'Someone',
          toId: p.toId,
          toName: to?.name ?? 'Someone',
          amount: p.amount,
        };
      }),
    [trip],
  );
  const waiting = recorded.filter((p) => p.pending);
  const paid = recorded.filter((p) => !p.pending);
  const transfers = unpaid;

  if (!trip) {
    return (
      <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + space.xl }]}>
        <Text style={[styles.missing, { color: c.text }]}>Group not found</Text>
      </View>
    );
  }

  const notifyOne = async (t: Transfer) => {
    const method = t.toPayMethod;
    const payLink = buildPayLink({
      method,
      payeeName: t.toName,
      amount: t.amount,
      currency: trip.currency,
      note: trip.name,
    });

    if (!method?.handle) {
      Alert.alert(
        'No pay method',
        `Add a pay method for ${t.toName} (UPI, PayPal, Venmo…) so the link auto-fills. Message will still open.`,
      );
    }

    const message = buildWhatsAppSettleMessage({
      debtorName: t.fromName,
      creditorName: t.toName,
      amount: t.amount,
      tripName: trip.name,
      currency: trip.currency,
      method,
      payLink,
    });
    await openWhatsAppWithMessage(message);
  };

  /** One message for the group chat with every payment that's left */
  const notifyAll = async () => {
    const lines = unpaid.map((t) => {
      const link = buildPayLink({
        method: t.toPayMethod,
        payeeName: t.toName,
        amount: t.amount,
        currency: trip.currency,
        note: trip.name,
      });
      const how = t.toPayMethod?.handle ? ` (${t.toPayMethod.handle})` : '';
      return `• ${t.fromName} → ${t.toName}${how}: ${formatMoney(t.amount, trip.currency)}${link ? `\n   ${link}` : ''}`;
    });
    await openWhatsAppWithMessage(
      [`💸 *Settle up — ${trip.name}*`, ...lines, '— sent via Fairpay 💚'].join('\n'),
    );
  };

  const togglePaid = (t: Transfer & { paidId?: string }) => {
    if (t.paidId) {
      unmarkTransferPaid(trip.id, t.paidId);
    } else {
      markTransferPaid(trip.id, {
        fromId: t.fromId,
        toId: t.toId,
        amount: t.amount,
      });
    }
  };

  const { confirmTransfer } = useTripStore.getState();

  /** payer, receiver, or anyone when the receiver isn't on the app */
  const mine = (t: Transfer) => t.fromId === trip.myMemberId || settleAction(trip, t.fromId, t.toId) === 'record';
  const paidLabel = (t: Transfer) => {
    if (settleAction(trip, t.fromId, t.toId) === 'claim') return 'I paid';
    return t.toId === trip.myMemberId ? 'Received' : 'Paid';
  };

  const allClear = unpaid.length === 0 && waiting.length === 0;

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={c.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: c.text }]}>Settle up</Text>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        <FadeIn>
          <Text style={[styles.heroLabel, { color: c.textSecondary }]}>{trip.name}</Text>
          <Text style={[styles.heroTitle, { color: c.text }]}>
            {allClear ? 'All clear' : unpaid.length ? `${unpaid.length} left to pay` : 'Waiting to confirm'}
          </Text>
          <Text style={[styles.heroSub, { color: c.textSecondary }]}>
            {paid.length > 0
              ? `${paid.length} marked paid · WhatsApp settle`
              : 'Minimized transfers · WhatsApp settle'}
          </Text>
        </FadeIn>

        {allClear && transfers.length > 0 ? (
          <FadeIn delay={40}>
            <SoftCard tone="accent" style={{ marginBottom: space.xxl }}>
              <Text style={[styles.clearTitle, { color: darkMode ? c.accent : c.accentInk }]}>Settled ✓</Text>
              <Text style={[styles.clearBody, { color: darkMode ? c.text : c.accentInk }]}>
                Every transfer is marked paid. Nice work.
              </Text>
            </SoftCard>
          </FadeIn>
        ) : null}

        <Text style={[styles.section, { color: c.textSecondary }]}>Balances</Text>
        {balances.map((b, i) => (
          <MotiView
            key={b.memberId}
            transition={enter(i * 40)}
            from={{ opacity: 0, translateY: 8 }}
            animate={{ opacity: 1, translateY: 0 }}
          >
            <SoftCard style={styles.balanceRow}>
              <Text style={[styles.balName, { color: c.text }]}>{b.name}</Text>
              <Text
                style={[
                  styles.balNet,
                  { color: b.net >= 0 ? c.green : c.danger },
                ]}
              >
                {b.net >= 0 ? '+' : '−'}
                {formatMoney(Math.abs(b.net), trip.currency).replace(/^[^\d−-]+/, '')}
              </Text>
            </SoftCard>
          </MotiView>
        ))}

        <Text style={[styles.section, { color: c.textSecondary, marginTop: space.xxl }]}>
          Who pays whom
        </Text>
        {allClear ? (
          <View style={styles.settledBlock}>
            <SettledUp width={120} height={120} />
            <Text style={[styles.clearTitle, { color: c.text }]}>All Settled Up!</Text>
            <Text style={[styles.clearBody, { color: c.textSecondary }]}>
              Everyone is completely even in this group.
            </Text>
          </View>
        ) : (
          unpaid.map((t, i) => (
            <MotiView
              key={`u-${t.fromId}-${t.toId}-${i}`}
              from={{ opacity: 0, translateY: 8 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={enter(60 + i * 45)}
            >
              <SoftCard style={styles.transferCard}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.transferTitle, { color: c.text }]}>
                    {t.fromName} → {t.toName}
                  </Text>
                  <Text style={[styles.transferAmt, { color: c.text }]}>
                    {formatMoney(t.amount, trip.currency)}
                  </Text>
                  <Text style={[styles.transferMeta, { color: c.textSecondary }]}>
                    {settleHint(t.toPayMethod)}
                  </Text>
                </View>
                <View style={styles.actionsCol}>
                  <Pressable
                    style={[styles.notifyBtn, { backgroundColor: c.accent }]}
                    onPress={() => notifyOne(t)}
                  >
                    <Ionicons name="logo-whatsapp" size={18} color={c.accentInk} />
                    <Text style={[styles.notifyText, { color: c.accentInk }]}>Notify</Text>
                  </Pressable>
                  {settleAction(trip, t.fromId, t.toId) ? (
                    <Pressable
                      style={[styles.paidBtn, { backgroundColor: c.fill }]}
                      onPress={() => togglePaid(t)}
                    >
                      <Ionicons name="checkmark-circle-outline" size={16} color={c.text} />
                      <Text style={[styles.paidText, { color: c.text }]}>{paidLabel(t)}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </SoftCard>
            </MotiView>
          ))
        )}

        {waiting.length > 0 ? (
          <>
            <Text style={[styles.section, { color: c.textSecondary, marginTop: space.xxl }]}>
              Waiting for confirmation
            </Text>
            {waiting.map((t) => {
              const canConfirm = settleAction(trip, t.fromId, t.toId) === 'record';
              return (
                <SoftCard key={`w-${t.paidId}`} style={styles.transferCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.transferTitle, { color: c.text }]}>
                      {t.fromName} → {t.toName}
                    </Text>
                    <Text style={[styles.transferAmt, { color: c.text }]}>
                      {formatMoney(t.amount, trip.currency)}
                    </Text>
                    <Text style={[styles.transferMeta, { color: c.textSecondary }]}>
                      {canConfirm ? `${t.fromName} says this is paid. Did it arrive?` : `${t.toName} needs to confirm`}
                    </Text>
                  </View>
                  <View style={styles.actionsCol}>
                    {canConfirm ? (
                      <>
                        <Pressable
                          style={[styles.paidBtn, { backgroundColor: c.accent }]}
                          onPress={() => confirmTransfer(trip.id, t.paidId, true)}
                        >
                          <Text style={[styles.paidText, { color: c.accentInk }]}>Received</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.paidBtn, { backgroundColor: c.fill }]}
                          onPress={() => confirmTransfer(trip.id, t.paidId, false)}
                        >
                          <Text style={[styles.paidText, { color: c.text }]}>Not received</Text>
                        </Pressable>
                      </>
                    ) : t.fromId === trip.myMemberId ? (
                      <Pressable
                        style={[styles.paidBtn, { backgroundColor: c.fill }]}
                        onPress={() => unmarkTransferPaid(trip.id, t.paidId)}
                      >
                        <Text style={[styles.paidText, { color: c.text }]}>Cancel</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </SoftCard>
              );
            })}
          </>
        ) : null}

        {paid.length > 0 ? (
          <>
            <Text style={[styles.section, { color: c.textSecondary, marginTop: space.xxl }]}>
              Marked paid
            </Text>
            {paid.map((t, i) => (
              <MotiView
                key={`p-${t.fromId}-${t.toId}-${i}`}
                from={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={enter(40 + i * 30)}
              >
                <SoftCard style={[styles.transferCard, styles.paidCard]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.transferTitle, { color: c.text }]}>
                      {t.fromName} → {t.toName}
                    </Text>
                    <Text style={[styles.transferMeta, { color: c.textSecondary }]}>
                      {formatMoney(t.amount, trip.currency)} · done
                    </Text>
                  </View>
                  <Pressable onPress={() => togglePaid(t)} disabled={!mine(t)} hitSlop={8}>
                    <Ionicons name="checkmark-circle" size={28} color={c.green} />
                  </Pressable>
                </SoftCard>
              </MotiView>
            ))}
          </>
        ) : null}

      </ScrollView>

      {unpaid.length > 0 ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
          <PrimaryButton
            label="Send all on WhatsApp"
            variant="accent"
            onPress={notifyAll}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.xl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.sm,
    marginBottom: space.xl,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { ...type.headline },
  heroLabel: { ...type.footnote },
  heroTitle: { ...type.largeTitle, marginTop: 4 },
  heroSub: {
    ...type.caption1,
    marginTop: 6,
    marginBottom: space.xxl,
  },
  section: {
    ...type.footnote,
    fontSize: 12.5,
    fontWeight: '500',
    letterSpacing: 0.1,
    marginBottom: space.sm,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.sm,
  },
  balName: { ...type.subheadline },
  balNet: { ...type.headline },
  transferCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
  },
  paidCard: { opacity: 0.72 },
  transferTitle: { ...type.subheadline },
  transferAmt: { ...type.title3, marginTop: 2 },
  transferMeta: { ...type.caption1, marginTop: 2 },
  actionsCol: { gap: 8, alignItems: 'stretch' },
  notifyBtn: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
  },
  notifyText: { ...type.caption2, fontWeight: '700' },
  paidBtn: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  paidText: { ...type.caption2, fontWeight: '700' },
  settledBlock: {
    alignItems: 'center',
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    gap: space.xs,
  },
  clearTitle: { ...type.title3, marginTop: space.sm },
  clearBody: { ...type.footnote, marginTop: 4, opacity: 0.8 },
  footer: { paddingTop: space.md },
  missing: { ...type.title2 },
});
