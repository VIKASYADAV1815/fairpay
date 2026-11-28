import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path, G } from 'react-native-svg';
import { useColors, useThemeStore } from '@/store/theme';

// ── Circular Cash Orbit Paths (Gemini Selected Design 1) ──
const ORBIT_PATHS = {
  limeBanknote:
    'M 99.2 31.4 L 92.9 24.0 L 86.5 18.7 L 85.4 18.4 L 84.3 17.2 L 78.3 13.9 L 77.6 13.9 L 76.1 12.7 L 74.2 12.0 L 73.1 12.0 L 70.1 13.9 L 68.6 14.2 L 66.7 15.7 L 64.9 16.5 L 62.6 18.4 L 61.5 18.7 L 60.0 20.2 L 58.5 21.0 L 53.6 25.1 L 46.6 32.2 L 42.8 36.7 L 39.8 40.8 L 39.5 41.9 L 37.6 44.1 L 33.9 50.8 L 33.1 53.1 L 32.0 54.6 L 33.1 55.7 L 33.1 56.1 L 46.6 69.2 L 49.5 65.0 L 54.4 59.4 L 58.1 56.5 L 59.3 55.0 L 60.4 54.6 L 62.2 52.7 L 65.6 50.5 L 74.2 46.0 L 80.2 43.8 L 81.7 43.8 L 85.8 42.3 L 94.4 41.1 L 104.5 41.5 L 103.3 38.5 Z',
  limeArc:
    'M 101.8 46.4 L 98.8 46.0 L 95.9 46.0 L 95.5 46.4 L 93.2 46.4 L 94.4 48.6 L 96.2 56.1 L 96.2 68.4 L 95.5 71.8 L 93.6 77.7 L 89.5 85.6 L 86.1 89.7 L 81.7 94.2 L 79.8 95.7 L 75.3 98.7 L 70.1 101.3 L 66.0 102.4 L 66.4 103.1 L 70.8 102.4 L 74.2 100.9 L 76.4 100.5 L 81.7 97.9 L 88.0 93.4 L 93.6 87.8 L 97.7 82.2 L 97.7 81.5 L 100.0 77.7 L 101.5 74.4 L 103.7 64.7 L 104.1 60.2 L 103.7 53.8 Z',
  whiteBanknote:
    'M 86.9 64.7 L 72.7 50.8 L 69.3 55.7 L 62.6 62.8 L 55.5 68.4 L 47.7 72.9 L 42.4 75.1 L 33.5 77.7 L 24.5 78.9 L 15.2 78.5 L 17.8 84.1 L 21.2 89.3 L 24.1 93.1 L 29.0 97.9 L 31.2 99.8 L 36.8 103.5 L 44.3 107.3 L 46.6 107.6 L 48.0 106.5 L 49.5 106.1 L 52.2 104.6 L 60.0 99.4 L 66.7 93.8 L 71.6 88.9 L 77.2 82.2 L 81.3 76.2 L 83.9 71.8 L 86.9 65.8 Z',
  whiteArc:
    'M 55.1 16.9 L 52.5 16.9 L 46.6 18.4 L 41.7 20.2 L 38.0 22.1 L 32.0 26.2 L 25.3 32.9 L 23.0 35.9 L 18.9 43.8 L 17.0 49.4 L 15.9 55.7 L 15.9 65.0 L 16.7 69.9 L 17.8 73.3 L 20.0 73.3 L 20.4 73.6 L 24.5 73.6 L 24.9 73.3 L 25.6 73.3 L 25.6 72.5 L 24.9 71.0 L 23.8 67.3 L 23.0 63.5 L 22.6 59.1 L 23.0 51.6 L 24.1 46.7 L 25.6 42.3 L 28.6 36.3 L 32.4 31.1 L 38.0 25.4 L 40.9 23.2 L 48.0 19.1 L 54.0 16.9 Z',
};

