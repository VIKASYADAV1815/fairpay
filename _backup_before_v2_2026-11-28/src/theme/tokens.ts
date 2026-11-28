/**
 * Fairpay design system
 * - Apple soft fills, no borders
 * - Accent neon: #b2ff24 (from logo.svg)
 * - Type: iOS SF Pro scale (Bold hierarchy)
 */
export const colors = {
  bg: '#FFFFFF',
  bgGrouped: '#F2F2F7',
  fill: '#F2F2F7',
  fillSecondary: '#E5E5EA',
  card: '#FFFFFF',
  text: '#000000',
  textSecondary: '#8E8E93',
  textTertiary: '#AEAEB2',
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

/** iOS Typography — Apple SF Pro hierarchy (Crisp headings, thin airy body) */
export const type = {
  largeTitle: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '600' as const, // Heading — crisp, confident
    letterSpacing: -0.6,
  },
  title1: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '600' as const,
    letterSpacing: -0.5,
  },
  title2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600' as const,
    letterSpacing: -0.4,
  },
  title3: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '500' as const,
    letterSpacing: -0.3,
  },
  headline: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '300' as const, // Thinner, airy, minimal
    letterSpacing: -0.15,
  },
  callout: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
    letterSpacing: -0.1,
  },
  subheadline: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '400' as const,
    letterSpacing: -0.15,
  },
  footnote: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '400' as const,
    letterSpacing: -0.05,
  },
  caption1: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '300' as const,
    letterSpacing: 0,
  },
  caption2: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500' as const,
    letterSpacing: 0.04,
  },
  hero: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '500' as const,
    letterSpacing: -1.2,
  },
  heroCents: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '300' as const,
    letterSpacing: -0.5,
  },
};
