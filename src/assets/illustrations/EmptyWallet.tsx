/**
 * Wallet illustration for the "no groups yet" state — charcoal wallet,
 * lime clasp, a coin dropping in. No pig, no "?" — just clean fintech.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Ellipse, Circle, Path } from 'react-native-svg';
import { Drop, Float, Twinkle } from './motion';

type Props = { width?: number; height?: number; animated?: boolean };

export const EmptyWallet: React.FC<Props> = ({ width = 120, height = 120, animated = true }) => {
  const s = width / 120;
  const Coin: any = animated ? Drop : View;
  const Bob: any = animated ? Float : View;
  const Spark: any = animated ? Twinkle : View;
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="ew-body" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#3A3A3C" />
            <Stop offset="1" stopColor="#1C1C1E" />
          </LinearGradient>
          <LinearGradient id="ew-flap" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#48484A" />
            <Stop offset="1" stopColor="#2C2C2E" />
          </LinearGradient>
        </Defs>
        <Ellipse cx={60} cy={106} rx={38} ry={5.5} fill="#000" fillOpacity={0.14} />
        {/* back panel peeking out */}
        <Rect x={22} y={44} width={76} height={50} rx={12} fill="#2C2C2E" />
        {/* body */}
        <Rect x={16} y={52} width={88} height={48} rx={13} fill="url(#ew-body)" />
        <Rect x={16.5} y={52.5} width={87} height={47} rx={12.5} fill="none" stroke="#fff" strokeOpacity={0.1} />
        {/* stitched line */}
        <Path d="M26 62 H94" stroke="#fff" strokeOpacity={0.12} strokeDasharray="3 3" strokeWidth={1} />
        {/* flap + clasp */}
        <Path d="M64 70 H104 V92 H64 A11 11 0 0 1 64 70 Z" fill="url(#ew-flap)" />
        <Circle cx={72} cy={81} r={5.5} fill="#B2FF24" />
        <Circle cx={72} cy={81} r={2} fill="#6FA30F" />
      </Svg>

      {/* coin drops into the wallet */}
      <Coin {...(animated ? { delay: 200, from: -30 * s } : {})} style={StyleSheet.absoluteFill}>
        <Bob {...(animated ? { delay: 1000, distance: 2 * s } : {})} style={StyleSheet.absoluteFill}>
          <Svg width={width} height={height} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="ew-coin" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#E4FF8A" />
                <Stop offset="1" stopColor="#B2FF24" />
              </LinearGradient>
            </Defs>
            <Ellipse cx={46} cy={34} rx={15} ry={15} fill="url(#ew-coin)" />
            <Ellipse cx={46} cy={34} rx={10.5} ry={10.5} fill="none" stroke="#6FA30F" strokeOpacity={0.5} strokeWidth={1.4} />
            <Path d="M41 34 H51 M46 29 V39" stroke="#6FA30F" strokeOpacity={0.6} strokeWidth={1.8} strokeLinecap="round" />
          </Svg>
        </Bob>
      </Coin>

      <Spark {...(animated ? { delay: 500 } : {})} style={{ position: 'absolute', right: 12 * s, top: 26 * s }}>
        <Svg width={11 * s} height={11 * s} viewBox="0 0 12 12">
          <Path d="M6 0 L7.4 4.6 L12 6 L7.4 7.4 L6 12 L4.6 7.4 L0 6 L4.6 4.6 Z" fill="#B2FF24" />
        </Svg>
      </Spark>
    </View>
  );
};
