import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/store/theme';
import { space } from '@/theme/tokens';

export default function PrivacyScreen() {
  const insets = useSafeAreaInsets();
  const c = useColors();

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: insets.top + space.md }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={c.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: c.text }]}>Privacy Policy</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + space.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.badge, { backgroundColor: '#0A0A0A' }]}>
          <Text style={[styles.badgeText, { color: c.accent }]}>Last updated: November 2026</Text>
        </View>

        <Text style={[styles.title, { color: c.text }]}>Your data stays yours.</Text>
        <Text style={[styles.lead, { color: c.textSecondary }]}>
          Fairpay is designed with privacy-first principles. We never sell your personal information, run tracking ads, or access your bank accounts.
        </Text>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>1. Information We Collect</Text>
          <Text style={[styles.sectionBody, { color: c.textSecondary }]}>
            • <Text style={{ color: c.text, fontWeight: '500' }}>Account Info:</Text> When you sign in via email or phone, we store your contact identifier to authenticate you and sync your groups across devices.{'\n'}
            • <Text style={{ color: c.text, fontWeight: '500' }}>Payment Handles:</Text> We store your public payment handle (such as your UPI ID or PayPal username) solely so your group members can initiate 1-tap peer payments.{'\n'}
            • <Text style={{ color: c.text, fontWeight: '500' }}>Group & Expense Data:</Text> Group titles, amounts, and expense names to calculate balances and simplified settlements.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>2. We Never Access Banking Credentials</Text>
          <Text style={[styles.sectionBody, { color: c.textSecondary }]}>
            Fairpay is <Text style={{ color: c.text, fontWeight: '500' }}>NOT a banking institution</Text> and does not process money directly. All settlements open your native banking apps (Google Pay, PhonePe, Paytm, or PayPal) via official deep links. We never see, ask for, or store your UPI PIN, banking passwords, or card numbers.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>3. Offline-First Design</Text>
          <Text style={[styles.sectionBody, { color: c.textSecondary }]}>
            Fairpay keeps a copy of your groups on your phone so it works offline, and syncs when you are back online. A guest account is created automatically so your groups are never lost.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>4. Cloud Sync & Collaboration</Text>
          <Text style={[styles.sectionBody, { color: c.textSecondary }]}>
            Groups and expenses are stored on our Supabase backend so every member sees the same balances. Only members of a group (people who joined with its invite link or code) can view or add expenses. If you allow notifications, we store a push token to alert you about new expenses and payment updates. Receipt scan is optional: the photo is sent to an AI service only to read amounts and is not kept.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>5. Data Deletion</Text>
          <Text style={[styles.sectionBody, { color: c.textSecondary }]}>
            You can delete your account in Settings at any time. Your profile and payment handles are erased; expenses you shared with others stay in their groups under a neutral name so their balances remain correct.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>6. Contact Us</Text>
          <Text style={[styles.sectionBody, { color: c.textSecondary }]}>
            If you have questions about our privacy practices, contact us at <Text style={{ color: c.accent, fontWeight: '500' }}>privacy@fairpay.local</Text>.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150,150,150,0.2)',
  },
  backButton: { padding: 4 },
  headerTitle: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  content: { padding: space.xl },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: space.md,
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  title: {
    fontSize: 27,
    fontWeight: '300',
    letterSpacing: -0.6,
    marginBottom: space.sm,
  },
  lead: {
    fontSize: 13.5,
    fontWeight: '300',
    lineHeight: 20,
    letterSpacing: -0.1,
    marginBottom: space.xl,
  },
  section: { marginBottom: space.xl },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  sectionBody: {
    fontSize: 13.5,
    fontWeight: '300',
    lineHeight: 21,
    letterSpacing: -0.1,
  },
});
