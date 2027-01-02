import * as Biometrics from 'nitro-biometrics';
import { useEffect, useMemo, useState } from 'react';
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
const buttonStyle = { background: 0x0a84ffff, cornerRadius: 10 };

/** Every button is one call to the library. Its result or its error, with the code, goes to the log. */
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

function Action({ name, onPress }: { name: string; onPress: () => void }) {
  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = onPress;
    return [tap];
  }, [onPress]);
  return (
    <View
      style={buttonStyle}
      layout={{ marginTop: 8, paddingVertical: 12, paddingHorizontal: 16 }}
      gestureRecognizers={gestures}
    >
      <Text color="white">{name}</Text>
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
  return <Text color={0x888888ff}>{`main thread: ${ticks}`}</Text>;
}

export function BiometricsScreen() {
  const insets = useSafeAreaInsets();
  const [log, setLog] = useState('Tap a call.');

  useEffect(() => {
    const subscription = Biometrics.subscribeToBiometricChanges((event) =>
      setLog(`change: ${JSON.stringify(event, null, 2)}`)
    );
    Biometrics.startBiometricChangeDetection().catch(console.error);
    return () => {
      subscription.remove();
      Biometrics.stopBiometricChangeDetection().catch(console.error);
    };
  }, []);

  const buttons = useMemo(
    () =>
      Object.entries(actions).map(([name, run]) => {
        const onPress = async () => {
          setLog(`${name}…`);
          try {
            setLog(`${name}\n${JSON.stringify(await run(), null, 2)}`);
          } catch (error) {
            const { code, message } = error as Error & { code?: string };
            setLog(`${name}\nrejected with ${code}: ${message}`);
          }
        };
        return <Action key={name} name={name} onPress={onPress} />;
      }),
    []
  );

  return (
    <View layout={{ flex: 1, paddingTop: insets.top, paddingHorizontal: 16 }}>
      <Ticker />
      <Text color={0x888888ff} layout={{ minHeight: 180, marginTop: 8 }}>
        {log}
      </Text>
      <ScrollView layout={{ flex: 1 }}>
        <ScrollViewContent>{buttons}</ScrollViewContent>
      </ScrollView>
    </View>
  );
}
