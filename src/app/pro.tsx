import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SoftCard } from '@/components/SoftCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FadeIn } from '@/components/FadeIn';
import { useColors } from '@/store/theme';
import { space, type } from '@/theme/tokens';

const FREE_NOW = [
  { icon: 'people-outline', text: 'Unlimited groups, people and expenses' },
  { icon: 'notifications-outline', text: 'Instant notifications when friends add or pay' },
  { icon: 'globe-outline', text: '40+ currencies with live exchange rates' },
  { icon: 'logo-whatsapp', text: 'One-tap WhatsApp settle with pay links' },
  { icon: 'document-text-outline', text: 'PDF trip reports' },
] as const;

/** Early access: everything is free while Fairpay grows. */
export default function ProScreen() {
  const insets = useSafeAreaInsets();
  const c = useColors();
  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color={c.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}>
        <FadeIn>
          <Text style={[styles.kicker, { color: c.textSecondary }]}>Early access</Text>
          <Text style={[styles.title, { color: c.text }]}>Everything is free 💚</Text>
          <Text style={[styles.body, { color: c.textSecondary }]}>
            Fairpay is new. While we grow, every feature is unlocked for you and your friends — no
            trial, no card.
          </Text>
        </FadeIn>
        <SoftCard style={{ marginTop: space.xxl }}>
          {FREE_NOW.map((f) => (
            <View key={f.text} style={styles.row}>
              <Ionicons name={f.icon} size={20} color={c.text} />
              <Text style={[styles.rowText, { color: c.text }]}>{f.text}</Text>
            </View>
          ))}
        </SoftCard>
        <Text style={[styles.note, { color: c.textTertiary }]}>
          Fairpay never holds your money — payments go straight from friend to friend.
        </Text>
        <PrimaryButton label="Got it" variant="accent" onPress={() => router.back()} />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  rowText: { ...type.body, flex: 1 },
  note: { ...type.caption1, textAlign: 'center', marginVertical: space.xl },
});
