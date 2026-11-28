/**
 * "All settled" success badge — lime disc with a check, ring pulse and confetti.
 * Replaces the old handshake drawing.
 */
import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Circle, Path, Rect } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Pop, Twinkle } from './motion';

type Props = { width?: number; height?: number; animated?: boolean };

function Ring({ size }: { size: number }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    t.value = withDelay(500, withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false));
  }, [reduce, t]);
  const a = useAnimatedStyle(() => ({ opacity: reduce ? 0 : 0.5 * (1 - t.value), transform: [{ scale: 1 + t.value * 0.45 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: '#B2FF24' },
        a,
      ]}
    />
  );
}

const CONFETTI = [
  { x: 14, y: 22, c: '#B2FF24', r: 20 },
  { x: 96, y: 18, c: '#38BDF8', r: -25 },
  { x: 104, y: 70, c: '#FBBF24', r: 35 },
  { x: 10, y: 78, c: '#A855F7', r: -15 },
  { x: 58, y: 6, c: '#FF6B8B', r: 10 },
];

export const SettledUp: React.FC<Props> = ({ width = 120, height = 120, animated = true }) => {
  const s = width / 120;
  const Badge: any = animated ? Pop : View;
  const Dot: any = animated ? Twinkle : View;
  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      {animated ? <Ring size={72 * s} /> : null}
      <Badge style={StyleSheet.absoluteFill}>
        <Svg width={width} height={height} viewBox="0 0 120 120">
          <Defs>
            <LinearGradient id="su-disc" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#E4FF8A" />
              <Stop offset="1" stopColor="#B2FF24" />
            </LinearGradient>
          </Defs>
          <Circle cx={60} cy={62} r={34} fill="#000" fillOpacity={0.1} />
          <Circle cx={60} cy={60} r={34} fill="url(#su-disc)" />
          <Circle cx={60} cy={60} r={34} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.5} />
          <Path d="M45 60.5 L56 71 L76 49" stroke="#0A0A0A" strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </Badge>
      {CONFETTI.map((p, i) => (
        <Dot key={i} {...(animated ? { delay: i * 220 } : {})} style={{ position: 'absolute', left: p.x * s, top: p.y * s }}>
          <Svg width={8 * s} height={8 * s} viewBox="0 0 8 8">
            <Rect width={8} height={4} rx={1.5} fill={p.c} transform={`rotate(${p.r} 4 2)`} y={2} />
          </Svg>
        </Dot>
      ))}
    </View>
  );
};
