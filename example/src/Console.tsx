import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResults } from './results';
import {
  mono,
  motion,
  radius,
  space,
  type,
  useReducedMotion,
  useTheme,
} from './theme';

/** Text for one value of a result: short, on a few lines at most. */
const show = (value: unknown): string => {
  if (value === null || value === undefined) return 'none';
  if (typeof value === 'string') return value || '""';
  if (Array.isArray(value)) {
    if (value.length === 0) return 'none';
    return value
      .map((item) =>
        typeof item === 'object' && item !== null
          ? ((item as { alias?: string }).alias ?? JSON.stringify(item))
          : String(item)
      )
      .join(', ');
  }
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

const fields = (data: unknown): [string, unknown][] => {
  if (data === null || data === undefined) return [];
  if (typeof data !== 'object' || Array.isArray(data)) return [['value', data]];
  return Object.entries(data as Record<string, unknown>).filter(
    ([, value]) => value !== undefined
  );
};

/**
 * The latest result, on an ink bar at the bottom of every section. It shows
 * the verdict and the call. Press it to read the fields that came back.
 * While a call runs, it names the call.
 */
export function Console() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { latest, busy, setConsoleHeight } = useResults();
  const [open, setOpen] = useState(false);
  const arrive = useRef(new Animated.Value(1)).current;

  // A new result closes the fields and slides in from below.
  useEffect(() => {
    setOpen(false);
    if (!latest) return;
    arrive.setValue(0);
    Animated.timing(arrive, {
      toValue: 1,
      duration: reduced ? motion.press : motion.move,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [latest, arrive, reduced]);

  if (!latest && !busy) return null;

  // While a call runs, the fields of the result before it would be read as
  // its own, so they stay hidden until it answers.
  const rows = latest && !busy ? fields(latest.data) : [];
  const verdict = busy ? 'Running' : (latest?.title ?? '');
  const api = busy ?? latest?.api ?? '';
  const failed = !busy && latest ? !latest.ok : false;

  return (
    <Animated.View
      onLayout={(event) => setConsoleHeight(event.nativeEvent.layout.height)}
      style={[
        styles.console,
        {
          bottom: insets.bottom + space.sm,
          backgroundColor: theme.ink,
          shadowColor: theme.shadow,
          opacity: arrive,
          transform: [
            {
              translateY: reduced
                ? 0
                : arrive.interpolate({
                    inputRange: [0, 1],
                    outputRange: [28, 0],
                  }),
            },
          ],
        },
      ]}
    >
      <Pressable
        onPress={() => setOpen((value) => !value)}
        disabled={rows.length === 0 || busy !== null}
        accessibilityRole="button"
        accessibilityLabel={`${verdict}. ${api}`}
        accessibilityHint={
          rows.length > 0
            ? open
              ? 'Hides the fields'
              : 'Shows the fields that came back'
            : undefined
        }
        accessibilityState={{
          // The fields are hidden while a call runs, so nothing is expanded.
          expanded: open && rows.length > 0,
          busy: busy !== null,
          disabled: rows.length === 0 || busy !== null,
        }}
        style={styles.head}
      >
        <View style={styles.headText}>
          <Text
            style={[
              styles.verdict,
              { color: failed ? theme.onInkDanger : theme.onInk },
            ]}
            numberOfLines={1}
          >
            {verdict}
          </Text>
          <Text style={[styles.api, { color: theme.onInk2 }]} numberOfLines={1}>
            {api}
          </Text>
        </View>
        {busy ? (
          <ActivityIndicator color={theme.onInk} />
        ) : rows.length > 0 ? (
          <Text style={[styles.toggle, { color: theme.onInk2 }]}>
            {open
              ? 'Hide'
              : `${rows.length} ${rows.length === 1 ? 'field' : 'fields'}`}
          </Text>
        ) : null}
      </Pressable>

      {open && rows.length > 0 ? (
        <ScrollView style={styles.body} nestedScrollEnabled>
          {rows.map(([key, value]) => (
            <View key={key} style={styles.field}>
              <Text style={[styles.key, { color: theme.onInk2 }]}>{key}</Text>
              <Text style={[styles.value, { color: theme.onInk }]} selectable>
                {show(value)}
              </Text>
            </View>
          ))}
          {latest ? (
            <View style={styles.field}>
              <Text style={[styles.key, { color: theme.onInk2 }]}>at</Text>
              <Text style={[styles.value, { color: theme.onInk }]}>
                {latest.at.toLocaleTimeString()}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  console: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    borderRadius: radius.tile,
    paddingHorizontal: 20,
    paddingVertical: 6,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  head: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  headText: { flex: 1 },
  verdict: { fontSize: type.lead, fontWeight: '700' },
  api: { fontFamily: mono, fontSize: type.small, marginTop: 3 },
  toggle: { fontSize: type.small, fontWeight: '600' },
  body: { maxHeight: 248, marginBottom: space.md },
  field: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: 5,
  },
  key: { fontFamily: mono, fontSize: type.small, width: 132 },
  value: { flex: 1, fontFamily: mono, fontSize: type.small },
});