// ── Infinity Ribbon Knot Paths (Gemini Selected Design 2) ──
const RIBBON_PATHS = {
  limeTop: 'M50 36C40 22 24 28 20 40C16 52 24 64 36 68L58 48C56 44 53 40 50 36Z',
  whiteBottom: 'M20 54C16 66 22 78 34 82C46 86 58 78 64 66L46 48C42 50 38 52 34 54L20 54Z',
  whiteTop: 'M80 36C90 22 106 28 110 40C114 52 106 64 94 68L72 48C74 44 77 40 80 36Z',
  mintBottom: 'M110 54C114 66 108 78 96 82C84 86 72 78 66 66L84 48C88 50 92 52 96 54L110 54Z',
  centerKnot: 'M65 42L76 56L65 72L54 56Z',
};

// ── Wordmark Paths: 10% Cursive Touch (Fair Medium 500 + Pay ExtraBold 800) ──
// 90% sleek modern fintech geometry + 10% cursive flow (organic arch on f/r, single-storey a, sweeping y)
const WORDMARK_PATHS = {
  fair:
    'M68.67 43 71.18 24.89H67.06L67.58 21.31H71.71L71.91 19.98Q72.29 17.49 73.5 15.84Q74.71 14.18 76.45 13.35Q78.2 12.51 80.16 12.51Q80.75 12.51 81.31 12.58Q81.87 12.64 82.27 12.72L82.02 16.04Q81.71 15.96 81.29 15.95Q80.87 15.93 80.7 15.93Q78.76 15.93 77.39 16.85Q76.01 17.78 75.67 20.15L75.51 21.31H80.65L80.13 24.89H75L72.48 43Z M89.46 43.48Q87.58 43.48 85.98 42.83Q84.39 42.17 83.43 40.86Q82.46 39.54 82.46 37.57Q82.46 35.67 83.42 34.2Q84.37 32.74 86.12 31.78Q87.87 30.83 90.25 30.46L98.48 29.13L98.16 32.3L90.89 33.52Q88.85 33.89 87.65 34.87Q86.44 35.86 86.44 37.36Q86.44 38.73 87.45 39.53Q88.46 40.32 90.13 40.32Q92.02 40.32 93.57 39.43Q95.13 38.53 96.16 37.02Q97.19 35.52 97.41 33.71L98.12 28.53Q98.33 27.09 97.74 26.14Q97.14 25.2 96.08 24.73Q95.02 24.26 93.78 24.26Q91.8 24.26 90.27 25.27Q88.73 26.27 87.87 27.82L84.74 25.94Q85.52 24.45 86.92 23.3Q88.31 22.15 90.14 21.49Q91.98 20.83 94.02 20.83Q96.47 20.83 98.37 21.83Q100.26 22.83 101.26 24.59Q102.26 26.36 101.92 28.69L99.92 43H96.21L96.78 38.88L97.57 39.24Q96.75 40.54 95.5 41.5Q94.25 42.46 92.72 42.97Q91.18 43.48 89.46 43.48Z M105.73 43 108.76 21.31H112.58L109.55 43ZM109.26 17.83 109.92 12.99H113.74L113.07 17.83Z M115.36 43 118.39 21.31H122.1L121.56 25.29L121.18 24.7Q122.21 22.86 123.92 21.95Q125.62 21.04 127.85 21.04H129.2L128.69 24.61H126.8Q124.49 24.61 122.91 26.08Q121.33 27.55 120.9 30.47L119.17 43Z',
  pay:
    'M127.63 51.06 131.82 21.01H137.5L136.98 25.2L135.81 23.91Q137.02 22.26 138.93 21.39Q140.84 20.52 143.18 20.52Q146.24 20.52 148.62 21.95Q150.99 23.38 152.38 25.82Q153.77 28.26 153.77 31.32Q153.77 33.82 152.85 36.03Q151.92 38.25 150.29 39.92Q148.66 41.59 146.5 42.54Q144.35 43.48 141.85 43.48Q139.39 43.48 137.4 42.62Q135.41 41.75 134.28 40.14L135.61 38.97L133.96 51.06ZM141.21 38.05Q143.06 38.05 144.47 37.16Q145.88 36.27 146.68 34.74Q147.49 33.21 147.49 31.32Q147.49 29.75 146.84 28.54Q146.2 27.33 145.05 26.65Q143.9 25.96 142.33 25.96Q140.52 25.96 139.13 26.87Q137.74 27.77 136.98 29.31Q136.21 30.84 136.21 32.73Q136.21 34.3 136.84 35.51Q137.46 36.72 138.59 37.38Q139.72 38.05 141.21 38.05Z M163.12 43.48Q160.9 43.48 159.25 42.8Q157.6 42.11 156.69 40.76Q155.79 39.42 155.79 37.48Q155.79 35.31 156.89 33.8Q158 32.29 159.91 31.36Q161.83 30.43 164 30.07L171.17 28.98L170.73 33.41L165.09 34.46Q163.84 34.7 162.94 35.33Q162.03 35.95 162.03 37.12Q162.03 38.13 162.75 38.59Q163.48 39.05 164.61 39.05Q166.1 39.05 167.25 38.37Q168.39 37.68 169.14 36.56Q169.88 35.43 170.04 34.1L170.81 28.5Q170.93 27.57 170.49 26.93Q170.04 26.28 169.24 25.92Q168.43 25.56 167.47 25.56Q165.73 25.56 164.37 26.51Q163 27.45 162.31 28.9L157.64 26.37Q158.48 24.51 160.02 23.22Q161.55 21.93 163.56 21.23Q165.57 20.52 167.83 20.52Q170.61 20.52 172.76 21.57Q174.92 22.62 176.07 24.47Q177.21 26.32 176.85 28.78L174.88 43H169.2L169.68 39.46L171.29 39.33Q170.17 40.78 168.92 41.71Q167.67 42.64 166.24 43.06Q164.81 43.48 163.12 43.48Z M181.68 51.94Q180.6 51.94 179.71 51.74Q178.83 51.54 178.18 51.18L178.54 46.34Q179.11 46.5 179.83 46.6Q180.56 46.71 181.08 46.71Q182.21 46.71 182.99 46.26Q183.78 45.82 184.34 45.13Q184.91 44.45 185.35 43.77L187.36 40.5L186.8 45.54L180.6 21.01H186.8L190.75 38.45H188.29L197.15 21.01H203.96L191.11 45.22Q189.9 47.51 188.45 49Q187 50.49 185.31 51.22Q183.62 51.94 181.68 51.94Z',
};

