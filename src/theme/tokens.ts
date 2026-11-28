/**
 * Fairpay design system
 * - Apple soft fills, no borders
 * - Accent neon: #b2ff24 (from logo.svg)
 * - Type: system font, clear weight steps
 */
export const colors = {
  bg: '#FFFFFF',
  bgGrouped: '#F2F2F7',
  fill: '#F2F2F7',
  fillSecondary: '#E5E5EA',
  card: '#FFFFFF',
  text: '#000000',
  textSecondary: '#636366',
  textTertiary: '#8E8E93',
  /** Brand neon — matches src/logo.svg */
  accent: '#B2FF24',
  accentSoft: '#EEFFC8',
  accentInk: '#0A0A0A',
  green: '#34C759',
  black: '#000000',
  white: '#FFFFFF',
  separator: '#E5E5EA',
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 100,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** Type scale on the system font. Nothing lighter than 400: thin text is hard to read on Android. */
export const type = {
  largeTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700' as const,
    letterSpacing: -0.4,
  },
  title1: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  title2: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  title3: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600' as const,
    letterSpacing: -0.15,
  },
  headline: {
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: '600' as const,
    letterSpacing: -0.1,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  callout: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  subheadline: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500' as const,
    letterSpacing: 0,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  caption1: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  caption2: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600' as const,
    letterSpacing: 0.1,
  },
  hero: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: '700' as const,
    letterSpacing: -0.8,
  },
  heroCents: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '500' as const,
    letterSpacing: -0.2,
  },
};
