import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { SoftCard } from '@/components/SoftCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { Member, NewExpenseInput } from '@/store/trips';
import { useColors } from '@/store/theme';
import { isAiScanEnabled, scanReceiptToExpense } from '@/lib/ai/receipt';
import { CurrencyPickerSheet } from '@/components/CurrencyPickerSheet';
import {
  currencySymbol as symbolFor,
  formatMoney,
  roundMoney,
  splitEvenly,
  type CurrencyCode,
} from '@/lib/currency';
import { getFxRate } from '@/lib/fx';
import { radius, space, type } from '@/theme/tokens';

type Props = {
  visible: boolean;
  members: Member[];
  /** @deprecated derived from groupCurrency */
  currencySymbol?: string;
  /** The group's home currency (balances are kept in this) */
  groupCurrency: CurrencyCode;
  /** Pre-select "who paid" (usually me) */
  defaultPayerId?: string;
  /** Trip ID for sending WhatsApp notifications */
  tripId?: string;
  /** Trip name for notification message */
  tripName?: string;
  onClose: () => void;
  onAdd: (data: NewExpenseInput) => void;
};

const TAG_IDEAS = ['Travel', 'Food', 'Rent', 'Office', 'Fun', 'Utilities'];

export function AddExpenseSheet({
  visible,
  members,
  groupCurrency,
  defaultPayerId,
  tripId,
  onClose,
  onAdd,
}: Props) {
  const c = useColors();
  const [currency, setCurrency] = useState<CurrencyCode>(groupCurrency);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fxText, setFxText] = useState('');
  const [fxLoading, setFxLoading] = useState(false);
  const currencySymbol = symbolFor(currency);
  const foreign = currency !== groupCurrency;
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [tag, setTag] = useState('');
  const [paidById, setPaidById] = useState(members[0]?.id ?? '');
  const [splitIds, setSplitIds] = useState<string[]>(members.map((m) => m.id));
  const [splitMode, setSplitMode] = useState<'equal' | 'custom'>('equal');
  const [customSplits, setCustomSplits] = useState<Record<string, number>>({});
  const [receiptUri, setReceiptUri] = useState<string | undefined>();
  const [aiBusy, setAiBusy] = useState(false);
  const titleRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) return;
    setPaidById(
      defaultPayerId && members.some((m) => m.id === defaultPayerId) ? defaultPayerId : members[0]?.id ?? '',
    );
    setSplitIds(members.map((m) => m.id));
    setCurrency(groupCurrency);
    setFxText('');
    setSplitMode('equal');
    setCustomSplits({});
    const t = setTimeout(() => titleRef.current?.focus?.(), 350);
    return () => clearTimeout(t);
  }, [visible, members, groupCurrency, defaultPayerId]);

  // Fetch today's rate when the bill is in another currency
  useEffect(() => {
    if (!visible || !foreign) return;
    let alive = true;
    setFxLoading(true);
    getFxRate(currency, groupCurrency)
      .then((r) => {
        if (alive && r) setFxText(String(Number(r.toPrecision(6))));
      })
      .finally(() => {
        if (alive) setFxLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [visible, currency, groupCurrency, foreign]);

  const fxRate = foreign ? Number(fxText.replace(',', '.')) : 1;
  const fxOk = !foreign || (Number.isFinite(fxRate) && fxRate > 0);

  const parsed = useMemo(() => Number(amount.replace(/,/g, '')), [amount]);
  
  const customTotal = useMemo(() => {
    if (splitMode === 'equal') return 0;
    return Object.values(customSplits).reduce((sum, val) => sum + (Number(val) || 0), 0);
  }, [splitMode, customSplits]);
  
  const canSave =
    title.trim().length > 0 &&
    Number.isFinite(parsed) &&
    parsed > 0 &&
 !!paidById &&
    fxOk &&
    (splitMode === 'equal' 
      ? splitIds.length > 0 
      : Math.abs(customTotal - parsed) < 0.01); // Allow 1 cent rounding error

  const toggleSplit = (id: string) => {
    setSplitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const pickReceipt = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos needed', 'Allow photo access to attach receipts.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setReceiptUri(result.assets[0].uri);
    }
  };

  const scanWithAi = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos needed', 'Allow photo access to scan receipts.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
    });
    if (result.canceled || !result.assets[0]?.uri) return;
    const uri = result.assets[0].uri;
    const base64 = result.assets[0].base64 || undefined;
    setReceiptUri(uri);
    setAiBusy(true);
    const out = await scanReceiptToExpense(uri, base64, tripId);
    setAiBusy(false);
    if (!out.ok) {
      if (out.needsPlan) {
        Alert.alert('Free scans used', out.reason, [
          { text: 'Not now', style: 'cancel' },
          { text: 'See plans', onPress: () => router.push({ pathname: '/pro', params: { tripId } }) },
        ]);
      } else {
        Alert.alert('Scan failed', out.reason);
      }
      return;
    }
    setTitle(out.draft.title);
    setAmount(String(out.draft.amount));
    if (!tag) {
      setTag('Food');
    }
  };

  const handleSave = () => {
    if (!canSave) return;
    let splits: { memberId: string; amount: number }[];
    if (splitMode === 'equal') {
      // keep member order stable so the extra paisa/cent goes to the same people
      const ordered = members.filter((m) => splitIds.includes(m.id)).map((m) => m.id);
      const shares = splitEvenly(parsed, ordered.length, currency);
      splits = ordered.map((id, i) => ({ memberId: id, amount: shares[i] }));
    } else {
      splits = Object.entries(customSplits)
        .filter(([, v]) => v > 0)
        .map(([id, v]) => ({ memberId: id, amount: roundMoney(v, currency) }));
    }

    onAdd({
      title: title.trim(),
      amount: roundMoney(parsed, currency),
      currency,
      fxRate: foreign ? fxRate : 1,
      paidById,
      splits,
      tag: tag.trim() || undefined,
      receiptUri,
    });

    setTitle('');
    setAmount('');
    setTag('');
    setReceiptUri(undefined);
    setSplitMode('equal');
    setCustomSplits({});
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: c.bgGrouped }]}
        behavior="padding"
      >
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color={c.text} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: c.text }]}>Add expense</Text>
          <View style={styles.iconBtn} />
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.sectionLabel, { color: c.textSecondary }]}>What for?</Text>
          <SoftCard tone="white" style={styles.inputCard}>
            <TextInput
              ref={titleRef}
              value={title}
              onChangeText={setTitle}
              placeholder="Dinner, cab, wifi…"
              placeholderTextColor={c.textTertiary}
              style={[styles.input, { color: c.text }]}
              selectionColor={c.accent}
              returnKeyType="next"
            />
          </SoftCard>

          <Text style={[styles.sectionLabel, { color: c.textSecondary, marginTop: space.xl }]}>
            Amount
          </Text>
          <SoftCard tone="white" style={styles.amountCard}>
            <Pressable
              onPress={() => setPickerOpen(true)}
              hitSlop={8}
              style={[styles.curBtn, { backgroundColor: c.fill }]}
            >
              <Text style={[styles.curBtnText, { color: c.text }]}>{currency}</Text>
              <Ionicons name="chevron-down" size={14} color={c.textSecondary} />
            </Pressable>
            <Text style={[styles.rupee, { color: c.text }]}>{currencySymbol}</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor={c.textTertiary}
              style={[styles.amountInput, { color: c.text }]}
              keyboardType="decimal-pad"
              selectionColor={c.accent}
            />
          </SoftCard>

          {foreign ? (
            <SoftCard tone="white" style={[styles.inputCard, styles.fxRow]}>
              <Text style={[styles.fxLabel, { color: c.textSecondary }]}>1 {currency} =</Text>
              <TextInput
                value={fxText}
                onChangeText={setFxText}
                placeholder={fxLoading ? 'Getting rate…' : 'rate'}
                placeholderTextColor={c.textTertiary}
                keyboardType="decimal-pad"
                style={[styles.fxInput, { color: c.text }]}
                selectionColor={c.accent}
              />
              <Text style={[styles.fxLabel, { color: c.textSecondary }]}>{groupCurrency}</Text>
              {Number.isFinite(parsed) && parsed > 0 && fxOk ? (
                <Text style={[styles.fxTotal, { color: c.text }]}>
                  ≈ {formatMoney(parsed * fxRate, groupCurrency)}
                </Text>
              ) : null}
            </SoftCard>
          ) : null}

          <Text style={[styles.sectionLabel, { color: c.textSecondary, marginTop: space.xl }]}>
            Tag (optional)
          </Text>
          <SoftCard tone="white" style={styles.inputCard}>
            <TextInput
              value={tag}
              onChangeText={setTag}
              placeholder="Type your own or pick below"
              placeholderTextColor={c.textTertiary}
              style={[styles.tagInput, { color: c.text }]}
              selectionColor={c.accent}
              autoCorrect={false}
            />
          </SoftCard>
          <View style={[styles.chips, { marginTop: space.sm }]}>
            {TAG_IDEAS.map((t) => (
              <Pressable
                key={t}
                onPress={() => setTag(t)}
                style={[
                  styles.chip,
                  { backgroundColor: tag === t ? c.accent : c.fillSecondary },
                ]}
              >
                <Text style={[styles.chipText, { color: tag === t ? c.accentInk : c.text }]}>
                  {t}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={pickReceipt}
            style={[styles.recurRow, { backgroundColor: c.card }]}
          >
            <Ionicons name="image-outline" size={22} color={c.text} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.recurTitle, { color: c.text }]}>
                {receiptUri ? 'Receipt attached' : 'Attach receipt'}
              </Text>
              <Text style={[styles.recurBody, { color: c.textSecondary }]}>
                Optional photo from your library
              </Text>
            </View>
            {receiptUri ? (
              <Image source={{ uri: receiptUri }} style={styles.thumb} />
            ) : (
              <Ionicons name="add" size={20} color={c.textTertiary} />
            )}
          </Pressable>

          {isAiScanEnabled() ? (
          <Pressable
            onPress={scanWithAi}
            disabled={aiBusy}
            style={[styles.recurRow, { backgroundColor: c.accent, marginTop: space.sm }]}
          >
            <Ionicons name="scan-outline" size={22} color={c.accentInk} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.recurTitle, { color: c.accentInk }]}>
                {aiBusy ? 'Scanning…' : 'Scan with AI'}
              </Text>
              <Text style={[styles.recurBody, { color: c.accentInk, opacity: 0.75 }]}>
                Autofill title & amount from a bill photo
              </Text>
            </View>
            <Ionicons name="arrow-forward" size={18} color={c.accentInk} />
          </Pressable>
          ) : null}
          {receiptUri ? (
            <Pressable onPress={() => setReceiptUri(undefined)} style={{ marginTop: space.sm }}>
              <Text style={{ color: c.danger, ...type.caption1, fontWeight: '700' }}>
                Remove receipt
              </Text>
            </Pressable>
          ) : null}

          {members.length > 0 ? (
            <>
              <Text style={[styles.sectionLabel, { color: c.textSecondary, marginTop: space.xl }]}>
                Who paid?
              </Text>
              <View style={styles.chips}>
                {members.map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={() => setPaidById(m.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: paidById === m.id ? c.accent : c.fillSecondary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: paidById === m.id ? c.accentInk : c.text },
                      ]}
                    >
                      {m.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.sectionLabel, { color: c.textSecondary, marginTop: space.xl }]}>
                Split equally among
              </Text>
              
              <View style={styles.splitModeRow}>
                <Pressable
                  onPress={() => setSplitMode('equal')}
                  style={[
                    styles.splitModeBtn,
                    { backgroundColor: splitMode === 'equal' ? c.accent : c.fillSecondary },
                  ]}
                >
                  <Text style={[styles.splitModeText, { color: splitMode === 'equal' ? c.accentInk : c.text }]}>
                    Equal split
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSplitMode('custom');
                    // Initialize custom splits with equal amounts
                    const shares = splitEvenly(parsed || 0, members.length, currency);
                    const init: Record<string, number> = {};
                    members.forEach((m, i) => (init[m.id] = shares[i] ?? 0));
                    setCustomSplits(init);
                  }}
                  style={[
                    styles.splitModeBtn,
                    { backgroundColor: splitMode === 'custom' ? c.accent : c.fillSecondary },
                  ]}
                >
                  <Text style={[styles.splitModeText, { color: splitMode === 'custom' ? c.accentInk : c.text }]}>
                    Custom split
                  </Text>
                </Pressable>
              </View>
              
              {splitMode === 'equal' ? (
                <View style={styles.chips}>
                  {members.map((m) => {
                    const on = splitIds.includes(m.id);
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => toggleSplit(m.id)}
                        style={[
                          styles.chip,
                          { backgroundColor: on ? c.accent : c.fillSecondary },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: on ? c.accentInk : c.text }]}>
                          {m.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <>
                  {members.map((m) => (
                    <SoftCard key={m.id} tone="white" style={styles.customSplitRow}>
                      <Text style={[styles.customSplitName, { color: c.text }]}>{m.name}</Text>
                      <View style={styles.customSplitInput}>
                        <Text style={[styles.rupee, { color: c.text, fontSize: 18 }]}>{currencySymbol}</Text>
                        <TextInput
                          value={String(customSplits[m.id] || '')}
                          onChangeText={(val) => setCustomSplits(prev => ({ ...prev, [m.id]: Number(val) || 0 }))}
                          placeholder="0"
                          placeholderTextColor={c.textTertiary}
                          style={[styles.customAmountInput, { color: c.text }]}
                          keyboardType="decimal-pad"
                          selectionColor={c.accent}
                        />
                      </View>
                    </SoftCard>
                  ))}
                  <SoftCard tone={Math.abs(customTotal - parsed) < 0.01 ? 'accent' : 'fill'} style={{ marginTop: space.sm }}>
                    <View style={styles.customTotalRow}>
                      <Text style={[styles.customTotalLabel, { color: Math.abs(customTotal - parsed) < 0.01 ? c.accentInk : c.text }]}>
                        Total assigned
                      </Text>
                      <Text style={[styles.customTotalValue, { color: Math.abs(customTotal - parsed) < 0.01 ? c.accentInk : c.text }]}>
                        {currencySymbol}{customTotal.toFixed(2)} / {currencySymbol}{parsed.toFixed(2)}
                      </Text>
                    </View>
                    {Math.abs(customTotal - parsed) >= 0.01 && (
                      <Text style={[styles.customTotalHint, { color: c.textSecondary }]}>
                        {customTotal < parsed ? 'Amounts don\'t add up' : 'Total exceeds expense'}
                      </Text>
                    )}
                  </SoftCard>
                </>
              )}
            </>
          ) : (
            <SoftCard style={{ marginTop: space.xl }}>
              <Text style={[styles.warn, { color: c.textSecondary }]}>
                Add people first so you can split fairly.
              </Text>
            </SoftCard>
          )}
        </ScrollView>
        <CurrencyPickerSheet
          visible={pickerOpen}
          value={currency}
          title="Paid in"
          onClose={() => setPickerOpen(false)}
          onPick={setCurrency}
        />
        <View style={styles.footer}>
          <PrimaryButton
            label="Save expense"
            variant="accent"
            disabled={!canSave}
            onPress={handleSave}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  curBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 100,
    marginRight: 8,
  },
  curBtnText: { fontSize: 13, fontWeight: '700' },
  fxRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: space.sm },
  fxLabel: { fontSize: 14 },
  fxInput: { fontSize: 16, fontWeight: '600', minWidth: 70, paddingVertical: space.sm },
  fxTotal: { fontSize: 14, fontWeight: '600', marginLeft: 'auto' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '500', letterSpacing: -0.2 },
  body: { paddingHorizontal: space.xl, paddingBottom: space.lg },
  sectionLabel: {
    ...type.footnote,
    fontSize: 12.5,
    fontWeight: '400',
    letterSpacing: -0.1,
    marginBottom: space.sm,
    marginLeft: 4,
  },
  inputCard: { paddingVertical: 4, paddingHorizontal: space.lg },
  input: { fontSize: 18, fontWeight: '400', letterSpacing: -0.2, paddingVertical: space.md },
  tagInput: { fontSize: 15, fontWeight: '400', letterSpacing: -0.1, paddingVertical: space.md },
  amountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  rupee: { fontSize: 26, fontWeight: '300', marginRight: 4 },
  amountInput: {
    fontSize: 26,
    fontWeight: '300',
    letterSpacing: -0.4,
    flex: 1,
    paddingVertical: space.md,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
  },
  chipText: { fontSize: 12.5, fontWeight: '500', letterSpacing: -0.1 },
  recurRow: {
    marginTop: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  recurTitle: { ...type.subheadline },
  recurBody: { ...type.caption1, marginTop: 2 },
  warn: { ...type.subheadline },
  thumb: { width: 40, height: 40, borderRadius: 10 },
  splitModeRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.md,
  },
  splitModeBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    alignItems: 'center',
  },
  splitModeText: { fontSize: 13, fontWeight: '500', letterSpacing: -0.1 },
  customSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  customSplitName: { ...type.subheadline, flex: 1 },
  customSplitInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  customAmountInput: {
    ...type.title3,
    width: 100,
    textAlign: 'right',
  },
  customTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customTotalLabel: { ...type.subheadline },
  customTotalValue: { ...type.headline },
  customTotalHint: { ...type.caption1, marginTop: space.xs },
  footer: {
    paddingHorizontal: space.xl,
    paddingBottom: space.xxxl,
    paddingTop: space.md,
  },
});
