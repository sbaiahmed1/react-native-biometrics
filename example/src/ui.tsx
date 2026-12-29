import {
  Children,
  Fragment,
  isValidElement,
  useRef,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useResults } from './results';
import {
  display,
  mono,
  motion,
  radius,
  space,
  type,
  useReducedMotion,
  useTheme,
} from './theme';

/** The room the closed result console takes at the bottom of a section. */
const CONSOLE_ROOM = 132;

/** One section of the app: it scrolls under the titles. */
export function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { consoleHeight } = useResults();
  // The console grows when its fields are open. The section keeps enough
  // room under its last row to scroll clear of it.
  const room = Math.max(CONSOLE_ROOM, consoleHeight + space.xxl);
  return (
    <ScrollView
      contentContainerStyle={[
        styles.page,
        { paddingBottom: insets.bottom + room },
      ]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

/**
 * A sentence at display size. The facts are in ink and the words around
 * them are quiet, so the eye reads the facts first.
 */
export function Sentence({
  parts,
  size = 30,
}: {
  parts: (string | { fact: string; danger?: boolean })[];
  size?: number;
}) {
  const theme = useTheme();
  return (
    <Text
      style={[display(size), styles.sentence, { color: theme.ink2 }]}
      accessibilityRole="text"
    >
      {parts.map((part, index) =>
        typeof part === 'string' ? (
          part
        ) : (
          <Text
            key={index}
            style={{ color: part.danger ? theme.danger : theme.ink }}
          >
            {part.fact}
          </Text>
        )
      )}
    </Text>
  );
}

/** The rows of a group, with the rows inside a fragment counted one by one. */
const flatten = (children: ReactNode): ReactNode[] =>
  Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? flatten(child.props.children)
      : [child]
  );

/** A heading, a block of rows on one surface, and a note under it. */
export function Group({
  title,
  note,
  children,
}: {
  title?: string;
  note?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const rows = flatten(children);
  return (
    <View style={styles.group}>
      {title ? (
        <Text
          style={[display(22), styles.groupTitle, { color: theme.ink }]}
          accessibilityRole="header"
        >
          {title}
        </Text>
      ) : null}
      <View style={[styles.block, { backgroundColor: theme.surface1 }]}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? (
              <View
                style={[styles.hairline, { backgroundColor: theme.line }]}
              />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
      {note ? (
        <Text style={[styles.note, { color: theme.ink2 }]}>{note}</Text>
      ) : null}
    </View>
  );
}

/**
 * A row that calls the library. `api` names the call: it shows under the
 * title in monospace, and it is how the row knows it is the one running.
 */
export function Row({
  title,
  api,
  onPress,
  danger,
}: {
  title: string;
  api: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const theme = useTheme();
  const { busy } = useResults();
  const running = busy === api;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy !== null}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={api}
      accessibilityState={{ busy: running, disabled: busy !== null }}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: theme.surface2 },
        busy !== null && !running && styles.dimmed,
      ]}
    >
      <View style={styles.rowText}>
        <Text
          style={[
            styles.rowTitle,
            { color: danger ? theme.danger : theme.ink },
          ]}
        >
          {title}
        </Text>
        <Text style={[styles.api, { color: theme.ink2 }]} numberOfLines={1}>
          {api}
        </Text>
      </View>
      {running ? <ActivityIndicator color={theme.ink} /> : null}
    </Pressable>
  );
}

/** A label and a value that the screen read from the library. */
export function Fact({
  label,
  value,
  code,
  field,
  danger,
}: {
  label: string;
  value: string;
  /** Sets the value in monospace, for an alias or a version. */
  code?: boolean;
  /** Sets the label in monospace, for the name of a field of a result. */
  field?: boolean;
  danger?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <Text
        style={[
          styles.factLabel,
          field && styles.factCode,
          { color: theme.ink2 },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.factValue,
          code && styles.factCode,
          { color: danger ? theme.danger : theme.ink },
        ]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

export function SwitchRow({
  title,
  api,
  value,
  onValueChange,
}: {
  title: string;
  api: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  const { busy } = useResults();
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: theme.ink }]}>{title}</Text>
        <Text style={[styles.api, { color: theme.ink2 }]} numberOfLines={1}>
          {api}
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={busy !== null}
        accessibilityLabel={title}
        trackColor={{ true: theme.ink, false: theme.surface2 }}
        thumbColor={value ? theme.ground : theme.sticker}
        ios_backgroundColor={theme.surface2}
      />
    </View>
  );
}

/** Two to four choices side by side. The chosen one is an ink pill. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** What is being chosen, for a screen reader. */
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  // A call that is running keeps the choice it started with.
  const { busy } = useResults();
  return (
    <View
      style={[styles.choices, { backgroundColor: theme.surface1 }]}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={busy !== null}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected, disabled: busy !== null }}
            style={[styles.choice, selected && { backgroundColor: theme.ink }]}
          >
            <Text
              style={[
                styles.choiceText,
                { color: selected ? theme.onInk : theme.ink2 },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}) {
  const theme = useTheme();
  // A call that is running keeps the text it started with.
  const { busy } = useResults();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: theme.ink2 }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={busy === null}
        placeholder={placeholder}
        placeholderTextColor={theme.ink2}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        selectionColor={theme.ink}
        style={[styles.input, { color: theme.ink }]}
      />
    </View>
  );
}

