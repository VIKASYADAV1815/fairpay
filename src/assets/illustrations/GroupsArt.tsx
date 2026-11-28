/**
 * GroupsArt — "fair split" donut with friends orbiting it.
 * Theme-aware, calm motion: the donut sweeps in, friends pop in one by one.
 */
import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '@/store/theme';
import { Float, Pop } from './motion';

type Props = { width?: number; height?: number; animated?: boolean };

const R = 27;
const C = 2 * Math.PI * R;
const GAP = 7;

function Person({ size, fill, ring, x, y, delay, animated }: { size: number; fill: string; ring: string; x: number; y: number; delay: number; animated: boolean }) {
  const Wrap: any = animated ? Pop : View;
  return (
    <Wrap {...(animated ? { delay } : {})} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size }}>
      <View style={[styles.person, { width: size, height: size, borderRadius: size / 2, backgroundColor: fill, borderColor: ring, borderWidth: size * 0.1 }]}>
        <View style={{ width: size * 0.3, height: size * 0.3, borderRadius: size * 0.15, backgroundColor: '#fff', opacity: 0.95, marginBottom: size * 0.04 }} />
        <View style={{ width: size * 0.5, height: size * 0.2, borderTopLeftRadius: size * 0.25, borderTopRightRadius: size * 0.25, backgroundColor: '#fff', opacity: 0.85 }} />
      </View>
    </Wrap>
  );
}

export function GroupsArt({ width = 120, height = 120, animated = true }: Props) {
  const c = useColors();
  const s = width / 120;
  const reduce = useReducedMotion();
  const sweep = useSharedValue(reduce || !animated ? 1 : 0);
  useEffect(() => {
    if (reduce || !animated) return;
    sweep.value = withDelay(100, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [reduce, animated, sweep]);
  const spin = useAnimatedStyle(() => ({
    opacity: Math.min(1, sweep.value * 2),
    transform: [{ rotate: `${(1 - sweep.value) * -90}deg` }, { scale: 0.85 + 0.15 * sweep.value }],
  }));

  // three equal shares with small gaps — "fair" split
  const seg = C / 3 - GAP;
  const colors = [c.accent, '#38BDF8', c.text === '#000000' ? '#1C1C1E' : '#F5F5F7'];
  const Wrap: any = animated ? Float : View;

  return (
    <View style={{ width, height }}>
      <Wrap {...(animated ? { distance: 3 * s, duration: 2400 } : {})} style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, spin]}>
          <Svg width={width} height={height} viewBox="0 0 120 120">
            <Circle cx={60} cy={60} r={R} stroke={c.fillSecondary} strokeWidth={13} fill="none" />
            {colors.map((col, i) => (
              <Circle
                key={i}
                cx={60}
                cy={60}
                r={R}
                stroke={col}
                strokeWidth={13}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${seg} ${C - seg}`}
                strokeDashoffset={-(i * (C / 3)) - GAP / 2}
                transform="rotate(-90 60 60)"
              />
            ))}
          </Svg>
        </Animated.View>
        {/* "=" mark: equal shares */}
        <View style={[styles.eq, { left: 60 * s - 8 * s, top: 60 * s - 6 * s }]}>
          <View style={[styles.eqBar, { backgroundColor: c.text, width: 16 * s }]} />
          <View style={[styles.eqBar, { backgroundColor: c.text, width: 16 * s, marginTop: 4 * s }]} />
        </View>
      </Wrap>
      <Person animated={animated} size={26 * s} fill={c.accent} ring={c.bg} x={20 * s} y={30 * s} delay={500} />
      <Person animated={animated} size={26 * s} fill="#38BDF8" ring={c.bg} x={102 * s} y={36 * s} delay={650} />
      <Person animated={animated} size={26 * s} fill="#A855F7" ring={c.bg} x={60 * s} y={106 * s} delay={800} />
    </View>
  );
}

const styles = StyleSheet.create({
  person: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', paddingTop: 2 },
  eq: { position: 'absolute' },
  eqBar: { height: 3, borderRadius: 2 },
});
