import { useEffect, useRef, useState } from 'react';
import {
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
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

const KEY = 'showreel-key';
const PAYLOAD = 'transfer:42.00:EUR';

type Step = {
  call: string;
  at: number;
  /** When the result may show, in seconds from the start. */
  reveal: number;
  run: () => Promise<Result>;
};

type Result = { ok: boolean; title: string; detail?: string };

const shorten = (value = '', size = 22) =>
  value.length > size ? `${value.slice(0, size)}…` : value;

const biometryName = (biometry?: string) => {
  if (biometry === 'FaceID') return 'Face ID';
  if (biometry === 'TouchID') return 'Touch ID';
  if (biometry === 'OpticID') return 'Optic ID';
  return Platform.OS === 'android' ? 'Fingerprint' : 'Biometrics';
};

let signature = '';

const STEPS: Step[] = [
  {
    call: 'isSensorAvailable()',
    at: 0,
    reveal: 0.9,
    run: async () => {
      const info = await isSensorAvailable();
      return {
        ok: info.available,
        title: info.available
          ? `${biometryName(info.biometryType)} ready`
          : 'No sensor',
        detail: info.available ? 'available: true' : info.error,
      };
    },
  },
  {
    call: 'simplePrompt()',
    at: 2.8,
    reveal: 6.6,
    run: async () => {
      const result = await simplePrompt('Confirm it’s you');
      return {
        ok: result.success,
        title: result.success ? 'Authenticated' : 'Cancelled',
        detail: result.success ? 'success: true' : result.errorCode,
      };
    },
  },
  {
    call: 'createKeys()',
    at: 8.8,
    reveal: 9.8,
    run: async () => {
      await deleteKeys(KEY).catch(() => undefined);
      const { publicKey } = await createKeys(KEY, 'ec256');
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
      const result = await signWithOptions({
        keyAlias: KEY,
        data: PAYLOAD,
        promptTitle: 'Approve transfer',
        promptSubtitle: '42.00 EUR',
      });
      signature = result.signature ?? '';
      return {
        ok: result.success,
        title: result.success ? 'Signed' : 'Not signed',
        detail: result.success ? shorten(signature) : result.errorCode,
      };
    },
  },
  {
    call: 'validateSignature()',
    at: 17.2,
    reveal: 17.9,
    run: async () => {
      const { valid } = await validateSignature(KEY, PAYLOAD, signature);
      return {
        ok: valid,
        title: valid ? 'Signature valid' : 'Invalid',
        detail: 'valid: ' + String(valid),
      };
    },
  },
];

const END = 20.5;

export default function Showreel({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const started = useRef(Date.now());
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const elapsed = () => (Date.now() - started.current) / 1000;
    const wait = (until: number) =>
      new Promise((done) =>
        timers.push(setTimeout(done, Math.max(0, until - elapsed()) * 1000))
      );
    let live = true;

    (async () => {
      for (const [at, step] of STEPS.entries()) {
        await wait(step.at);
        if (!live) return;
        setIndex(at);
        setResult(null);
        const outcome = await step.run().catch((error) => ({
          ok: false,
          title: 'Error',
          detail: String(error),
        }));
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
    };
  }, [onDone]);

  const step = STEPS[index]!;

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
        accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}
      >
        {STEPS.map((item, at) => (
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
