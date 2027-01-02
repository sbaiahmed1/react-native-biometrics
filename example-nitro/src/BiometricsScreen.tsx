import * as Biometrics from 'nitro-biometrics';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text,
  useSafeAreaInsets,
  View,
} from 'nitro-ui-renderer';

const KEY = 'example-biometric-key';
const SILENT_KEY = 'example-silent-key';
const GRAY = 0x888888ff;
const buttonStyle = { background: 0x0a84ffff, cornerRadius: 10 };

/** Every button is one call to the library. Its result or its error, with the code, shows under the button. */
const actions: Record<string, () => Promise<unknown>> = {
  'isSensorAvailable': () => Biometrics.isSensorAvailable(),
  'getSupportedKeyTypes': () => Biometrics.getSupportedKeyTypes(),
  'simplePrompt': () => Biometrics.simplePrompt('Confirm it is you'),
  'authenticateWithOptions': () =>
    Biometrics.authenticateWithOptions({
      title: 'Sign in',
      allowDeviceCredentials: true,
      returnAuthType: true,
    }),
  'createKeysWithOptions': () =>
    Biometrics.createKeysWithOptions({
      keyAlias: KEY,
      keyType: 'ec256',
      biometricStrength: Biometrics.BiometricStrength.Strong,
    }),
  'create an RSA key (slow in StrongBox)': () =>
    Biometrics.createKeysWithOptions({ keyAlias: KEY, keyType: 'rsa2048' }),
  'create an ML-DSA key': () =>
    Biometrics.createKeysWithOptions({ keyAlias: KEY, keyType: 'mldsa65' }),
  'signWithOptions': () =>
    Biometrics.signWithOptions({
      keyAlias: KEY,
      data: 'challenge',
      promptTitle: 'Sign the challenge',
      returnAuthType: true,
    }),
  'validateSignature': async () => {
    const { signature = '' } = await Biometrics.signWithOptions({
      keyAlias: KEY,
      data: 'challenge',
      promptTitle: 'Sign, then check',
    });
    return Biometrics.validateSignature(KEY, 'challenge', signature);
  },
  'create a key without a prompt': () =>
    Biometrics.createKeysWithOptions({
      keyAlias: SILENT_KEY,
      keyType: 'ec256',
      requireAuthentication: false,
    }),
  'sign without a prompt': () =>
    Biometrics.sign({ keyAlias: SILENT_KEY, data: 'challenge' }),
  'sign with the wrong kind of key': () =>
    Biometrics.sign({ keyAlias: KEY, data: 'challenge' }),
  'getPublicKey': () => Biometrics.getPublicKey(KEY),
  'isKeyValid': () => Biometrics.isKeyValid(KEY),
  'getKeyAttributes': () => Biometrics.getKeyAttributes(KEY),
  'validateKeyIntegrity': () => Biometrics.validateKeyIntegrity(KEY),
  'getAllKeys': () => Biometrics.getAllKeys(KEY),
  'deleteKeys': () => Biometrics.deleteKeys(KEY),
  'create twice with failIfExists': async () => {
    await Biometrics.createKeysWithOptions({ keyAlias: KEY });
    return Biometrics.createKeysWithOptions({
      keyAlias: KEY,
      failIfExists: true,
    });
  },
  'sha256': () => Biometrics.sha256('challenge'),
  'getDefaultKeyAlias': () => Biometrics.getDefaultKeyAlias(),
  'getDiagnosticInfo': () => Biometrics.getDiagnosticInfo(),
  'runBiometricTest': () => Biometrics.runBiometricTest(),
  'getDeviceIntegrityStatus': () => Biometrics.getDeviceIntegrityStatus(),
};

interface ActionProps {
  name: string;
  /** Shown under the button, so it stays in view wherever the page is scrolled. */
  result?: string;
  onPress: (name: string) => void;
}

function Action({ name, result, onPress }: ActionProps) {
  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = () => onPress(name);
    return [tap];
  }, [name, onPress]);
  return (
    <View layout={{ marginTop: 8 }}>
      <View
        style={buttonStyle}
        layout={{ paddingVertical: 12, paddingHorizontal: 16 }}
        gestureRecognizers={gestures}
      >
        <Text color="white">{name}</Text>
      </View>
      {result !== undefined && (
        <Text color={GRAY} layout={{ marginVertical: 8 }}>
          {result}
        </Text>
      )}
    </View>
  );
}

/** Keeps moving while a call runs. If it stops, the call is blocking the main thread. */
function Ticker() {
  const [ticks, setTicks] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTicks((value) => value + 1), 100);
    return () => clearInterval(timer);
  }, []);
  return <Text color={GRAY}>{`main thread: ${ticks}`}</Text>;
}

export function BiometricsScreen() {
  const insets = useSafeAreaInsets();
  const [change, setChange] = useState<string>();
  const [last, setLast] = useState<{ name: string; result: string }>();

  useEffect(() => {
    const subscription = Biometrics.subscribeToBiometricChanges((event) =>
      setChange(`change: ${JSON.stringify(event, null, 2)}`)
    );
    Biometrics.startBiometricChangeDetection().catch(console.error);
    return () => {
      subscription.remove();
      Biometrics.stopBiometricChangeDetection().catch(console.error);
    };
  }, []);

  const call = useCallback(async (name: string) => {
    setLast({ name, result: 'running…' });
    try {
      const value = await actions[name]?.();
      setLast({ name, result: JSON.stringify(value, null, 2) ?? 'done' });
    } catch (error) {
      const { code, message } = error as Error & { code?: string };
      setLast({ name, result: `rejected with ${code}: ${message}` });
    }
  }, []);

  return (
    <View layout={{ flex: 1, paddingTop: insets.top, paddingHorizontal: 16 }}>
      <Ticker />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        layout={{ flex: 1, marginTop: 8 }}
      >
        <ScrollViewContent layout={{ paddingBottom: insets.bottom + 16 }}>
          {change !== undefined && <Text color={GRAY}>{change}</Text>}
          {Object.keys(actions).map((name) => (
            <Action
              key={name}
              name={name}
              result={last?.name === name ? last.result : undefined}
              onPress={call}
            />
          ))}
        </ScrollViewContent>
      </ScrollView>
    </View>
  );
}
