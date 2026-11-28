import { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Alert,
  RefreshControl,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MotiView } from 'moti';
import { MemberAvatar } from '@/components/MemberAvatar';
import { GiantAmount } from '@/components/GiantAmount';
import { SoftCard } from '@/components/SoftCard';
import { FadeIn } from '@/components/FadeIn';
import { AddCrewSheet } from '@/components/AddCrewSheet';
import { AddExpenseSheet } from '@/components/AddExpenseSheet';
import { EditExpenseSheet } from '@/components/EditExpenseSheet';
import { ExpenseDetailSheet } from '@/components/ExpenseDetailSheet';
import { ShareGroupSheet } from '@/components/ShareGroupSheet';
import { PaymentConfirmationBanner } from '@/components/PaymentConfirmationBanner';
import { UnpaidNudgeBanner } from '@/components/UnpaidNudgeBanner';
import { ExpenseStatusBadge } from '@/components/ExpenseStatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { ExpenseFilters, ExpenseFilterState } from '@/components/ExpenseFilters';
import { SyncingBadge } from '@/components/SyncingBadge';
import {
  useTripStore,
  activeMembers,
  pendingConfirmationsFor,
  tripTotal,
  type ExpenseStatus,
  type Expense,
} from '@/store/trips';
import { useProStore } from '@/store/pro';
import { useSharePrefs } from '@/store/sharePrefs';
import { useRemindersStore, getOverdueExpenses } from '@/store/reminders';
import { useColors, useThemeStore } from '@/store/theme';
import { shareTripPdf } from '@/lib/report';
import { applySettlements, computeBalances, minimizeTransfers } from '@/lib/settle';
import { currencySymbol, formatMoney } from '@/lib/currency';
import {
  buildExpenseGroupMessage,
  buildTripSummaryMessage,
  buildPayLink,
  shareMessage,
  sendPaymentReminder,
} from '@/lib/settlePay';
import { remindUnpaid } from '@/lib/db/remote';
import { memberPayMethod } from '@/store/trips';
import { formatRelativeTime, getTimeGroup, getTimeGroupLabel } from '@/lib/time';
import { space, type } from '@/theme/tokens';
import { enter, spring } from '@/theme/motion';

type SpendFilter = 'all' | ExpenseStatus;