/**
 * The primary action of a screen: a pill that says what happens. `on`
 * tells which surface it sits on, so the pill and its label keep their
 * contrast: ink on the ground, the ground colour on the accent.
 */
export function Pill({
  title,
  onPress,
  on = 'ground',
  running,
  disabled,
}: {
  title: string;
  onPress: () => void;
  on?: 'ground' | 'accent';
  running?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const fill = on === 'accent' ? theme.ground : theme.ink;
  const label = on === 'accent' ? theme.ink : theme.onInk;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy: running, disabled }}
      // With reduced motion the press dims the pill and does not move it.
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
      <Animated.View
        style={[
          styles.pill,
          { backgroundColor: fill, transform: [{ scale }] },
          disabled && !running && styles.dimmed,
        ]}
      >
        {running ? (
          <ActivityIndicator color={label} />
        ) : (
          <Text style={[styles.pillText, { color: label }]} numberOfLines={1}>
            {title}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

/**
 * The focal card of a screen, filled with the accent. Its text is ink in
 * both appearances, so the card looks the same by day and by night.
 */
export function Card({
  label,
  chip,
  word,
  caption,
  children,
}: {
  /** A short line in monospace at the top, such as a key alias. */
  label: string;
  /** A state in one or two words, on a small label. */
  chip?: string;
  /** The one word or number that carries the card. */
  word: string;
  caption: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.accent }]}>
      <View style={styles.cardTop}>
        <Text
          style={[styles.cardLabel, { color: theme.onAccent }]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {chip ? (
          <View style={[styles.chip, { backgroundColor: theme.accentDeep }]}>
            <Text style={[styles.chipText, { color: theme.onAccentDeep }]}>
              {chip}
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        style={[display(type.display2), { color: theme.onAccent }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {word}
      </Text>
      <Text style={[styles.cardCaption, { color: theme.onAccent }]}>
        {caption}
      </Text>
      {children}
    </View>
  );
}

/** How far each key tag is turned, in degrees. */
const TILTS = [-5, 4, -3, 6, -4];

/**
 * A key as a tag: a pale tile with a white border, turned a few degrees,
 * with the alias under it. It gives every key on the device a face.
 */
export function KeyTag({ alias, index }: { alias: string; index: number }) {
  const theme = useTheme();
  return (
    <View style={styles.tag} accessible accessibilityLabel={`Key ${alias}`}>
      <View
        style={[
          styles.tagTile,
          {
            backgroundColor: theme.tints[index % theme.tints.length],
            borderColor: theme.sticker,
            shadowColor: theme.shadow,
            transform: [{ rotate: `${TILTS[index % TILTS.length]}deg` }],
          },
        ]}
      >
        <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
          <Path
            d="M11.5 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm0 0h9m-3 0v3m3-3v2"
            stroke={theme.onAccent}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <Text
        style={[styles.tagAlias, { color: theme.ink2 }]}
        numberOfLines={1}
        ellipsizeMode="middle"
      >
        {alias}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl - 4, paddingTop: space.sm },
  sentence: { marginTop: space.xl },
  group: { marginTop: space.xxl + 4 },
  groupTitle: { marginBottom: space.md, marginLeft: 2 },
  block: { borderRadius: radius.row, overflow: 'hidden' },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: 20 },
  note: {
    fontSize: type.small,
    lineHeight: 18,
    marginTop: space.sm + 2,
    marginHorizontal: 4,
  },
  row: {
    minHeight: 64,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  dimmed: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: type.lead, fontWeight: '600' },
  api: { fontFamily: mono, fontSize: type.small, marginTop: 3 },
  fact: {
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  factLabel: { flex: 1, fontSize: type.body },
  factValue: {
    fontSize: type.body,
    fontWeight: '600',
    maxWidth: '62%',
    textAlign: 'right',
  },
  factCode: { fontFamily: mono, fontWeight: '400' },
  choices: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: 4,
  },
  choice: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceText: { fontSize: type.body, fontWeight: '600' },
  field: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
  fieldLabel: { fontSize: type.small },
  input: { fontFamily: mono, fontSize: type.lead, minHeight: 44 },
  pill: {
    height: 60,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: { fontSize: type.lead, fontWeight: '600' },
  card: {
    borderRadius: radius.hero,
    padding: space.xl,
    marginTop: space.md,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 30,
    marginBottom: space.xxl + 8,
  },
  cardLabel: { flex: 1, fontFamily: mono, fontSize: type.body },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    transform: [{ rotate: '-3deg' }],
  },
  chipText: { fontSize: type.small, fontWeight: '700' },
  cardCaption: {
    fontSize: type.body,
    lineHeight: 21,
    marginTop: space.sm,
    marginBottom: space.xl,
  },
  tag: { width: 104, alignItems: 'center', gap: space.sm + 2 },
  tagTile: {
    width: 56,
    height: 56,
    borderRadius: 16,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  tagAlias: { fontFamily: mono, fontSize: 11, maxWidth: 104 },
});
