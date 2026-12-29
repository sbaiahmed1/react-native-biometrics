import { useEffect, useRef, useState } from 'react';
import {
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createKeys,
  deleteKeys,
  isSensorAvailable,
  signWithOptions,
  simplePrompt,
  validateSignature,
} from '@sbaiahmed1/react-native-biometrics';
import { Sensor } from './Mark';
import { display, mono, space, type, useTheme } from './theme';

/**
 * A sequence that plays by itself on a fixed clock, for recording the promo
 * film. Each step calls the library for real and shows what came back.
 *
 * A step that shows a system prompt keeps its result back until a fixed
 * time, so two recordings stay in step even when the prompt is answered a
 * little sooner on one device than on the other.
 */

const PAYLOAD = 'transfer:42.00:EUR';

type Step = {
  call: string;
  at: number;
  /** When the result may show, in seconds from the start. */
  reveal: number;
  run: () => Promise<Result>;
};

type Result = { ok: boolean; title: string; detail?: string };

/** What one playing of the showreel keeps from step to step. */
type Take = {
  /** An alias of its own, so no key of the user is ever replaced. */
  key: string;
  /**
   * Whether the first step found biometrics this reel can use. Undefined
   * when that step failed.
   */
  ready?: boolean;
  /**
   * True on an Android device that has weak biometrics only. The library
   * falls back to them and still answers "available", but the prompt and
   * the key of this reel need strong ones.
   */
  weak?: boolean;
  /**
   * The making of this run's key, once it has started. The key is deleted
   * only after this resolves, so a key the run did not make is left alone.
   */
  creating?: Promise<unknown>;
  signature: string;
};

const shorten = (value = '', size = 22) =>
  value.length > size ? `${value.slice(0, size)}…` : value;

const biometryName = (biometry?: string) => {
  if (biometry === 'FaceID') return 'Face ID';
  if (biometry === 'TouchID') return 'Touch ID';
  if (biometry === 'OpticID') return 'Optic ID';
  // Android does not say whether the sensor reads a finger or a face.
  return 'Biometrics';
};

const codeOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : String(error);

/** The steps, with the second each one starts at and shows its result at. */
const stepsOf = (take: Take): Step[] => [
  {
    call: 'isSensorAvailable()',
    at: 0,
    reveal: 0.9,
    run: async () => {
      const info = await isSensorAvailable();
      take.weak =
        Platform.OS === 'android' &&
        info.available &&
        info.biometricStrength === 'weak';
      take.ready = info.available && !take.weak;
      if (take.weak) {
        return {
          ok: false,
          title: 'Weak only',
          detail: 'strong biometrics needed',
        };
      }
      return {
        ok: info.available,
        title: info.available
          ? `${biometryName(info.biometryType)} ready`
          : 'Unavailable',
        detail: info.available ? 'available: true' : info.error,
      };
    },
  },
  {
    call: 'simplePrompt()',
    at: 2.8,
    reveal: 6.6,
    run: async () => {
      // Without a sensor, Android would ask for the screen lock here.
      if (!take.ready) {
        return {
          ok: false,
          // A check that failed found nothing, which is not "unavailable".
          title: take.weak
            ? 'Skipped'
            : take.ready === false
              ? 'Unavailable'
              : 'Sensor not read',
          detail: 'prompt skipped',
        };
      }
      try {
        const result = await simplePrompt('Confirm it’s you');
        return {
          ok: result.success,
          title: result.success ? 'Authenticated' : 'Cancelled',
          detail: result.success ? 'success: true' : result.errorCode,
        };
      } catch (error) {
        // A cancelled prompt rejects, and so does a lockout or another
        // failure. Only the first one is "Cancelled".
        const code = codeOf(error);
        return {
          ok: false,
          title: code.includes('CANCEL') ? 'Cancelled' : 'Not authenticated',
          detail: code,
        };
      }
    },
  },
  {
    call: 'createKeys()',
    at: 8.8,
    reveal: 9.8,
    run: async () => {
      // The key asks for strong biometrics, so no key is made without them.
      if (take.weak) {
        return { ok: false, title: 'Skipped', detail: 'no key made' };
      }
      // failIfExists: the alias is new, and nothing may be replaced.
      const creating = createKeys(take.key, 'ec256', undefined, false, true);
      take.creating = creating;
      const { publicKey } = await creating;
      return {
        ok: Boolean(publicKey),
        title: 'Key pair created',
        detail: shorten(publicKey),
      };
    },
  },
  {
    call: 'signWithOptions()',
    at: 11.6,
    reveal: 15.4,
    run: async () => {
      if (take.weak) {
        return { ok: false, title: 'Skipped', detail: 'no key to sign with' };
      }
      const result = await signWithOptions({
        keyAlias: take.key,
        data: PAYLOAD,
        promptTitle: 'Approve transfer',
        promptSubtitle: '42.00 EUR',
      });
      take.signature = result.signature ?? '';
      return {
        ok: result.success,
        title: result.success ? 'Signed' : 'Not signed',
        detail: result.success ? shorten(take.signature) : result.errorCode,
      };
    },
  },
  {
    call: 'validateSignature()',
    at: 17.2,
    reveal: 17.9,
    run: async () => {
      // Without a signature there is nothing to check, and an empty one
      // is not an invalid one.
      if (!take.signature) {
        return { ok: false, title: 'Nothing to check', detail: 'not signed' };
      }
      const { valid, error } = await validateSignature(
        take.key,
        PAYLOAD,
        take.signature
      );
      return {
        ok: valid,
        title: valid ? 'Signature valid' : error ? 'Not verified' : 'Invalid',
        detail: error ?? 'valid: ' + String(valid),
      };
    },
  },
];

