/**
 * ReceiptArt — theme-aware "ledger card" for the no-expenses state.
 * Built from plain Views so it is razor sharp and follows light/dark mode.
 */
import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '@/store/theme';
import { Float, Pop } from './motion';

type Props = { width?: number; height?: number; animated?: boolean };

function Row({ w, right, delay, color, accent }: { w: number; right: number; delay: number; color: string; accent?: string }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    t.value = withDelay(delay, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
  }, [reduce, delay, t]);
  const a = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scaleX: 0.2 + 0.8 * t.value }] }));
  return (
    <Animated.View style={[styles.row, a, { transformOrigin: 'left center' } as any]}>
      <View style={[styles.bar, { width: `${w}%`, backgroundColor: color }]} />
      <View style={[styles.bar, { width: `${right}%`, backgroundColor: accent ?? color }]} />
    </Animated.View>
  );
}

export function ReceiptArt({ width = 120, height = 120, animated = true }: Props) {
  const c = useColors();
  const s = width / 120;
  const reduce = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce || !animated) return;
    pulse.value = withDelay(900, withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }), -1, false));
  }, [reduce, animated, pulse]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.7 }] }));

  const Wrap: any = animated ? Float : View;
  const Badge: any = animated ? Pop : View;
  const edge = c.separator;

  return (
    <View style={{ width, height }}>
      <View style={[styles.shadow, { width: 70 * s, left: 25 * s, bottom: 2 * s, backgroundColor: c.text }]} />
      <Wrap {...(animated ? { distance: 3 * s, duration: 2200 } : {})} style={{ position: 'absolute', left: 22 * s, top: 6 * s, width: 76 * s, height: 98 * s }}>
        <View style={[styles.card, { backgroundColor: c.card, borderColor: edge, borderRadius: 12 * s, padding: 10 * s }]}>
          <View style={[styles.head, { backgroundColor: c.accent, width: '46%', height: 7 * s }]} />
          <View style={{ height: 10 * s }} />
          <Row w={58} right={24} delay={200} color={c.fillSecondary} />
          <Row w={44} right={20} delay={320} color={c.fillSecondary} />
          <Row w={64} right={26} delay={440} color={c.fillSecondary} />
          <View style={[styles.dash, { borderColor: edge, marginVertical: 8 * s }]} />
          <Row w={30} right={34} delay={600} color={c.textTertiary} accent={c.text} />
        </View>
        {/* zig-zag tear */}
        <Svg width={76 * s} height={7 * s} viewBox="0 0 76 7" style={{ position: 'absolute', left: 0, bottom: -6 * s }}>
          <Path
            d="M0 0 L5.4 6 L10.8 0 L16.2 6 L21.6 0 L27 6 L32.4 0 L37.8 6 L43.2 0 L48.6 6 L54 0 L59.4 6 L64.8 0 L70.2 6 L76 0 Z"
            fill={c.card}
            stroke={edge}
            strokeWidth={0.8}
          />
        </Svg>
      </Wrap>
      <View style={[styles.badgeWrap, { right: 6 * s, top: 0, width: 30 * s, height: 30 * s }]}>
        {animated ? <Animated.View style={[styles.ring, { borderColor: c.accent, borderRadius: 15 * s }, ring]} /> : null}
        <Badge delay={350} style={[styles.badge, { backgroundColor: c.accent, borderRadius: 15 * s }]}>
          <View style={[styles.plusH, { backgroundColor: c.accentInk, width: 12 * s }]} />
          <View style={[styles.plusV, { backgroundColor: c.accentInk, height: 12 * s }]} />
        </Badge>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { position: 'absolute', height: 6, borderRadius: 3, opacity: 0.08 },
  card: { flex: 1, borderWidth: StyleSheet.hairlineWidth * 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  head: { borderRadius: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 },
  bar: { height: 5, borderRadius: 3 },
  dash: { borderTopWidth: 1, borderStyle: 'dashed' },
  badgeWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ring: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderWidth: 2 },
  badge: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  plusH: { position: 'absolute', height: 2.4, borderRadius: 2 },
  plusV: { position: 'absolute', width: 2.4, borderRadius: 2 },
});