type Props = {
  /** Full wordmark width; height scales from viewBox 240×64 */
  width?: number;
  /** Mark-only (Circular Cash Orbit coin) */
  markOnly?: boolean;
  /** Logo variant: 'orbit' (default - Cash Orbit coin) | 'ribbon' (Infinity Knot FP) */
  variant?: 'orbit' | 'ribbon';
  style?: StyleProp<ViewStyle>;
};

/**
 * Fairpay Brand Mark & Wordmark
 *
 * Designed from Gemini conceptualization:
 * - Circular Cash Orbit: Two sweeping banknotes (lime & contrast) forming an equilibrium S-curve coin
 * - 10% Cursive Touch: Modern Humanist Italic (Fair Medium 500 + Pay ExtraBold 800)
 */
export function FairpayLogo({ width = 148, markOnly = false, variant = 'orbit', style }: Props) {
  const c = useColors();
  const darkMode = useThemeStore((s) => s.darkMode);
  const limeColor = c.accent;
  const contrastColor = darkMode ? '#FFFFFF' : c.text;

  if (markOnly) {
    if (variant === 'ribbon') {
      return (
        <View style={[{ width, height: width }, style]}>
          <Svg width={width} height={width} viewBox="0 0 130 110" fill="none">
            <Path d={RIBBON_PATHS.limeTop} fill={limeColor} />
            <Path d={RIBBON_PATHS.whiteBottom} fill={contrastColor} />
            <Path d={RIBBON_PATHS.whiteTop} fill={contrastColor} />
            <Path d={RIBBON_PATHS.mintBottom} fill="#9DF56C" />
            <Path d={RIBBON_PATHS.centerKnot} fill="#72E255" />
          </Svg>
        </View>
      );
    }

    return (
      <View style={[{ width, height: width }, style]}>
        <Svg width={width} height={width} viewBox="0 0 120 120" fill="none">
          <Path d={ORBIT_PATHS.limeBanknote} fill={limeColor} />
          <Path d={ORBIT_PATHS.limeArc} fill={limeColor} />
          <Path d={ORBIT_PATHS.whiteBanknote} fill={contrastColor} />
          <Path d={ORBIT_PATHS.whiteArc} fill={contrastColor} />
        </Svg>
      </View>
    );
  }

  const height = (width * 64) / 240;

  return (
    <View style={[{ width, height }, style]}>
      <Svg width={width} height={height} viewBox="0 0 240 64" fill="none">
        {variant === 'ribbon' ? (
          <G transform="translate(6, 6) scale(0.47)">
            <Path d={RIBBON_PATHS.limeTop} fill={limeColor} />
            <Path d={RIBBON_PATHS.whiteBottom} fill={contrastColor} />
            <Path d={RIBBON_PATHS.whiteTop} fill={contrastColor} />
            <Path d={RIBBON_PATHS.mintBottom} fill="#9DF56C" />
            <Path d={RIBBON_PATHS.centerKnot} fill="#72E255" />
          </G>
        ) : (
          <G transform="translate(6, 6) scale(0.433)">
            <Path d={ORBIT_PATHS.limeBanknote} fill={limeColor} />
            <Path d={ORBIT_PATHS.limeArc} fill={limeColor} />
            <Path d={ORBIT_PATHS.whiteBanknote} fill={contrastColor} />
            <Path d={ORBIT_PATHS.whiteArc} fill={contrastColor} />
          </G>
        )}

        {/* Wordmark: 10% Cursive Touch (Modern Humanist Italic) */}
        <Path d={WORDMARK_PATHS.fair} fill={contrastColor} />
        <Path d={WORDMARK_PATHS.pay} fill={limeColor} />
      </Svg>
    </View>
  );
}

