import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';
import { theme as sheet } from './tokens';

/**
 * The look of the example. The colours and the scales for type, spacing
 * and radius come from the token sheet (`design.resolver.json`, exported
 * to `tokens.ts`): change them there.
 * `DESIGN.md` says what each colour is for.
 */
type Light = (typeof sheet)['light'];
type Sheet = {
  [K in keyof Light]: Light[K] extends string ? string : Light[K];
};

const colours = (tokens: Sheet, dark: boolean) => ({
  dark,
  ground: tokens['color.ground'],
  surface1: tokens['color.surface.1'],
  surface2: tokens['color.surface.2'],
  ink: tokens['color.ink'],
  ink2: tokens['color.ink.2'],
  line: tokens['color.line'],
  /** The one colour of the app. It fills one object on each screen. */
  accent: tokens['color.accent'],
  accentDeep: tokens['color.accent.deep'],
  onAccent: tokens['color.on-accent'],
  onAccentDeep: tokens['color.on-accent-deep'],
  /** Text on an ink pill and on the result console. */
  onInk: tokens['color.on-ink'],
  onInk2: tokens['color.on-ink.2'],
  onInkDanger: tokens['color.on-ink.danger'],
  danger: tokens['color.danger'],
  /** The white border of a key tag, the same in both appearances. */
  sticker: tokens['color.sticker'],
  /** Under a thing that floats: a key tag, the result console. */
  shadow: tokens['color.shadow'],
  /** Pale fills for key tags. Never text. */
  tints: [
    tokens['color.tint.1'],
    tokens['color.tint.2'],
    tokens['color.tint.3'],
    tokens['color.tint.4'],
    tokens['color.tint.5'],
  ],
});

const light = colours(sheet.light, false);
const dark = colours(sheet.dark, true);

export type Theme = typeof light;

export const useTheme = (): Theme =>
  useColorScheme() === 'dark' ? dark : light;

const tokens = sheet.light;

export const type = {
  small: tokens['size.type.small'],
  body: tokens['size.type.body'],
  lead: tokens['size.type.lead'],
  /** Section titles and the words that carry a screen. */
  display1: tokens['size.type.display.1'],
  /** The one number or word of a focal object. */
  display2: tokens['size.type.display.2'],
};

export const space = {
  xs: tokens['size.space.xs'],
  sm: tokens['size.space.sm'],
  md: tokens['size.space.md'],
  lg: tokens['size.space.lg'],
  xl: tokens['size.space.xl'],
  xxl: tokens['size.space.2xl'],
};

export const radius = {
  pill: tokens['size.radius.pill'],
  hero: tokens['size.radius.hero'],
  tile: tokens['size.radius.tile'],
  row: tokens['size.radius.row'],
  small: tokens['size.radius.small'],
};

export const motion = {
  press: tokens['motion.duration.press'],
  settle: tokens['motion.duration.settle'],
  move: tokens['motion.duration.move'],
};

/**
 * A face of the sheet, as React Native names it. `system-ui` is the
 * platform's own face, which a Text uses when no family is set.
 */
const family = (face: string) =>
  face === 'ui-monospace'
    ? Platform.select({ ios: 'Menlo', default: 'monospace' })
    : undefined;

/** The system monospace face, for every call name and every value. */
export const mono = family(tokens['font.mono']);

/** Heavy system type with tight tracking, for titles and counts. */
export const display = (size: number) => ({
  fontFamily: family(tokens['font.display']),
  fontSize: size,
  lineHeight: Math.round(size * 1.04),
  fontWeight: '800' as const,
  letterSpacing: size >= 40 ? -size * 0.045 : -size * 0.02,
});

/**
 * True when the system asks for less motion. It is also true until the
 * system has answered, so nothing moves before the answer is known.
 */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced
    );
    return () => subscription.remove();
  }, []);
  return reduced;
}
