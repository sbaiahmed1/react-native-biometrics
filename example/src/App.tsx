import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  Animated,
  LogBox,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Console } from './Console';
import { ResultsProvider } from './results';
import AuthScreen from './screens/AuthScreen';
import ChangesScreen from './screens/ChangesScreen';
import DebugScreen from './screens/DebugScreen';
import KeysScreen from './screens/KeysScreen';
import Showreel from './Showreel';
import { display, space, type, useTheme } from './theme';

// The library logs every failed call, and in development React Native shows
// each of those lines as a toast over the result console. The console
// already reports them, and the lines still reach the Metro terminal.
LogBox.ignoreLogs(['[RNBiometrics]']);

const SECTIONS = ['Authenticate', 'Keys', 'Changes', 'Debug'] as const;

const EDGE = space.xl - 4;
const GAP = 22;

export default function App() {
  return (
    <SafeAreaProvider>
      <ResultsProvider>
        <Main />
      </ResultsProvider>
    </SafeAreaProvider>
  );
}

/**
 * The four sections sit side by side and swipe sideways. Their titles are
 * the navigation: one row of words at display size that moves with the
 * swipe. The end of the title before the current one stays in view at the
 * left edge, and the title after it at the right edge, so both directions
 * show.
 */
function Main() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [section, setSection] = useState(0);
  const [showreel, setShowreel] = useState(false);
  // Counts the showreels that ended, so a section can read its state again.
  const [showreels, setShowreels] = useState(0);
  const [starts, setStarts] = useState<number[]>([]);
  const widths = useRef<number[]>([]);
  const pager = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const scroll = useRef(new Animated.Value(0)).current;

  const stopShowreel = useCallback(() => {
    setShowreel(false);
    setShowreels((count) => count + 1);
  }, []);

  // "Authenticate" has to fit a narrow phone on one line, also when the
  // system text size is larger than the default.
  const titleSize = Math.min(
    type.display1,
    (width - EDGE * 2) / 6.5 / fontScale
  );
  // How much of the row stays in view before the current title.
  const lead = Math.round(titleSize * fontScale * 1.25);

  // A page is as wide as the window. When the window changes its width,
  // the pager goes back to the page of the current section.
  const current = useRef(section);
  current.current = section;
  useEffect(() => {
    pager.current?.scrollTo({ x: current.current * width, animated: false });
  }, [width]);

  const measure = (index: number) => (event: LayoutChangeEvent) => {
    widths.current[index] = event.nativeEvent.layout.width;
    if (SECTIONS.every((_, at) => widths.current[at] !== undefined)) {
      let at = 0;
      const next = SECTIONS.map((_, position) => {
        const start = at;
        at += widths.current[position]! + GAP;
        return start;
      });
      setStarts((previous) =>
        previous.join() === next.join() ? previous : next
      );
    }
  };

  const go = (index: number) => {
    pager.current?.scrollTo({ x: index * width, animated: true });
    setSection(index);
  };

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setSection(Math.round(event.nativeEvent.contentOffset.x / width));

  const pages = SECTIONS.map((_, index) => index * width);
  // Every section stays mounted, so a listener keeps running on another one
  // and under the showreel.
  const screens = [
    <AuthScreen key="auth" />,
    <KeysScreen key="keys" refreshed={showreels} />,
    <ChangesScreen key="changes" />,
    <DebugScreen key="debug" onPlayShowreel={() => setShowreel(true)} />,
  ];

  return (
    <View style={[styles.root, { backgroundColor: theme.ground }]}>
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />

      <View
        style={styles.root}
        accessibilityElementsHidden={showreel}
        importantForAccessibility={showreel ? 'no-hide-descendants' : 'auto'}
      >
        <View
          style={[styles.titles, { paddingTop: insets.top + space.sm }]}
          accessibilityRole="tablist"
        >
          <Animated.View
            style={[
              styles.titleRow,
              starts.length === SECTIONS.length && {
                transform: [
                  {
                    translateX: scroll.interpolate({
                      inputRange: pages,
                      // From the second section on, the title sits a little
                      // further in, so the end of the one before it shows.
                      outputRange: starts.map(
                        (start, index) => (index === 0 ? 0 : lead) - start
                      ),
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              },
            ]}
          >
            {SECTIONS.map((title, index) => (
              <Pressable
                key={title}
                onPress={() => go(index)}
                onLayout={measure(index)}
                accessibilityRole="tab"
                accessibilityLabel={title}
                accessibilityState={{ selected: index === section }}
                hitSlop={8}
              >
                <Text style={[display(titleSize), { color: theme.ink2 }]}>
                  {title}
                </Text>
                {/* The same word in ink, which shows on its own section. */}
                <Animated.Text
                  style={[
                    display(titleSize),
                    styles.titleOn,
                    {
                      color: theme.ink,
                      opacity: scroll.interpolate({
                        inputRange: [
                          (index - 1) * width,
                          index * width,
                          (index + 1) * width,
                        ],
                        outputRange: [0, 1, 0],
                        extrapolate: 'clamp',
                      }),
                    },
                  ]}
                  importantForAccessibility="no"
                  accessibilityElementsHidden
                >
                  {title}
                </Animated.Text>
              </Pressable>
            ))}
          </Animated.View>
        </View>

        <Animated.ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { x: scroll } } }],
            { useNativeDriver: true }
          )}
          onMomentumScrollEnd={settle}
          style={styles.pager}
        >
          {screens.map((screen, index) => (
            <View
              key={SECTIONS[index]}
              style={{ width }}
              accessibilityElementsHidden={index !== section}
              importantForAccessibility={
                index === section ? 'auto' : 'no-hide-descendants'
              }
            >
              {screen}
            </View>
          ))}
        </Animated.ScrollView>

        <Console />
      </View>

      {showreel ? (
        <View style={StyleSheet.absoluteFill}>
          <Showreel onDone={stopShowreel} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  titles: { paddingBottom: space.sm, overflow: 'hidden' },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: GAP,
    paddingLeft: EDGE,
  },
  titleOn: {
    position: 'absolute',
    left: 0,
    top: 0,
    textDecorationLine: 'underline',
  },
  pager: { flex: 1 },
});