/** Compact Cash Orbit mark for profile avatars / badge spots */
export function FairpayMark({
  size = 36,
  variant = 'orbit',
  style,
}: {
  size?: number;
  variant?: 'orbit' | 'ribbon';
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const darkMode = useThemeStore((s) => s.darkMode);
  const limeColor = c.accent;
  const contrastColor = darkMode ? '#FFFFFF' : c.text;

  return (
    <View
      style={[
        styles.markWrap,
        { width: size, height: size, borderRadius: size * 0.28, backgroundColor: c.fill },
        style,
      ]}
    >
      {variant === 'ribbon' ? (
        <Svg width={size * 0.72} height={size * 0.72} viewBox="0 0 130 110" fill="none">
          <Path d={RIBBON_PATHS.limeTop} fill={limeColor} />
          <Path d={RIBBON_PATHS.whiteBottom} fill={contrastColor} />
          <Path d={RIBBON_PATHS.whiteTop} fill={contrastColor} />
          <Path d={RIBBON_PATHS.mintBottom} fill="#9DF56C" />
          <Path d={RIBBON_PATHS.centerKnot} fill="#72E255" />
        </Svg>
      ) : (
        <Svg width={size * 0.72} height={size * 0.72} viewBox="0 0 120 120" fill="none">
          <Path d={ORBIT_PATHS.limeBanknote} fill={limeColor} />
          <Path d={ORBIT_PATHS.limeArc} fill={limeColor} />
          <Path d={ORBIT_PATHS.whiteBanknote} fill={contrastColor} />
          <Path d={ORBIT_PATHS.whiteArc} fill={contrastColor} />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  markWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
