/**
 * Coin stack — clean 3D coins in the Fairpay lime/charcoal palette.
 * Currency-neutral (no symbol), so it looks right in every country.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Ellipse, Path } from 'react-native-svg';
import { Drop, Float, Twinkle } from './motion';

type Props = { width?: number; height?: number; animated?: boolean };

const RX = 34;
const RY = 10;
const H = 11;

function Coin({ cx, cy, id, top = false }: { cx: number; cy: number; id: string; top?: boolean }) {
  return (
    <>
      <Path
        d={`M${cx - RX} ${cy} V${cy + H} A${RX} ${RY} 0 0 0 ${cx + RX} ${cy + H} V${cy} Z`}
        fill={`url(#${id}-side)`}
      />
      {/* milled edge */}
      <Path
        d={`M${cx - RX} ${cy + H / 2} A${RX} ${RY} 0 0 0 ${cx + RX} ${cy + H / 2}`}
        stroke="#6FA30F"
        strokeOpacity={0.45}
        strokeWidth={1}
        fill="none"
      />
      <Ellipse cx={cx} cy={cy} rx={RX} ry={RY} fill={`url(#${id}-top)`} />
      <Ellipse cx={cx} cy={cy} rx={RX - 7} ry={RY - 2.6} fill="none" stroke="#6FA30F" strokeOpacity={0.5} strokeWidth={1.2} />
      {top ? <Ellipse cx={cx} cy={cy} rx={9} ry={2.8} fill="#6FA30F" fillOpacity={0.55} /> : null}
    </>
  );
}

function Defs_({ id }: { id: string }) {
  return (
    <Defs>
      <LinearGradient id={`${id}-top`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#E4FF8A" />
        <Stop offset="1" stopColor="#B2FF24" />
      </LinearGradient>
      <LinearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#8FD610" />
        <Stop offset="0.5" stopColor="#A5EE1A" />
        <Stop offset="1" stopColor="#6FA30F" />
      </LinearGradient>
    </Defs>
  );
}

export const CoinStack: React.FC<Props> = ({ width = 120, height = 120, animated = true }) => {
  const s = width / 120;
  const Wrap: any = animated ? Float : View;
  const FloatCoin: any = animated ? Drop : View;
  const Spark: any = animated ? Twinkle : View;
  return (
    <View style={{ width, height }}>
      {/* soft ground shadow + base stack */}
      <Svg width={width} height={height} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Defs_ id="cs" />
        <Ellipse cx={60} cy={108} rx={38} ry={6} fill="#000" fillOpacity={0.14} />
        <Coin cx={60} cy={88} id="cs" />
        <Coin cx={60} cy={77} id="cs" />
        <Coin cx={60} cy={66} id="cs" />
      </Svg>

      {/* top coin lands on the stack */}
      <FloatCoin {...(animated ? { delay: 150, from: -34 * s } : {})} style={StyleSheet.absoluteFill}>
        <Wrap {...(animated ? { delay: 900, distance: 2.5 * s } : {})} style={StyleSheet.absoluteFill}>
          <Svg width={width} height={height} viewBox="0 0 120 120">
            <Defs_ id="cs2" />
            <Coin cx={60} cy={55} id="cs2" top />
          </Svg>
        </Wrap>
      </FloatCoin>

      {/* sparkles */}
      <Spark {...(animated ? { delay: 400 } : {})} style={[styles.spark, { left: 12 * s, top: 34 * s }]}>
        <Svg width={12 * s} height={12 * s} viewBox="0 0 12 12">
          <Path d="M6 0 L7.4 4.6 L12 6 L7.4 7.4 L6 12 L4.6 7.4 L0 6 L4.6 4.6 Z" fill="#B2FF24" />
        </Svg>
      </Spark>
      <Spark {...(animated ? { delay: 900 } : {})} style={[styles.spark, { right: 14 * s, top: 48 * s }]}>
        <Svg width={8 * s} height={8 * s} viewBox="0 0 12 12">
          <Path d="M6 0 L7.4 4.6 L12 6 L7.4 7.4 L6 12 L4.6 7.4 L0 6 L4.6 4.6 Z" fill="#B2FF24" />
        </Svg>
      </Spark>
    </View>
  );
};

const styles = StyleSheet.create({ spark: { position: 'absolute' } });