const END = 20.5;

export default function Showreel({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const started = useRef(Date.now());
  const take = useRef<Take>({
    key: `showreel-${Date.now()}`,
    signature: '',
  }).current;
  const steps = useRef(stepsOf(take)).current;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const elapsed = () => (Date.now() - started.current) / 1000;
    // The steps follow one clock, and a step can't show its result before
    // its call answers. A prompt that is answered late puts the reel behind
    // its plan. The rest of the plan then moves back by as much, so that
    // every later step still stays on screen for its own time.
    let behind = 0;
    const wait = (until: number) =>
      new Promise((done) =>
        timers.push(
          setTimeout(done, Math.max(0, until + behind - elapsed()) * 1000)
        )
      );
    let live = true;

    (async () => {
      for (const [at, step] of steps.entries()) {
        await wait(step.at);
        if (!live) return;
        setIndex(at);
        setResult(null);
        const outcome = await step.run().catch((error) => ({
          ok: false,
          title: 'Error',
          detail: codeOf(error),
        }));
        behind = Math.max(behind, elapsed() - step.reveal);
        await wait(step.reveal);
        if (!live) return;
        setResult(outcome);
      }
      await wait(END);
      if (live) onDone();
    })();

    return () => {
      live = false;
      timers.forEach(clearTimeout);
      // The key of this run goes with it, also when the run is left while
      // the key is still being made, and when the making failed after the
      // key was stored. Only KEY_ALREADY_EXISTS means the key under the
      // alias is not this run's, and then it is left alone.
      take.creating
        ?.then(
          () => true,
          (error: unknown) => codeOf(error) !== 'KEY_ALREADY_EXISTS'
        )
        .then((mine) => (mine ? deleteKeys(take.key) : undefined))
        .catch(() => undefined);
    };
  }, [onDone, steps, take]);

  const step = steps[index]!;

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: theme.ground, paddingTop: insets.top + space.xl },
      ]}
    >
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
      <View
        style={styles.progress}
        accessibilityLabel={`Step ${index + 1} of ${steps.length}`}
      >
        {steps.map((item, at) => (
          <View
            key={item.call}
            style={[
              styles.bar,
              { backgroundColor: at <= index ? theme.ink : theme.surface2 },
            ]}
          />
        ))}
      </View>

      <Text
        style={[styles.call, { color: theme.ink }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {step.call}
      </Text>

      <View style={styles.stage}>
        <Sensor
          size={Math.min(width * 0.62, 260)}
          scanning={!result}
          label={result ? result.title : 'Waiting'}
        />
      </View>

      <Text
        style={[
          display(type.display1),
          styles.verdict,
          {
            color: result ? (result.ok ? theme.ink : theme.danger) : theme.ink2,
          },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {result ? result.title : 'Waiting'}
      </Text>
      <Text style={[styles.detail, { color: theme.ink2 }]} numberOfLines={1}>
        {result?.detail ?? ' '}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 28 },
  progress: { flexDirection: 'row', gap: space.sm },
  bar: { flex: 1, height: 6, borderRadius: 3 },
  call: {
    fontFamily: mono,
    fontSize: 26,
    fontWeight: '700',
    marginTop: space.xl,
  },
  stage: { alignItems: 'center', marginTop: 56, marginBottom: 48 },
  verdict: { textAlign: 'center' },
  detail: {
    fontFamily: mono,
    fontSize: type.lead,
    textAlign: 'center',
    marginTop: space.md,
  },
});
