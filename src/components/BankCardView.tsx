import React, { useState } from 'react';
import { formatMoney } from '@/lib/currency';
import { useAuthStore } from '@/store/auth';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import Svg, { Rect, Path, Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { openWhatsAppWithMessage } from '@/lib/settlePay';
import { radius, space } from '@/theme/tokens';

export type BankCardProps = {
  accountName: string;
  accountNumber?: string;
  ifscOrRouting?: string;
  bankName?: string;
  note?: string;
  tripName?: string;
  amountOwed?: number;
  currency?: string;
  onEdit?: () => void;
};

/**
 * EMV Chip Graphic (SVG)
 */
function EmvChip() {
  return (
    <Svg width="36" height="28" viewBox="0 0 36 28" fill="none">
      <Rect width="36" height="28" rx="4" fill="#D4AF37" />
      <Rect x="1" y="1" width="34" height="26" rx="3" stroke="#B8860B" strokeWidth="1" fill="#E6C65A" />
      <Path d="M0 9H12M0 19H12M24 9H36M24 19H36M12 0V28M24 0V28" stroke="#996515" strokeWidth="0.8" />
      <Circle cx="18" cy="14" r="4.5" fill="#D4AF37" stroke="#996515" strokeWidth="0.8" />
    </Svg>
  );
}

/**
 * Contactless NFC wave icon
 */
function ContactlessWave() {
  return (
    <Svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.8">
      <Path d="M8.5 16.5C9.5 15.5 10 14 10 12.5C10 11 9.5 9.5 8.5 8.5" strokeLinecap="round" />
      <Path d="M12 19C13.8 17.2 14.5 14.8 14.5 12.5C14.5 10.2 13.8 7.8 12 6" strokeLinecap="round" />
      <Path d="M15.5 21.5C18.1 19 19 15.8 19 12.5C19 9.2 18.1 6 15.5 3.5" strokeLinecap="round" />
    </Svg>
  );
}

export function BankCardView({
  accountName,
  accountNumber = '•••• •••• •••• 4928',
  ifscOrRouting = 'HDFC0001234',
  bankName = 'BANK ACCOUNT',
  note,
  tripName,
  amountOwed,
  currency = 'INR',
  onEdit,
}: BankCardProps) {
  const [copied, setCopied] = useState(false);

  const cleanAcc = (accountNumber || '').trim();
  const cleanIfsc = (ifscOrRouting || '').trim();
  const cleanName = (accountName || 'FAIRPAY MEMBER').toUpperCase().trim();

  // Clean formatted display of account number (masked or unmasked)
  const formattedAcc = cleanAcc.length > 4
    ? cleanAcc.replace(/(\d{4})/g, '$1 ').trim()
    : cleanAcc || '•••• •••• •••• 0000';

  const copyDetails = async () => {
    const textToCopy = `Bank: ${bankName}\nAccount Name: ${cleanName}\nAccount Number: ${cleanAcc}\nIFSC/Routing: ${cleanIfsc}`;
    await Clipboard.setStringAsync(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const shareToWhatsApp = async () => {
    const amountStr = amountOwed ? formatMoney(amountOwed, useAuthStore.getState().preferredCurrency) : '';
    const tripHeader = tripName ? `for *${tripName}* ` : '';
    
    const message = [
      `Hey! Here are my bank transfer details ${tripHeader}${amountStr ? `(${amountStr})` : ''}:`,
      ``,
      `🏦 *${bankName.toUpperCase()}*`,
      `👤 *Account Holder:* ${cleanName}`,
      `💳 *Account Number:* ${cleanAcc}`,
      `🏛 *IFSC / Routing:* ${cleanIfsc}`,
      note ? `📝 *Note:* ${note}` : ``,
      ``,
      `— via Fairpay (Zero Fees)`,
    ].filter(Boolean).join('\n');

    await openWhatsAppWithMessage(message);
  };

  return (
    <View style={styles.container}>
      {/* ── LUXURY METALLIC DEBIT CARD ── */}
      <LinearGradient
        colors={['#1F2024', '#121316', '#090A0C']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.card}
      >
        {/* Subtle accent sheen */}
        <View style={styles.topSheen} />

        {/* Header: Bank Brand & Contactless Icon */}
        <View style={styles.cardHeader}>
          <View style={styles.brandGroup}>
            <View style={styles.brandDot} />
            <Text style={styles.bankName}>{bankName.toUpperCase()}</Text>
          </View>
          <ContactlessWave />
        </View>

        {/* EMV Chip */}
        <View style={styles.chipRow}>
          <EmvChip />
          <View style={styles.typeBadge}>
            <Text style={styles.typeText}>SETTLEMENT RAIL</Text>
          </View>
        </View>

        {/* Account Number */}
        <View style={styles.accNumberWrap}>
          <Text style={styles.accNumber}>{formattedAcc}</Text>
        </View>

        {/* Footer: Cardholder & IFSC */}
        <View style={styles.cardFooter}>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>CARDHOLDER / ACCOUNT</Text>
            <Text style={styles.cardholderName} numberOfLines={1}>
              {cleanName}
            </Text>
          </View>

          {cleanIfsc ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.fieldLabel}>IFSC / CODE</Text>
              <View style={styles.ifscBadge}>
                <Text style={styles.ifscText}>{cleanIfsc.toUpperCase()}</Text>
              </View>
            </View>
          ) : null}
        </View>
      </LinearGradient>

      {/* ── ACTION PILLS BELOW CARD ── */}
      <View style={styles.actionsRow}>
        <Pressable
          onPress={copyDetails}
          style={[styles.actionBtn, copied && styles.actionBtnActive]}
        >
          <Ionicons
            name={copied ? 'checkmark' : 'copy-outline'}
            size={14}
            color={copied ? '#000' : '#FFF'}
          />
          <Text style={[styles.actionBtnText, copied && { color: '#000' }]}>
            {copied ? 'Copied Details' : 'Copy Details'}
          </Text>
        </Pressable>

        <Pressable
          onPress={shareToWhatsApp}
          style={[styles.actionBtn, styles.whatsAppBtn]}
        >
          <Ionicons name="logo-whatsapp" size={14} color="#FFF" />
          <Text style={[styles.actionBtnText, { color: '#FFF' }]}>
            Share on WhatsApp
          </Text>
        </Pressable>

        {onEdit && (
          <Pressable onPress={onEdit} style={styles.editBtn}>
            <Ionicons name="pencil" size={13} color="#8E8E93" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: space.md,
  },
  card: {
    width: '100%',
    aspectRatio: 1.586, // Standard credit card 85.6mm x 53.98mm ratio
    borderRadius: 16,
    padding: 20,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
    position: 'relative',
  },
  topSheen: {
    position: 'absolute',
    top: -50,
    right: -50,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(178, 255, 36, 0.04)',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#B2FF24',
  },
  bankName: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#FFFFFF',
    opacity: 0.9,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -4,
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  typeText: {
    fontSize: 7.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: 'rgba(255, 255, 255, 0.65)',
  },
  accNumberWrap: {
    marginVertical: 4,
  },
  accNumber: {
    fontSize: 17,
    fontWeight: '500',
    letterSpacing: 2.2,
    color: '#FFFFFF',
    fontFamily: 'monospace',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontSize: 7,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: 'rgba(255, 255, 255, 0.45)',
    marginBottom: 2,
  },
  cardholderName: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 1,
    color: '#FFFFFF',
  },
  ifscBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(178, 255, 36, 0.12)',
    borderWidth: 0.5,
    borderColor: 'rgba(178, 255, 36, 0.3)',
  },
  ifscText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: '#B2FF24',
    fontFamily: 'monospace',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: '#1C1C1E',
  },
  actionBtnActive: {
    backgroundColor: '#B2FF24',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFF',
  },
  whatsAppBtn: {
    backgroundColor: '#25D366',
  },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: '#1C1C1E',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
