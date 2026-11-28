import { useMemo, useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, FlatList, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/store/theme';
import { CURRENCIES, POPULAR_CURRENCIES, type CurrencyCode } from '@/lib/currency';
import { radius, space, type } from '@/theme/tokens';

type Props = {
  visible: boolean;
  value?: CurrencyCode;
  title?: string;
  onClose: () => void;
  onPick: (code: CurrencyCode) => void;
};

/** Searchable list of all supported currencies, popular ones first */
export function CurrencyPickerSheet({ visible, value, title = 'Currency', onClose, onPick }: Props) {
  const c = useColors();
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    const popular = POPULAR_CURRENCIES.map((code) => CURRENCIES.find((x) => x.code === code)!);
    const rest = CURRENCIES.filter((x) => !POPULAR_CURRENCIES.includes(x.code));
    const all = [...popular, ...rest];
    if (!query) return all;
    return all.filter(
      (x) => x.code.toLowerCase().includes(query) || x.name.toLowerCase().includes(query),
    );
  }, [q]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.screen, { backgroundColor: c.bgGrouped }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color={c.text} />
          </Pressable>
          <Text style={[styles.title, { color: c.text }]}>{title}</Text>
          <View style={styles.iconBtn} />
        </View>
        <View style={[styles.search, { backgroundColor: c.fill }]}>
          <Ionicons name="search" size={16} color={c.textSecondary} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search — dollar, AED, yen…"
            placeholderTextColor={c.textTertiary}
            style={[styles.searchInput, { color: c.text }]}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <FlatList
          data={list}
          keyExtractor={(x) => x.code}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }}
          renderItem={({ item }) => {
            const on = item.code === value;
            return (
              <Pressable
                onPress={() => {
                  onPick(item.code);
                  setQ('');
                  onClose();
                }}
                style={[styles.row, { backgroundColor: on ? c.accent : c.card }]}
              >
                <Text style={[styles.symbol, { color: on ? c.accentInk : c.text }]}>{item.symbol}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.code, { color: on ? c.accentInk : c.text }]}>{item.code}</Text>
                  <Text style={[styles.name, { color: on ? c.accentInk : c.textSecondary }]}>{item.name}</Text>
                </View>
                {on ? <Ionicons name="checkmark" size={20} color={c.accentInk} /> : null}
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '600' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: space.lg,
    marginBottom: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    marginBottom: 6,
  },
  symbol: { width: 44, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  code: { ...type.body, fontWeight: '600' },
  name: { ...type.caption1 },
});