export default function TripScreen() {
  const { id, onboard, confirmPayment, memberId } = useLocalSearchParams<{
    id: string;
    onboard?: string;
    confirmPayment?: string;
    memberId?: string;
  }>();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const darkMode = useThemeStore((s) => s.darkMode);
  const trip = useTripStore((s) => s.trips.find((t) => t.id === id));
  const addMember = useTripStore((s) => s.addMember);
  const addExpense = useTripStore((s) => s.addExpense);
  const updateExpense = useTripStore((s) => s.updateExpense);
  const toggleExpenseSplit = useTripStore((s) => s.toggleExpenseSplit);
  const removeExpense = useTripStore((s) => s.removeExpense);
  const removeTrip = useTripStore((s) => s.removeTrip);
  const isPro = useProStore((s) => s.isPro);
  const isTripUnlocked = useProStore((s) => s.isTripUnlocked);
  const hasTripAccess = isPro || (trip?.id ? isTripUnlocked(trip.id) : false);
  const setSplitStatus = useTripStore((s) => s.setSplitStatus);
  
  // Live updates come from the app-wide realtime subscription (src/lib/session.ts);
  // pull once when the screen opens in case we were offline.
  useEffect(() => {
    if (id) useTripStore.getState().sync().catch(() => {});
  }, [id]);

  // what the lists show: shares already paid through Settle up count as paid
  const shownExpenses = useMemo(() => (trip ? applySettlements(trip) : []), [trip]);

  // people still in the group; memoised because the add sheet resets when this changes
  const current = useMemo(() => (trip ? activeMembers(trip) : []), [trip]);

  // Payments friends marked as done that I (the payer) need to confirm
  const pendingConfirmations = useMemo(() => pendingConfirmationsFor(trip), [trip]);
  const [hiddenConfirmations, setHiddenConfirmations] = useState<string[]>([]);

  const [crewOpen, setCrewOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [detailExpense, setDetailExpense] = useState<Expense | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [filter, setFilter] = useState<SpendFilter>('all');
  const [expenseFilters, setExpenseFilters] = useState<ExpenseFilterState>({
    searchQuery: '',
    filterByPerson: null,
    filterByStatus: 'all',
  });
  const [refreshing, setRefreshing] = useState(false);

  const paymentReminderHours = useRemindersStore((s) => s.paymentReminderHours);
  const paymentRemindersEnabled = useRemindersStore((s) => s.paymentRemindersEnabled);
  const dismissedExpenseNudgeIds = useRemindersStore((s) => s.dismissedExpenseNudgeIds);

  const overdueExpenses = useMemo(() => {
    if (!trip || !paymentRemindersEnabled) return [];
    return getOverdueExpenses(
      shownExpenses,
      paymentReminderHours,
      dismissedExpenseNudgeIds,
      trip.myMemberId,
    );
  }, [trip, shownExpenses, paymentReminderHours, paymentRemindersEnabled, dismissedExpenseNudgeIds]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await useTripStore.getState().sync().catch(() => {});
    setRefreshing(false);
  }, [id]);

  useEffect(() => {
    if (onboard === '1') {
      const t = setTimeout(() => setCrewOpen(true), 420);
      return () => clearTimeout(t);
    }
  }, [onboard]);

  // Handle payment confirmation deep link
  useEffect(() => {
    if (confirmPayment && memberId && trip) {
      const expense = shownExpenses.find((e) => e.id === confirmPayment);
      const member = trip.members.find((m) => m.id === memberId);
      const split = expense?.splits.find((s) => s.memberId === memberId);
      
      if (expense && member && split) {
        // Check if already marked as paid
        if (split.isPaid) {
          // Already paid, just show success
          Alert.alert(
            'Already confirmed',
            `Your payment of ${formatMoney(split.amount, trip.currency)} for "${expense.title}" is already marked as paid.`,
            [{ text: 'Got it' }],
          );
          return;
        }
        
        // Show payment confirmation dialog with better UX
        const t = setTimeout(() => {
          const payerName = trip.members.find((m) => m.id === expense.paidById)?.name || 'the payer';
          
          Alert.alert(
            'Confirm your payment',
            `Did you complete the ${formatMoney(split.amount, trip.currency)} payment to ${payerName} for "${expense.title}"?\n\n✓ Tap "Yes" if payment is done\n✗ Tap "Not yet" if still pending`,
            [
              {
                text: 'Not yet',
                style: 'cancel',
                onPress: () => {
                  // Don't mark - user can try again later
                  Alert.alert(
                    'No worries',
                    'Pay when ready, then return here to mark it.',
                    [{ text: 'OK' }],
                  );
                },
              },
              {
                text: 'Yes, I paid',
                onPress: () => {
                  // "I paid" → payer gets a notification to confirm
                  const payerOnApp = !!trip.members.find((m) => m.id === expense.paidById)?.userId;
                  setSplitStatus(trip.id, confirmPayment, memberId, payerOnApp ? 'marked' : 'paid');
                  
                  // Show success feedback with better copy
                  Alert.alert(
                    'Payment marked',
                    `${payerName} will be notified to confirm they received your payment. You'll be notified once confirmed.`,
                    [{ text: 'Perfect' }],
                  );
                },
              },
            ],
          );
        }, 500);
        return () => clearTimeout(t);
      }
    }
  }, [confirmPayment, memberId, trip?.id]); // Only depend on trip.id, not entire trip object

  const total = useMemo(() => (trip ? tripTotal(trip) : 0), [trip]);

  const balances = useMemo(
    () => {
      if (!trip) return [];
      try {
        return computeBalances(trip.members, trip.expenses, trip.paidTransfers);
      } catch (error) {
        console.error('Error computing balances:', error);
        return [];
      }
    },
    [trip?.members, trip?.expenses, trip?.paidTransfers],
  );

  const filteredExpenses = useMemo(() => {
    if (!trip) return [];
    
    try {
      let expenses = shownExpenses;
      
      // Apply search filter
      if (expenseFilters.searchQuery.trim()) {
        const query = expenseFilters.searchQuery.toLowerCase();
        expenses = expenses.filter((e) =>
          e.title.toLowerCase().includes(query) ||
          e.tag?.toLowerCase().includes(query)
        );
      }
      
      // Apply person filter (who paid)
      if (expenseFilters.filterByPerson) {
        expenses = expenses.filter((e) => e.paidById === expenseFilters.filterByPerson);
      }
      
      // Apply payment status filter
      if (expenseFilters.filterByStatus !== 'all') {
        expenses = expenses.filter((e) => {
          // Ensure splits exist (migration safety)
          if (!e.splits || e.splits.length === 0) {
            // Fallback to legacy status if splits don't exist
            const legacyStatus = e.status ?? 'pending';
            if (expenseFilters.filterByStatus === 'paid') return legacyStatus === 'settled';
            if (expenseFilters.filterByStatus === 'partial') return legacyStatus === 'received';
            if (expenseFilters.filterByStatus === 'unpaid') return legacyStatus === 'pending';
            return true;
          }
          
          const paidCount = e.splits.filter((s) => s.isPaid).length;
          const totalCount = e.splits.length;
          
          if (expenseFilters.filterByStatus === 'paid') {
            return paidCount === totalCount; // All paid
          } else if (expenseFilters.filterByStatus === 'partial') {
            return paidCount > 0 && paidCount < totalCount; // Partially paid
          } else if (expenseFilters.filterByStatus === 'unpaid') {
            return paidCount === 0; // None paid
          }
          return true;
        });
      }
      
      // Apply legacy filter for backward compatibility
      if (filter !== 'all') {
        expenses = expenses.filter((e) => {
          if (!e.splits || e.splits.length === 0) {
            return (e.status ?? 'pending') === filter;
          }
          
          const paidCount = e.splits.filter((s) => s.isPaid).length;
          const totalCount = e.splits.length;
          
          if (filter === 'settled') {
            return paidCount === totalCount;
          } else if (filter === 'received') {
            return paidCount > 0 && paidCount < totalCount;
          } else if (filter === 'pending') {
            return paidCount === 0 || paidCount < totalCount;
          }
          return true;
        });
      }
      
      return expenses;
    } catch (error) {
      console.error('Error filtering expenses:', error);
      return [];
    }
  }, [trip, shownExpenses, filter, expenseFilters]);

  // Group expenses by time period
  const groupedExpenses = useMemo(() => {
    const groups: Record<string, typeof filteredExpenses> = {
      today: [],
      yesterday: [],
      'this-week': [],
      earlier: [],
    };
    
    filteredExpenses.forEach((expense) => {
      const group = getTimeGroup(expense.createdAt);
      groups[group].push(expense);
    });
    
    // Return only non-empty groups in order
    return [
      { key: 'today' as const, expenses: groups.today },
      { key: 'yesterday' as const, expenses: groups.yesterday },
      { key: 'this-week' as const, expenses: groups['this-week'] },
      { key: 'earlier' as const, expenses: groups.earlier },
    ].filter((g) => g.expenses.length > 0);
  }, [filteredExpenses]); // Depend on expenses array

  if (!trip) {
    return (
      <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + space.xl }]}>
        <Text style={[styles.missing, { color: c.text }]}>Group not found</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={[styles.backLink, { color: c.textSecondary }]}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const exportReport = async () => {
    if (!hasTripAccess) {
      Alert.alert(
        'Unlock Trip Report',
        'PDF reports come with a Trip Pass or Fairpay Pro.',
        [
          { text: 'Not now', style: 'cancel' },
          {
            text: 'View Options',
            onPress: () =>
              router.push({
                pathname: '/pro',
                params: { tripId: trip.id },
              }),
          },
        ],
      );
      return;
    }
    try {
      await shareTripPdf(trip);
    } catch {
      Alert.alert('Couldn’t export', 'Try again in a moment.');
    }
  };

  const handleToggleSplit = (expenseId: string, memberId: string) => {
    const shown = shownExpenses.find((e) => e.id === expenseId)?.splits.find((s) => s.memberId === memberId);
    if (shown?.covered) {
      Alert.alert('Paid through Settle up', 'To change it, undo that payment on the Settle up screen.');
      return;
    }
    const expense = trip.expenses.find((e) => e.id === expenseId);
    const payer = trip.members.find((m) => m.id === expense?.paidById);
    const next = toggleExpenseSplit(trip.id, expenseId, memberId);
    if (next === 'marked') {
      Alert.alert('✓ Marked as paid', `${payer?.name || 'The payer'} will get a notification to confirm.`);
    } else if (next === null) {
      Alert.alert(
        'Only they can update this',
        `Only ${payer?.name || 'the payer'} or the person who owes can change this payment.`,
      );
    }
  };

  const handleConfirmPayment = (_id: string, expenseId: string, memberId: string) => {
    setSplitStatus(trip.id, expenseId, memberId, 'paid');
  };

  const handleRejectPayment = (_id: string, expenseId: string, memberId: string) => {
    const member = trip.members.find((m) => m.id === memberId);
    Alert.alert(
      'Not received?',
      `${member?.name || 'They'} will be told the payment hasn't arrived yet.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Not received',
          style: 'destructive',
          onPress: () => setSplitStatus(trip.id, expenseId, memberId, 'unpaid'),
        },
      ],
    );
  };

  const handleSendReminder = async (expenseId: string, memberId: string) => {
    const expense = trip.expenses.find((e) => e.id === expenseId);
    if (!expense) return;

    const member = trip.members.find((m) => m.id === memberId);
    const payer = trip.members.find((m) => m.id === expense.paidById);
    const split = expense.splits.find((s) => s.memberId === memberId);

    if (!member || !payer || !split) return;

    const sendWhatsApp = async () => {
      try {
        await sendPaymentReminder({
          member,
          payer,
          expense: { id: expense.id, title: expense.title, amount: expense.amount },
          splitAmount: split.amount,
          tripId: trip.id,
          tripName: trip.name,
          currency: expense.currency,
        });
      } catch {
        Alert.alert('Could not open WhatsApp', 'Try again.');
      }
    };

    Alert.alert(
      'Send reminder?',
      `${member.name} owes ${formatMoney(split.amount, expense.currency)} for ${expense.title}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        ...(member.userId
          ? [
              {
                text: 'App notification',
                onPress: async () => {
                  try {
                    const sent = await remindUnpaid(expense.id);
                    Alert.alert(
                      sent ? 'Reminder sent' : 'No reminder sent',
                      sent
                        ? 'Everyone who still owes on this got a notification.'
                        : 'A reminder went out in the last hour, or nobody owes anything on this.',
                    );
                  } catch {
                    Alert.alert('You are offline', 'Try again, or send it on WhatsApp.');
                  }
                },
              },
            ]
          : []),
        {
          text: 'WhatsApp',
          onPress: sendWhatsApp,
        },
      ],
    );
  };

  const confirmDeleteExpense = (expenseId: string, title: string) => {
    Alert.alert('Delete expense?', title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          removeExpense(trip.id, expenseId);
          setEditingExpense(null);
        },
      },
    ]);
  };

  const iAmOwner = trip.members.find((m) => m.id === trip.myMemberId)?.role === 'owner';

  const shareSummary = () => {
    const transfers = minimizeTransfers(balances).map((t) => ({ fromName: t.fromName, toName: t.toName, amount: t.amount }));
    const message = buildTripSummaryMessage({
      tripName: trip.name,
      total,
      currency: trip.currency,
      transfers,
      inviteCode: trip.inviteCode || undefined,
    });
    shareMessage(message).catch(() => {});
  };

  const finishTrip = () => {
    Alert.alert(
      'Finish this trip?',
      'Everyone in the group gets a notification with the final balances. You can reopen it any time.',
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Finish trip',
          onPress: () => {
            useTripStore.getState().setTripFinished(trip.id, true);
            Alert.alert('Trip finished', 'Share the final settle-up with the group chat?', [
              { text: 'Later', style: 'cancel' },
              { text: 'Share summary', onPress: shareSummary },
            ]);
          },
        },
      ],
    );
  };
  const confirmDeleteGroup = () => {
    const myNet = balances.find((b) => b.memberId === trip.myMemberId)?.net ?? 0;
    const someoneOwes = balances.some((b) => Math.abs(b.net) > 0.009);
    let warning = '';
    if (iAmOwner && someoneOwes) {
      warning = 'Some balances are not settled yet.\n\n';
    } else if (!iAmOwner && Math.abs(myNet) > 0.009) {
      const what = myNet < 0 ? 'You still owe' : 'You are still owed';
      warning = `${what} ${formatMoney(Math.abs(myNet), trip.currency)}. Settle up first if you can.\n\n`;
    }
    Alert.alert(
      iAmOwner ? 'Delete group?' : 'Leave group?',
      warning +
        (iAmOwner
          ? `Delete “${trip.name}” and all its expenses for everyone?`
          : `You will no longer see “${trip.name}”. Your expenses stay for the others.`),
      [
      { text: 'Cancel', style: 'cancel' },
      {
        text: iAmOwner ? 'Delete' : 'Leave',
        style: 'destructive',
        onPress: () => {
          removeTrip(trip.id);
          router.replace('/');
        },
      },
    ]);
  };

  /** After adding an expense: friends on the app get a push from the server;
   *  offer one WhatsApp message for the group chat (covers friends not on the app). */
  const afterExpenseAdded = (expense: Expense) => {
    const payer = trip.members.find((m) => m.id === expense.paidById);
    const debtors = expense.splits.filter((s) => s.memberId !== expense.paidById && s.amount > 0);
    const offApp = debtors.filter((s) => !trip.members.find((m) => m.id === s.memberId)?.userId);
    const onAppNames = debtors
      .map((s) => trip.members.find((m) => m.id === s.memberId))
      .filter((m) => m?.userId)
      .map((m) => m!.name);
    const payerMethod = payer ? memberPayMethod(payer) : undefined;
    const message = buildExpenseGroupMessage({
      payerName: payer?.name ?? 'Someone',
      title: expense.title,
      amount: expense.amount,
      currency: expense.currency,
      tripName: trip.name,
      shares: debtors.map((s) => ({
        name: trip.members.find((m) => m.id === s.memberId)?.name ?? 'Friend',
        amount: s.amount,
      })),
      payerMethod,
      payLinkFor: (amount) =>
        buildPayLink({ method: payerMethod, payeeName: payer?.name ?? '', amount, currency: expense.currency, note: expense.title }),
      inviteCode: offApp.length ? trip.inviteCode || undefined : undefined,
    });
    if (!debtors.length) return;
    const notified = onAppNames.length ? `${onAppNames.join(', ')} ${onAppNames.length === 1 ? 'gets' : 'get'} a notification now.` : '';
    const prefs = useSharePrefs.getState();
    if (offApp.length && prefs.mode === 'every' && useProStore.getState().canAutoShare()) {
      shareMessage(message).catch(() => {});
      return;
    }
    if (offApp.length && prefs.mode !== 'off') {
      const names = offApp.map((s) => trip.members.find((m) => m.id === s.memberId)?.name).join(', ');
      Alert.alert(
        'Expense added',
        `${notified}${notified ? '\n\n' : ''}${names} ${offApp.length === 1 ? "isn't" : "aren't"} on Fairpay yet — share the split with them?`,
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Share', onPress: () => shareMessage(message).catch(() => {}) },
        ],
      );
    }
  };

  const filters: { id: SpendFilter; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: 'all', label: 'All', icon: 'apps-outline' },
    { id: 'settled', label: 'Tick', icon: 'checkmark-circle' },
    { id: 'received', label: 'Received', icon: 'arrow-down-circle' },
    { id: 'pending', label: 'Pending', icon: 'time-outline' },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={c.accent}
            colors={[c.accent]}
          />
        }
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={24} color={c.text} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: c.text }]} numberOfLines={1}>
              {trip.name}
            </Text>
            <SyncingBadge />
          </View>
          <Pressable
            hitSlop={12}
            style={styles.iconBtn}
            onPress={() =>
              router.push({ pathname: '/people/[id]', params: { id: trip.id } })
            }
          >
            <Ionicons name="people-outline" size={22} color={c.text} />
          </Pressable>
        </View>

        <FadeIn>
          <View style={styles.hero}>
            <Text style={[styles.heroLabel, { color: c.textSecondary }]}>
              {trip.purpose ? `${trip.purpose} · ` : ''}Group total
            </Text>
            <GiantAmount amount={total} currency={trip.currency} accent />
            <View style={styles.metaRow}>
              <Pressable
                style={[styles.metaPill, { backgroundColor: c.accent }]}
                onPress={() =>
                  router.push({ pathname: '/people/[id]', params: { id: trip.id } })
                }
              >
                <Ionicons name="people" size={14} color={c.accentInk} />
                <Text style={[styles.metaText, { color: c.accentInk }]}>
                  {current.length} people
                </Text>
              </Pressable>
              <View style={[styles.metaPill, { backgroundColor: c.fill }]}>
                <Text style={[styles.metaMutedText, { color: c.text }]}>
                  {trip.expenses.length} expenses · {trip.currency ?? 'INR'}
                </Text>
              </View>
            </View>
          </View>
        </FadeIn>

        {/* Payment Confirmation Banners */}
        {pendingConfirmations.some((n) => !hiddenConfirmations.includes(n.id)) && (
          <View style={styles.notificationSection}>
            {pendingConfirmations
              .filter((n) => !hiddenConfirmations.includes(n.id))
              .map((notification) => (
              <PaymentConfirmationBanner
                key={notification.id}
                notification={notification}
                currency={notification.currency}
                onConfirm={() => handleConfirmPayment(notification.id, notification.expenseId, notification.memberId)}
                onDeny={() => handleRejectPayment(notification.id, notification.expenseId, notification.memberId)}
                onDismiss={() => setHiddenConfirmations((h) => [...h, notification.id])}
              />
            ))}
          </View>
        )}

        {/* Settle-up payments waiting for my confirmation */}
        {trip.paidTransfers
          .filter((p) => p.pending && p.toId === trip.myMemberId)
          .map((p) => (
            <Pressable key={p.id} onPress={() => router.push({ pathname: '/settle/[id]', params: { id: trip.id } })}>
              <SoftCard style={{ marginBottom: space.md }}>
                <Text style={{ ...type.headline, color: c.text }}>Payment to confirm</Text>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>
                  {trip.members.find((m) => m.id === p.fromId)?.name ?? 'Someone'} says they paid you{' '}
                  {formatMoney(p.amount, trip.currency)}. Tap to check.
                </Text>
              </SoftCard>
            </Pressable>
          ))}

        {/* Smart Unpaid Nudge Banners */}
        {overdueExpenses.length > 0 && (
          <View style={styles.notificationSection}>
            {overdueExpenses.map((overdueItem) => (
              <UnpaidNudgeBanner
                key={`nudge-${overdueItem.expense.id}`}
                overdueItem={overdueItem}
                members={trip.members}
                tripId={trip.id}
                tripName={trip.name}
                currency={trip.currency}
              />
            ))}
          </View>
        )}

        {trip.finishedAt ? (
          <SoftCard style={{ marginBottom: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Ionicons name="flag" size={20} color={c.text} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...type.headline, color: c.text }}>Trip finished</Text>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>Final balances are ready. Settle up with your friends.</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
              <Pressable style={[styles.tool, { backgroundColor: c.accent }]} onPress={shareSummary}>
                <Ionicons name="share-social-outline" size={18} color={c.accentInk} />
                <Text style={[styles.toolText, { color: c.accentInk }]}>Share summary</Text>
              </Pressable>
              {iAmOwner ? (
                <Pressable style={[styles.tool, { backgroundColor: c.fill }]} onPress={() => useTripStore.getState().setTripFinished(trip.id, false)}>
                  <Ionicons name="refresh-outline" size={18} color={c.text} />
                  <Text style={[styles.toolText, { color: c.text }]}>Reopen</Text>
                </Pressable>
              ) : null}
            </View>
          </SoftCard>
        ) : iAmOwner && trip.expenses.length > 0 ? (
          <Pressable onPress={finishTrip} style={[styles.tool, { backgroundColor: c.fill, marginBottom: space.md }]}>
            <Ionicons name="flag-outline" size={18} color={c.text} />
            <Text style={[styles.toolText, { color: c.text }]}>Finish trip</Text>
          </Pressable>
        ) : null}

        <View style={styles.toolRow}>
          <Pressable
            style={[styles.tool, { backgroundColor: c.accent }]}
            onPress={() => {
              if (current.length < 2) {
                Alert.alert('Need 2+ people', 'Invite or add someone before settling.', [
                  { text: 'Add people', onPress: () => setCrewOpen(true) },
                  { text: 'Invite', onPress: () => setShareOpen(true) },
                ]);
                return;
              }
              router.push({ pathname: '/settle/[id]', params: { id: trip.id } });
            }}
          >
            <Ionicons name="swap-horizontal" size={18} color={c.accentInk} />
            <Text style={[styles.toolText, { color: c.accentInk }]}>Settle</Text>
          </Pressable>
          <Pressable
            style={[styles.tool, { backgroundColor: c.fill }]}
            onPress={exportReport}
          >
            <Ionicons name="document-text-outline" size={18} color={c.text} />
            <Text style={[styles.toolText, { color: c.text }]}>PDF</Text>
          </Pressable>
          <Pressable
            style={[styles.tool, { backgroundColor: c.fill }]}
            onPress={() => setShareOpen(true)}
          >
            <Ionicons name="share-outline" size={18} color={c.text} />
            <Text style={[styles.toolText, { color: c.text }]}>Invite</Text>
          </Pressable>
        </View>

        <FadeIn delay={80}>
          <Text style={[styles.sectionTitle, { color: c.textSecondary }]}>People & balances</Text>
          {current.length < 2 ? (
            <Pressable onPress={() => setCrewOpen(true)}>
              <SoftCard tone={darkMode ? 'fill' : 'accent'} style={styles.ctaCard}>
                <Text style={[styles.ctaTitle, { color: darkMode ? c.text : c.accentInk }]}>
                  {current.length === 0 ? 'Add people' : 'Need one more'}
                </Text>
                <Text
                  style={[
                    styles.ctaBody,
                    { color: darkMode ? c.textSecondary : c.accentInk },
                  ]}
                >
                  Groups need 2+ people — add a name or tap Invite
                </Text>
              </SoftCard>
            </Pressable>
          ) : (
            <View style={styles.balanceList}>
              {balances.map((b, i) => (
                <MotiView
                  key={b.memberId}
                  from={{ opacity: 0, translateX: -10 }}
                  animate={{ opacity: 1, translateX: 0 }}
                  transition={enter(100 + i * 40)}
                >
                  <SoftCard style={styles.balanceRow}>
                    <View style={styles.balLeft}>
                      <MemberAvatar
                        name={b.name}
                        avatarUri={trip.members.find((m) => m.id === b.memberId)?.avatar}
                        size={36}
                      />
                      <Text style={[styles.balName, { color: c.text }]}>{b.name}</Text>
                    </View>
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
            </View>
          )}
        </FadeIn>

        <Text style={[styles.sectionTitle, { color: c.textSecondary, marginTop: space.xxl }]}>
          Spending
        </Text>

        {/* Search & Filter UI */}
        <View style={{ marginBottom: space.md }}>
          <ExpenseFilters
            members={trip.members}
            filters={expenseFilters}
            onFiltersChange={setExpenseFilters}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {filters.map((f) => {
            const on = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                style={[
                  styles.filterChip,
                  { backgroundColor: on ? c.accent : c.fill },
                ]}
              >
                <Ionicons name={f.icon} size={14} color={on ? c.accentInk : c.text} />
                <Text style={[styles.filterText, { color: on ? c.accentInk : c.text }]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filteredExpenses.length === 0 ? (
          <EmptyState
            type={
              trip.expenses.length === 0
                ? 'no-expenses'
                : (expenseFilters.searchQuery.trim() || 
                   expenseFilters.filterByPerson || 
                   expenseFilters.filterByStatus !== 'all')
                ? 'no-filtered-expenses'
                : filter !== 'all'
                ? 'no-filtered-expenses'
                : 'no-expenses'
            }
            onAction={() => {
              if (trip.expenses.length === 0) {
                // No expenses - open add expense sheet
                if (current.length < 2) {
                  Alert.alert(
                    'Need 2+ people',
                    'Add or invite at least one more person before logging a spend.',
                    [
                      { text: 'Add people', onPress: () => setCrewOpen(true) },
                      { text: 'Invite', onPress: () => setShareOpen(true) },
                    ],
                  );
                } else {
                  setExpenseOpen(true);
                }
              } else {
                // Has expenses but filters are hiding them - clear filters
                setExpenseFilters({
                  searchQuery: '',
                  filterByPerson: null,
                  filterByStatus: 'all',
                });
                setFilter('all');
              }
            }}
            actionLabel={trip.expenses.length === 0 ? 'Add First Expense' : 'Clear Filters'}
          />
        ) : (
          <View style={styles.list}>
            {groupedExpenses.map((group) => (
              <View key={group.key}>
                {/* Date Group Header */}
                <Text style={[styles.groupHeader, { color: c.textSecondary }]}>
                  {getTimeGroupLabel(group.key)}
                </Text>
                
                {group.expenses.map((e, i) => {
              const payer = trip.members.find((m) => m.id === e.paidById);
              
              // Safety check: ensure splits exist
              if (!e.splits || e.splits.length === 0) {
                // Show old-style card for legacy expenses
                return (
                  <MotiView
                    key={e.id}
                    from={{ opacity: 0, translateY: 10 }}
                    animate={{ opacity: 1, translateY: 0 }}
                    transition={enter(80 + i * 40)}
                  >
                    <Pressable
                      onPress={() => setEditingExpense(e)}
                      onLongPress={() => setEditingExpense(e)}
                      delayLongPress={450}
                    >
                      <SoftCard style={styles.expenseRow}>
                        <View style={styles.expLeft}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.expTitle, { color: c.text }]}>
                              {e.title} · (Old format)
                            </Text>
                            <Text style={[styles.expMeta, { color: c.textSecondary }]}>
                              {payer?.name ?? '—'} · {e.status ?? 'pending'}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.expRight}>
                          <Text style={[styles.expAmount, { color: c.text }]}>
                            {formatMoney(e.amount, e.currency)}
                          </Text>
                        </View>
                      </SoftCard>
                    </Pressable>
                  </MotiView>
                );
              }
              
              const paidCount = e.splits.filter((s) => s.isPaid).length;
              const totalCount = e.splits.length;
              
              // Get unpaid members for "Waiting for..." message
              const unpaidMembers = e.splits
                .filter((s) => !s.isPaid)
                .map((s) => trip.members.find((m) => m.id === s.memberId)?.name)
                .filter(Boolean);
              
              return (
                <MotiView
                  key={e.id}
                  from={{ opacity: 0, translateY: 10 }}
                  animate={{ opacity: 1, translateY: 0 }}
                  transition={enter(80 + i * 40)}
                >
                  <Pressable
                    onPress={() => setDetailExpense(e)}
                    onLongPress={() => setEditingExpense(e)}
                    delayLongPress={450}
                  >
                    <SoftCard style={styles.expenseRow}>
                      <View style={styles.expLeft}>
                        <View style={{ flex: 1 }}>
                          {/* Title row with status badge */}
                          <View style={styles.expTitleRow}>
                            <Text style={[styles.expTitle, { color: c.text, flex: 1 }]} numberOfLines={1}>
                              {e.title}
                              {e.tag ? ` · ${e.tag}` : ''}
                            </Text>
                            <ExpenseStatusBadge paidCount={paidCount} totalCount={totalCount} />
                          </View>
                          
                          {/* Meta row with payer - IMPROVED VISIBILITY */}
                          <View style={styles.expMetaRow}>
                            <Text style={[styles.expMeta, { color: c.text, fontWeight: '600', opacity: 0.7 }]}>
                              {payer?.name ?? '—'} paid
                            </Text>
                            {e.receiptUri && (
                              <>
                                <Text style={[styles.expMetaDot, { color: c.textTertiary }]}> · </Text>
                                <Ionicons name="image-outline" size={12} color={c.textSecondary} />
                              </>
                            )}
                          </View>
                          
                          {/* Waiting info row - SEPARATE FOR CLARITY */}
                          {unpaidMembers.length > 0 && unpaidMembers.length < totalCount && (
                            <View style={styles.expWaitingRow}>
                              <Ionicons name="time-outline" size={11} color={c.textSecondary} style={{ marginTop: 1 }} />
                              <Text style={[styles.expMetaWaiting, { color: c.textSecondary }]}>
                                Waiting for {unpaidMembers.slice(0, 2).join(', ')}
                                {unpaidMembers.length > 2 ? ` +${unpaidMembers.length - 2}` : ''}
                              </Text>
                            </View>
                          )}
                          
                          {/* Time row */}
                          <Text style={[styles.expTime, { color: c.textTertiary }]}>
                            {formatRelativeTime(e.createdAt)}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.expRight}>
                        <Text style={[styles.expAmount, { color: c.text, fontWeight: '700' }]}>
                          {formatMoney(e.amount, e.currency)}
                        </Text>
                      </View>
                    </SoftCard>
                  </Pressable>
                </MotiView>
              );
            })}
              </View>
            ))}
          </View>
        )}

        <Pressable onPress={confirmDeleteGroup} style={{ marginTop: space.xxl }}>
          <Text style={[styles.deleteGroup, { color: c.danger }]}>{iAmOwner ? 'Delete group' : 'Leave group'}</Text>
        </Pressable>
      </ScrollView>

      <MotiView
        from={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={spring(16, 180)}
        style={[styles.fabWrap, { bottom: insets.bottom + 24 }]}
      >
        <Pressable
          style={[styles.fab, { backgroundColor: c.accent }]}
          onPress={() => {
            if (current.length < 2) {
              Alert.alert(
                'Need 2+ people',
                'Add or invite at least one more person before logging a spend.',
                [
                  { text: 'Add people', onPress: () => setCrewOpen(true) },
                  { text: 'Invite', onPress: () => setShareOpen(true) },
                ],
              );
              return;
            }
            setExpenseOpen(true);
          }}
        >
          <Ionicons name="add" size={28} color={c.accentInk} />
        </Pressable>
      </MotiView>

      <AddCrewSheet
        visible={crewOpen}
        members={current}
        onClose={() => setCrewOpen(false)}
        onAdd={(name, upiId) => addMember(trip.id, name, upiId)}
        doneLabel="Done with crew"
        minMembers={2}
        onInvite={() => setShareOpen(true)}
      />

      <AddExpenseSheet
        visible={expenseOpen}
        members={current}
        currencySymbol={currencySymbol(trip.currency)}
        tripId={trip.id}
        tripName={trip.name}
        onClose={() => setExpenseOpen(false)}
        groupCurrency={trip.currency}
        defaultPayerId={trip.myMemberId}
        onAdd={(data) => {
          const created = addExpense(trip.id, data);
          if (created) setTimeout(() => afterExpenseAdded(created), 350);
        }}
      />

      <ShareGroupSheet
        visible={shareOpen}
        groupName={trip.name}
        inviteCode={trip.inviteCode}
        onClose={() => setShareOpen(false)}
      />
      
      <EditExpenseSheet
        visible={!!editingExpense}
        expense={editingExpense}
        members={trip.members}
        currencySymbol={currencySymbol(trip.currency)}
        onClose={() => setEditingExpense(null)}
        onUpdate={(expenseId, data) => {
          updateExpense(trip.id, expenseId, data);
          setEditingExpense(null);
        }}
        onDelete={(expenseId) => {
          confirmDeleteExpense(expenseId, editingExpense?.title || '');
        }}
      />

      <ExpenseDetailSheet
        visible={!!detailExpense}
        expense={shownExpenses.find((e) => e.id === detailExpense?.id) ?? null}
        members={trip.members}
        currencySymbol={currencySymbol(detailExpense?.currency ?? trip.currency)}
        currency={detailExpense?.currency ?? trip.currency}
        currentUserId={trip.myMemberId}
        onClose={() => setDetailExpense(null)}
        onTogglePaid={(memberId) => {
          if (detailExpense) {
            handleToggleSplit(detailExpense.id, memberId);
          }
        }}
        onSendReminder={(memberId) => {
          if (detailExpense) {
            handleSendReminder(detailExpense.id, memberId);
          }
        }}
        onEdit={() => {
          setEditingExpense(detailExpense);
          setDetailExpense(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: space.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.sm,
    marginBottom: space.xxl,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  headerTitle: {
    ...type.headline,
    textAlign: 'center',
  },
  hero: { marginBottom: space.lg },
  heroLabel: {
    ...type.footnote,
    marginBottom: space.xs,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.md,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 100,
  },
  metaText: {
    ...type.caption1,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  metaMutedText: {
    ...type.caption1,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  notificationSection: {
    marginTop: space.md,
    marginBottom: space.md,
  },
  toolRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.xl,
  },
  tool: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
  },
  toolText: {
    ...type.footnote,
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  sectionTitle: {
    ...type.footnote,
    fontSize: 12.5,
    fontWeight: '500',
    letterSpacing: 0.1,
    marginBottom: space.sm,
  },
  filterRow: { gap: space.sm, paddingBottom: space.md },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 100,
  },
  filterText: { ...type.footnote, fontSize: 12.5, fontWeight: '500', letterSpacing: -0.1 },
  ctaCard: { marginBottom: space.sm },
  ctaTitle: { ...type.title3 },
  ctaBody: {
    ...type.footnote,
    marginTop: 4,
    opacity: 0.75,
  },
  balanceList: { gap: space.sm },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.sm,
  },
  balLeft: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  balAvatar: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balAvatarText: { ...type.subheadline, fontWeight: '500' },
  balName: { ...type.subheadline, fontWeight: '500' },
  balNet: { ...type.headline, fontWeight: '600' },
  empty: {
    alignItems: 'center',
    paddingVertical: space.xxxl,
  },
  emptyTitle: { ...type.subheadline, textAlign: 'center', marginTop: space.sm, fontWeight: '500' },
  emptyBody: {
    ...type.caption1,
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '300',
  },
  list: { gap: space.sm },
  groupHeader: {
    ...type.footnote,
    fontSize: 11.5,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: space.lg,
    marginBottom: space.sm,
    paddingLeft: 2,
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: space.sm,
    gap: space.md,
  },
  expLeft: {
    flex: 1,
    minWidth: 0, // Allow text to truncate
  },
  expRight: {
    alignItems: 'flex-end',
  },
  expTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginBottom: 4,
  },
  expTitle: {
    ...type.subheadline,
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  expMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  expMeta: {
    ...type.caption1,
    fontSize: 13,
  },
  expMetaDot: {
    ...type.caption1,
  },
  expWaitingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  expMetaWaiting: {
    ...type.caption2,
    fontSize: 12,
    fontStyle: 'italic',
  },
  expTime: {
    ...type.caption2,
    fontSize: 11,
    marginTop: 2,
  },
  expAmount: {
    ...type.headline,
    fontSize: 18,
  },
  fabWrap: { position: 'absolute', right: space.xl },
  fab: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missing: { ...type.title2 },
  backLink: {
    ...type.body,
    marginTop: space.md,
  },
  deleteGroup: {
    ...type.footnote,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: space.lg,
  },
});
