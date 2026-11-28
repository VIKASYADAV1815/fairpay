import React, { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

type Base = { children: React.ReactNode; style?: StyleProp<ViewStyle>; delay?: number };

/** Gentle up/down bob (UI-thread, respects "reduce motion"). */
export function Float({ children, style, delay = 0, distance = 5, duration = 1800 }: Base & { distance?: number; duration?: number }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    y.value = withDelay(
      delay,
      withRepeat(withTiming(-distance, { duration, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [reduce, delay, distance, duration, y]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Soft twinkle for sparkles. */
export function Twinkle({ children, style, delay = 0 }: Base) {
  const reduce = useReducedMotion();
  const t = useSharedValue(reduce ? 1 : 0.35);
  useEffect(() => {
    if (reduce) return;
    t.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [reduce, delay, t]);
  const a = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: 0.8 + t.value * 0.3 }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Spring pop-in once on mount. */
export function Pop({ children, style, delay = 0 }: Base) {
  const reduce = useReducedMotion();
  const s = useSharedValue(reduce ? 1 : 0.6);
  const o = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    s.value = withDelay(delay, withSpring(1, { damping: 11, stiffness: 140 }));
    o.value = withDelay(delay, withTiming(1, { duration: 220 }));
  }, [reduce, delay, s, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** A coin that drops in, bounces and then idles with a tiny bob. */
export function Drop({ children, style, delay = 0, from = -40 }: Base & { from?: number }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(reduce ? 0 : from);
  const o = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    o.value = withDelay(delay, withTiming(1, { duration: 160 }));
    y.value = withDelay(
      delay,
      withSequence(
        withTiming(0, { duration: 420, easing: Easing.in(Easing.quad) }),
        withSpring(0, { damping: 6, stiffness: 160, velocity: -300 }),
      ),
    );
  }, [reduce, delay, from, y, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}
