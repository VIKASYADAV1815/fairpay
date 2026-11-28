import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/store/theme';
import { SoftCard } from '@/components/SoftCard';
import { GroupsArt, ReceiptArt } from '@/assets/illustrations';
import { space, type } from '@/theme/tokens';
import { useAuthStore } from '@/store/auth';
import { formatMoney } from '@/lib/currency';
import { FadeIn } from '@/components/FadeIn';

type EmptyStateType = 
  | 'no-expenses'
  | 'no-groups'
  | 'no-members'
  | 'no-filtered-expenses'
  | 'no-history';

type Props = {
  type: EmptyStateType;
  onAction?: () => void;
  actionLabel?: string;
};

export function EmptyState({ type, onAction, actionLabel }: Props) {
  const c = useColors();
  const currency = useAuthStore((st) => st.preferredCurrency);
  const m = (n: number) => formatMoney(n, currency);

  const config = {
    'no-expenses': {
      icon: 'receipt-outline' as const,
      title: 'No expenses yet',
      subtitle: 'Log your first shared expense to start tracking',
      examples: [
        { icon: 'restaurant-outline', title: 'Pizza dinner', amount: m(800), people: '4 friends' },
        { icon: 'car-outline', title: 'Uber ride', amount: m(350), people: '3 people' },
        { icon: 'bed-outline', title: 'Hotel stay', amount: m(4500), people: '2 people' },
      ],
      action: actionLabel || 'Add First Expense',
    },
    'no-groups': {
      icon: 'people-outline' as const,
      title: 'No groups yet',
      subtitle: 'Create a group to track shared expenses with friends',
      examples: [
        { icon: 'airplane-outline', title: 'Weekend Trip', amount: m(12000), people: '5 friends' },
        { icon: 'home-outline', title: 'Flatmates', amount: `${m(8000)}/mo`, people: '3 people' },
        { icon: 'gift-outline', title: 'Party Fund', amount: m(3500), people: '8 people' },
      ],
      action: actionLabel || 'Create First Group',
    },
    'no-members': {
      icon: 'person-add-outline' as const,
      title: 'Add people to split',
      subtitle: 'You need at least 2 people to split expenses',
      examples: [
        { icon: 'person-add-outline', title: 'Add from contacts', amount: '', people: '' },
        { icon: 'share-outline', title: 'Share invite link', amount: '', people: '' },
        { icon: 'qr-code-outline', title: 'Generate QR code', amount: '', people: '' },
      ],
      action: actionLabel || 'Add People',
    },
    'no-filtered-expenses': {
      icon: 'search-outline' as const,
      title: 'No expenses match',
      subtitle: 'Try adjusting your filters or search term',
      examples: [],
      action: actionLabel || 'Clear Filters',
    },
    'no-history': {
      icon: 'time-outline' as const,
      title: 'No payment history',
      subtitle: 'Your settled and paid expenses will appear here',
      examples: [],
      action: actionLabel || 'Go to Groups',
    },
  };

  const { icon, title, subtitle, examples, action } = config[type];

  return (
    <View style={styles.container}>
      {/* Custom 3D Illustration or Icon */}
      {type === 'no-groups' ? (
        <View style={styles.illustrationWrap}>
          <GroupsArt width={132} height={132} />
        </View>
      ) : type === 'no-expenses' ? (
        <View style={styles.illustrationWrap}>
          <ReceiptArt width={132} height={132} />
        </View>
      ) : (
        <View style={[styles.iconCircle, { backgroundColor: c.fill }]}>
          <Ionicons name={icon} size={36} color={c.textSecondary} />
        </View>
      )}

      {/* Title & Subtitle */}
      <FadeIn delay={120}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
      </FadeIn>
      <Text style={[styles.subtitle, { color: c.textSecondary }]}>{subtitle}</Text>

      {/* Example Cards */}
      {examples.length > 0 && (
        <View style={styles.examples}>
          <Text style={[styles.exampleCaption, { color: c.textTertiary }]}>EXAMPLES</Text>
          {examples.map((example, index) => (
            <SoftCard key={index} style={styles.exampleCard}>
              <View style={styles.exampleLeft}>
                <View style={[styles.exampleIconWrap, { backgroundColor: c.fillSecondary }]}>
                  <Ionicons name={example.icon as any} size={18} color={c.textSecondary} />
                </View>
                <View style={styles.exampleText}>
                  <Text style={[styles.exampleTitle, { color: c.textTertiary }]}>
                    {example.title}
                  </Text>
                  {example.people && (
                    <Text style={[styles.exampleMeta, { color: c.textTertiary }]}>
                      {example.people}
                    </Text>
                  )}
                </View>
              </View>
              {example.amount && (
                <Text style={[styles.exampleAmount, { color: c.textTertiary }]}>
                  {example.amount}
                </Text>
              )}
            </SoftCard>
          ))}
        </View>
      )}

      {/* Action Button */}
      {onAction && (
        <Pressable
          onPress={onAction}
          style={[styles.actionBtn, { backgroundColor: c.accent }]}
        >
          <Text style={[styles.actionText, { color: c.accentInk }]}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: space.xxxl,
    paddingHorizontal: space.xl,
  },
  illustrationWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.lg,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.lg,
  },
  title: {
    ...type.title3,
    textAlign: 'center',
    marginBottom: space.xs,
  },
  subtitle: {
    ...type.footnote,
    textAlign: 'center',
    marginBottom: space.xl,
    maxWidth: 280,
  },
  examples: {
    width: '100%',
    gap: space.sm,
    marginBottom: space.xl,
  },
  exampleCaption: {
    ...type.caption1,
    letterSpacing: 1,
    textAlign: 'center',
    marginBottom: 2,
  },
  exampleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    opacity: 0.6,
  },
  exampleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    flex: 1,
  },
  exampleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exampleText: {
    flex: 1,
  },
  exampleTitle: {
    ...type.subheadline,
  },
  exampleMeta: {
    ...type.caption1,
    marginTop: 2,
  },
  exampleAmount: {
    ...type.headline,
  },
  actionBtn: {
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderRadius: 12,
    minWidth: 200,
    alignItems: 'center',
  },
  actionText: {
    ...type.subheadline,
    fontWeight: '700',
  },
});
