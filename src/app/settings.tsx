import { View, Text, StyleSheet, ScrollView, Pressable, Switch, Alert } from 'react-native';
// Pressable for routes + reminder hour
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SoftCard } from '@/components/SoftCard';
import { FadeIn } from '@/components/FadeIn';
import { useProStore } from '@/store/pro';
import { CHANNEL_LABEL, MODE_LABEL, useSharePrefs, type ShareChannel } from '@/store/sharePrefs';
import { useAuthStore } from '@/store/auth';
import { useColors, useThemeStore } from '@/store/theme';
import { reminderLabel, useRemindersStore, paymentReminderLabel } from '@/store/reminders';
import { space } from '@/theme/tokens';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const isPro = useProStore((s) => s.isPro);
  const { isLoggedIn, name, user, logout, deleteAccount } = useAuthStore();
  const darkMode = useThemeStore((s) => s.darkMode);
  const toggleDarkMode = useThemeStore((s) => s.toggleDarkMode);
  const remindersOn = useRemindersStore((s) => s.enabled);
  const setRemindersOn = useRemindersStore((s) => s.setEnabled);
  const reminderHour = useRemindersStore((s) => s.hour);
  const setReminderHour = useRemindersStore((s) => s.setHour);
  
  // Payment reminder settings
  const paymentRemindersOn = useRemindersStore((s) => s.paymentRemindersEnabled);
  const setPaymentRemindersOn = useRemindersStore((s) => s.setPaymentRemindersEnabled);
  const paymentReminderHours = useRemindersStore((s) => s.paymentReminderHours);
  const setPaymentReminderHours = useRemindersStore((s) => s.setPaymentReminderHours);

  const shareChannel = useSharePrefs((s) => s.channel);
  const shareMode = useSharePrefs((s) => s.mode);
  const setShareChannel = useSharePrefs((s) => s.setChannel);
  const setShareMode = useSharePrefs((s) => s.setMode);
  const pickChannel = () =>
    Alert.alert('Share expenses via', 'Pick where Fairpay opens your message.', [
      ...(Object.keys(CHANNEL_LABEL) as ShareChannel[]).map((k) => ({ text: CHANNEL_LABEL[k], onPress: () => setShareChannel(k) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  const pickMode = () =>
    Alert.alert('After you add an expense', 'For friends who are not on Fairpay yet.', [
      { text: MODE_LABEL.ask, onPress: () => setShareMode('ask') },
      {
        text: MODE_LABEL.every + (useProStore.getState().canAutoShare() ? '' : ' (Pro)'),
        onPress: () => (useProStore.getState().canAutoShare() ? setShareMode('every') : router.push('/pro')),
      },
      { text: MODE_LABEL.off, onPress: () => setShareMode('off') },
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <ScreenHeader title="Settings" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxxl }}
        showsVerticalScrollIndicator={false}
      >
        <FadeIn>
          <SoftCard tone={darkMode ? 'fill' : 'accent'} style={styles.banner}>
            <Text style={[styles.bannerEyebrow, { color: darkMode ? c.accent : c.accentInk }]}>
              ACCOUNT
            </Text>
            <Text style={[styles.bannerTitle, { color: darkMode ? c.text : c.accentInk }]}>
              {isLoggedIn ? name || 'Your account' : name ? `${name} · guest` : 'Guest account'}
            </Text>
            <Text
              style={[
                styles.bannerBody,
                { color: darkMode ? c.textSecondary : c.accentInk },
              ]}
            >
              {isLoggedIn
                ? `Signed in${user?.email ? ` as ${user.email}` : ''} · synced across devices.`
                : 'Your groups are synced. Save your account with email so you never lose them if you change phones.'}
            </Text>
            <View style={styles.authRow}>
              {isLoggedIn ? (
                <Pressable
                  style={[
                    styles.authBtn,
                    { backgroundColor: darkMode ? c.accent : c.accentInk },
                  ]}
                  onPress={async () => {
                    Alert.alert(
                      'Log Out',
                      'Are you sure you want to log out?',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Log Out',
                          style: 'destructive',
                          onPress: async () => {
                            await logout();
                            router.replace('/');
                          },
                        },
                      ]
                    );
                  }}
                >
                  <Text
                    style={[
                      styles.authBtnText,
                      { color: darkMode ? c.accentInk : c.accent },
                    ]}
                  >
                    Log out
                  </Text>
                </Pressable>
              ) : (
                <>
                  <Pressable
                    style={[
                      styles.authBtn,
                      { backgroundColor: darkMode ? c.accent : c.accentInk },
                    ]}
                    onPress={() => router.push('/login')}
                  >
                    <Text
                      style={[
                        styles.authBtnText,
                        { color: darkMode ? c.accentInk : c.accent },
                      ]}
                    >
                      Log in
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.authBtn,
                      {
                        backgroundColor: darkMode ? '#F5F5F7' : '#FFFFFF',
                        borderWidth: darkMode ? 0 : 1,
                        borderColor: 'rgba(0,0,0,0.08)',
                      },
                    ]}
                    onPress={() => router.push('/signup')}
                  >
                    <Text style={[styles.authBtnText, { color: "#0A0A0A" }]}>Save account</Text>
                  </Pressable>
                </>
              )}
            </View>
          </SoftCard>
        </FadeIn>

        <SoftCard style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
            <Ionicons name="moon-outline" size={18} color={c.accentInk} />
          </View>
          <Text style={[styles.label, { color: c.text }]}>Dark mode</Text>
          <Switch
            value={darkMode}
            onValueChange={toggleDarkMode}
            trackColor={{ false: c.fillSecondary, true: c.accent }}
            thumbColor={c.white}
          />
        </SoftCard>

        <Pressable onPress={pickChannel}>
          <SoftCard style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
              <Ionicons name="share-social-outline" size={18} color={c.accentInk} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: c.text, flex: 0 }]}>Share expenses via</Text>
              <Text style={[styles.value, { color: c.textSecondary }]}>{CHANNEL_LABEL[shareChannel]}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.textTertiary} />
          </SoftCard>
        </Pressable>

        <Pressable onPress={pickMode}>
          <SoftCard style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
              <Ionicons name="flash-outline" size={18} color={c.accentInk} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: c.text, flex: 0 }]}>After adding an expense</Text>
              <Text style={[styles.value, { color: c.textSecondary }]}>{MODE_LABEL[shareMode]}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.textTertiary} />
          </SoftCard>
        </Pressable>

        <SoftCard style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
            <Ionicons name="notifications-outline" size={18} color={c.accentInk} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: c.text, flex: 0 }]}>Settle reminders</Text>
            <Text style={[styles.value, { color: c.textSecondary }]}>
              Daily · {reminderLabel(reminderHour)}
            </Text>
          </View>
          <Switch
            value={remindersOn}
            onValueChange={setRemindersOn}
            trackColor={{ false: c.fillSecondary, true: c.accent }}
            thumbColor={c.white}
          />
        </SoftCard>

        {remindersOn ? (
          <SoftCard style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
              <Ionicons name="time-outline" size={18} color={c.accentInk} />
            </View>
            <Text style={[styles.label, { color: c.text }]}>Reminder hour</Text>
            <Pressable
              onPress={() => setReminderHour((reminderHour + 1) % 24)}
              style={[styles.hourChip, { backgroundColor: c.fillSecondary }]}
            >
              <Text style={{ color: c.text, fontWeight: '700' }}>
                {reminderLabel(reminderHour)}
              </Text>
            </Pressable>
          </SoftCard>
        ) : null}

        {/* Payment Reminders Section */}
        <Text style={[styles.sectionTitle, { color: c.textSecondary, marginTop: space.xl, marginBottom: space.sm }]}>
          Payment reminders
        </Text>

        <SoftCard style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
            <Ionicons name="cash-outline" size={18} color={c.accentInk} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: c.text, flex: 0 }]}>Auto-remind unpaid</Text>
            <Text style={[styles.value, { color: c.textSecondary }]}>
              {paymentRemindersOn ? paymentReminderLabel(paymentReminderHours) : 'Disabled'}
            </Text>
          </View>
          <Switch
            value={paymentRemindersOn}
            onValueChange={setPaymentRemindersOn}
            trackColor={{ false: c.fillSecondary, true: c.accent }}
            thumbColor={c.white}
          />
        </SoftCard>

        {paymentRemindersOn ? (
          <SoftCard style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
              <Ionicons name="timer-outline" size={18} color={c.accentInk} />
            </View>
            <Text style={[styles.label, { color: c.text }]}>Remind after</Text>
            <Pressable
              onPress={() => {
                // Cycle through presets: 6h → 12h → 24h → 48h → 72h
                const options = [6, 12, 24, 48, 72];
                const currentIndex = options.indexOf(paymentReminderHours);
                const nextIndex = (currentIndex + 1) % options.length;
                setPaymentReminderHours(options[nextIndex]);
              }}
              style={[styles.hourChip, { backgroundColor: c.fillSecondary }]}
            >
              <Text style={{ color: c.text, fontWeight: '700' }}>
                {paymentReminderLabel(paymentReminderHours)}
              </Text>
            </Pressable>
          </SoftCard>
        ) : null}

        <Text style={[styles.sectionTitle, { color: c.textSecondary, marginTop: space.xl, marginBottom: space.sm }]}>
          General
        </Text>

        {(
          [
            { icon: 'person-outline' as const, label: 'Profile', route: '/profile' },
            { icon: 'diamond-outline' as const, label: 'Fairpay Pro', value: isPro ? 'Active' : 'Upgrade', route: '/pro' },
            { icon: 'link-outline' as const, label: 'Join a group', route: '/join' },
            { icon: 'play-circle-outline' as const, label: 'Welcome tutorial', route: '/onboarding' },
            { icon: 'time-outline' as const, label: 'History', route: '/history' },
            { icon: 'help-circle-outline' as const, label: 'Help & FAQ', route: '/faq' },
            { icon: 'document-text-outline' as const, label: 'Privacy Policy', route: '/privacy' },
            { icon: 'information-circle-outline' as const, label: 'About Fairpay', route: '/about' },
          ] as const
        ).map((r) => (
          <Pressable
            key={r.label}
            onPress={() => {
              if ('route' in r && r.route) {
                router.push(r.route as any);
              }
            }}
          >
            <SoftCard style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: c.accent }]}>
                <Ionicons name={r.icon} size={18} color={c.accentInk} />
              </View>
              <Text style={[styles.label, { color: c.text }]}>{r.label}</Text>
              <View style={styles.trailing}>
                {'value' in r && r.value ? (
                  <Text style={[styles.value, { color: c.textSecondary }]}>{r.value}</Text>
                ) : null}
                <Ionicons name="chevron-forward" size={16} color={c.textTertiary} />
              </View>
            </SoftCard>
          </Pressable>
        ))}

        <Text style={[styles.sectionTitle, { color: c.danger, marginTop: space.xl, marginBottom: space.sm }]}>
          Account Actions
        </Text>

        <Pressable
          onPress={() => {
            Alert.alert(
              'Delete Account & Data?',
              'This permanently deletes your account, profile and payment details. Expenses you shared stay visible to your friends under your name so their balances still add up. This cannot be undone.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete Forever',
                  style: 'destructive',
                  onPress: async () => {
                    const ok = await deleteAccount();
                    if (!ok) {
                      Alert.alert('Could not delete', 'Check your internet connection and try again.');
                      return;
                    }
                    Alert.alert('Account deleted', 'Your account and personal data have been removed.');
                    router.replace('/');
                  },
                },
              ]
            );
          }}
        >
          <SoftCard style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: darkMode ? 'rgba(255, 69, 58, 0.15)' : '#FEE2E2' }]}>
              <Ionicons name="trash-outline" size={18} color={c.danger} />
            </View>
            <Text style={[styles.label, { color: c.danger }]}>Delete Account</Text>
            <View style={styles.trailing}>
              <Ionicons name="chevron-forward" size={16} color={c.textTertiary} />
            </View>
          </SoftCard>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.xl },
  banner: { marginBottom: space.xl },
  bannerEyebrow: { fontSize: 11, fontWeight: '500', letterSpacing: 0.5 },
  bannerTitle: { fontSize: 20, fontWeight: '300', letterSpacing: -0.3, marginTop: 6 },
  bannerBody: { fontSize: 13, fontWeight: '300', lineHeight: 18, marginTop: 4, opacity: 0.85 },
  authRow: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  authBtn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  authBtnGhost: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  authBtnText: { fontSize: 14, fontWeight: '500', letterSpacing: -0.1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 15, fontWeight: '400', letterSpacing: -0.1, flex: 1 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  value: { fontSize: 12.5, fontWeight: '400' },
  hourChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '500',
    letterSpacing: 0.5,
    marginLeft: 4,
  },
});
