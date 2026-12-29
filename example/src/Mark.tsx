import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { motion, useReducedMotion, useTheme } from './theme';

/**
 * The fingerprint mark of the docs site, ridge by ridge from the centre
 * outward. `length` is the length of the path, which the scan needs.
 */
const RIDGES = [
  { d: 'M16 16v.2c0 4.4-.9 8.6-2.6 12.3', length: 12.87 },
  { d: 'M13 16a3 3 0 0 1 6 0c0 4-.8 7.8-2.3 11.2', length: 20.94 },
  { d: 'M9 16a7 7 0 0 1 14 0c0 3.4-.6 6.7-1.9 9.8', length: 32.04 },
  { d: 'M9.4 21.5c-.3 1.9-.8 3.8-1.5 5.5', length: 5.71 },
  {
    d: 'M5.6 10.6A11.5 11.5 0 0 1 16 4.5a11.5 11.5 0 0 1 10.4 6.1',
    length: 25.38,
  },
];

/** When each ridge starts and ends within one sweep, from 0 to 1. */
const WINDOWS = [
  [0, 0.4],
  [0.12, 0.62],
  [0.28, 0.82],
  [0.4, 0.7],
  [0.5, 1],
] as const;

const SWEEP = 1100;
const REST = 260;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * The mark. While `scanning` is true the ridges draw from the centre
 * outward again and again, the way a sensor reads a finger. They also draw
 * once when the mark first shows. With reduced motion it stays still.
 */
export function Mark({
  size,
  color,
  track,
  scanning = false,
}: {
  size: number;
  color: string;
  /** The colour of the ridges before the scan reaches them. */
  track: string;
  scanning?: boolean;
}) {
  const reduced = useReducedMotion();
  const sweep = useRef(new Animated.Value(1)).current;
  const shown = useRef(false);

  useEffect(() => {
    if (reduced) {
      sweep.setValue(1);
      return;
    }
    const once = Animated.timing(sweep, {
      toValue: 1,
      duration: SWEEP,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    if (scanning) {
      shown.current = true;
      sweep.setValue(0);
      const loop = Animated.loop(
        Animated.sequence([once, Animated.delay(REST)])
      );
      loop.start();
      // When the scan ends, the mark is whole and still.
      return () => {
        loop.stop();
        sweep.setValue(1);
      };
    }
    if (shown.current) return;
    // The first time the mark shows, it draws once.
    shown.current = true;
    sweep.setValue(0);
    once.start();
    return () => {
      once.stop();
      sweep.setValue(1);
    };
  }, [scanning, reduced, sweep]);

  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {RIDGES.map((ridge) => (
        <Path
          key={ridge.d}
          d={ridge.d}
          stroke={track}
          strokeWidth={2}
          strokeLinecap="round"
        />
      ))}
      {RIDGES.map((ridge, index) => (
        <AnimatedPath
          key={ridge.d}
          d={ridge.d}
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={[ridge.length, ridge.length]}
          strokeDashoffset={sweep.interpolate({
            inputRange: [...WINDOWS[index]!],
            outputRange: [ridge.length, 0],
            extrapolate: 'clamp',
          })}
        />
      ))}
    </Svg>
  );
}

/**
 * The sensor: the mark in ink on a disc of the accent. It is the one object
 * in the accent on its screen, and pressing it runs the screen's main call.
 */
export function Sensor({
  size,
  scanning,
  onPress,
  label,
  disabled,
}: {
  size: number;
  scanning: boolean;
  onPress?: () => void;
  /** What pressing does, for a screen reader. */
  label: string;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const disc = (
    <Animated.View
      style={[
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.accent,
          transform: [{ scale }],
        },
      ]}
    >
      <Mark
        size={size * 0.66}
        color={theme.onAccent}
        track={theme.accentDeep}
        scanning={scanning}
      />
    </Animated.View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label}>
        {disc}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: scanning, disabled }}
      // With reduced motion the press dims the disc and does not move it.
      style={({ pressed }) => (reduced && pressed ? styles.pressed : null)}
      onPressIn={() => {
        if (reduced) return;
        Animated.timing(scale, {
          toValue: 0.96,
          duration: motion.press,
          useNativeDriver: true,
        }).start();
      }}
      onPressOut={() => {
        if (reduced) return;
        Animated.spring(scale, {
          toValue: 1,
          stiffness: 260,
          damping: 18,
          mass: 1,
          useNativeDriver: true,
        }).start();
      }}
    >
      {disc}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
