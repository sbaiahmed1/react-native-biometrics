import { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  authenticateWithOptions,
  AuthType,
  BiometricStrength,
  isSensorAvailable,
  simplePrompt,
  type BiometricAuthResult,
  type BiometricSensorInfo,
} from '@sbaiahmed1/react-native-biometrics';
import { Sensor } from '../Mark';
import { errorCode, useResults } from '../results';
import { mono, space, type, useTheme } from '../theme';
import { Choice, Fact, Group, Page, Pill, Row, Sentence } from '../ui';

// A no-break space keeps each name on one line of the sentence.
const BIOMETRY_NAMES: Record<string, string> = {
  FaceID: 'Face\u00a0ID',
  TouchID: 'Touch\u00a0ID',
  OpticID: 'Optic\u00a0ID',
  Biometrics: 'Biometrics',
};

/**
 * The four prompts of the library, one for each choice under the sensor.
 * `takesPasscode` says whether the prompt can be answered with the device
 * passcode on iOS, where the result does not tell the two apart.
 */
const PROMPTS = {
  simple: {
    label: 'Simple',
    api: 'simplePrompt()',
    about:
      'Shows the prompt with one line of text. On Android it takes the screen lock when no strong biometric is set up.',
    takesPasscode: false,
    ask: () => simplePrompt('Please authenticate to continue'),
  },
  passcode: {
    label: 'Passcode',
    api: 'authenticateWithOptions()',
    about: 'Falls back to the device passcode.',
    takesPasscode: true,
    ask: () =>
      authenticateWithOptions({
        returnAuthType: true,
        title: 'Confirm it’s you',
        subtitle: 'Use biometrics or your device passcode',
        description: 'A prompt with every option set',
        cancelLabel: 'Not now',
        fallbackLabel: 'Use passcode',
        allowDeviceCredentials: true,
        disableDeviceFallback: false,
      }),
  },
  strong: {
    label: 'Strong',
    api: 'authenticateWithOptions({ Strong })',
    about:
      'Asks Android for strong (Class 3) biometrics, and falls back to weak ones. iOS has one strength only.',
    takesPasscode: false,
    ask: () =>
      authenticateWithOptions({
        returnAuthType: true,
        title: 'Strong biometrics',
        subtitle: 'Falls back to weak if strong is unavailable',
        cancelLabel: 'Cancel',
        biometricStrength: BiometricStrength.Strong,
      }),
  },
  weak: {
    label: 'Weak',
    api: 'authenticateWithOptions({ Weak })',
    about: 'Accepts weak biometrics. Only Android tells them apart.',
    takesPasscode: true,
    ask: () =>
      authenticateWithOptions({
        returnAuthType: true,
        title: 'Weak biometrics',
        subtitle: 'Class 2 biometrics are accepted',
        cancelLabel: 'Not now',
        fallbackLabel: 'Use passcode',
        allowDeviceCredentials: true,
        disableDeviceFallback: false,
        biometricStrength: BiometricStrength.Weak,
      }),
  },
} as const;

type Prompt = keyof typeof PROMPTS;

/**
 * How the user got through, in words, or undefined when the result does
 * not say. A passcode must never be reported as a face or a fingerprint.
 */
const method = (
  result: BiometricAuthResult,
  prompt: Prompt,
  biometry: string
) => {
  if (result.authType === AuthType.DeviceCredentials) {
    return 'the device passcode';
  }
  if (Platform.OS === 'ios') {
    // iOS names the biometry of the device, also after a passcode. It can
    // be believed only for a prompt that takes no passcode.
    return PROMPTS[prompt].takesPasscode ? undefined : biometry;
  }
  return result.authType === AuthType.Biometrics ? 'biometrics' : undefined;
};

export default function AuthScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { run, busy } = useResults();
  const [sensor, setSensor] = useState<BiometricSensorInfo | null>(null);
  const [prompt, setPrompt] = useState<Prompt>('simple');
  const [answer, setAnswer] = useState<BiometricAuthResult | null>(null);
  // How a prompt that rejected ended: the user cancelled it, or it failed.
  // A prompt that resolves without success is neither.
  const [rejected, setRejected] = useState<'cancelled' | 'failed' | null>(null);
  // The code of a first read of the sensor that failed.
  const [unread, setUnread] = useState<string | null>(null);
  // The prompt that gave the answer, since the choice can change after it.
  const [answered, setAnswered] = useState<Prompt>('simple');

  const chosen = PROMPTS[prompt];
  const asking = busy === chosen.api;
  const biometry = sensor?.biometryType
    ? (BIOMETRY_NAMES[sensor.biometryType] ?? 'Biometrics')
    : 'Biometrics';

  const through = answer?.success
    ? method(answer, answered, biometry)
    : undefined;

  // What the facts show while the sensor is not read: still reading, or a
  // read that failed. Neither says the sensor is unavailable.
  const unknown = unread ? 'Unknown' : '…';

  // The code of the failure that the sentence is about, if there is one.
  const code = answer
    ? answer.success
      ? undefined
      : answer.errorCode
    : sensor?.available
      ? undefined
      : (sensor?.errorCode ?? unread ?? undefined);

  // Reads the sensor when the app opens, without a line on the console.
  useEffect(() => {
    isSensorAvailable()
      .then(setSensor)
      .catch((error: unknown) =>
        setUnread(errorCode(error) ?? 'SENSOR_READ_FAILED')
      );
  }, []);

  const checkSensor = useCallback(
    () =>
      run('isSensorAvailable()', async () => {
        // What the screen said before is about an earlier read.
        setAnswer(null);
        setRejected(null);
        let info: BiometricSensorInfo;
        try {
          info = await isSensorAvailable();
        } catch (error) {
          setSensor(null);
          setUnread(errorCode(error) ?? 'SENSOR_READ_FAILED');
          throw error;
        }
        setSensor(info);
        setUnread(null);
        return {
          ok: info.available,
          title: info.available ? 'Sensor available' : 'No sensor available',
          data: info,
        };
      }),
    [run]
  );

  const ask = () =>
    run(chosen.api, async () => {
      try {
        const result = await chosen.ask();
        setAnswer(result);
        setRejected(null);
        setAnswered(prompt);
        return {
          ok: result.success,
          title: result.success ? 'Authenticated' : 'Not authenticated',
          data: result,
        };
      } catch (error) {
        // A prompt rejects when it was cancelled, when the face or finger
        // did not match, and when it could not run. The sentence tells the
        // three apart.
        const reason = errorCode(error);
        setAnswer({ success: false, errorCode: reason });
        setRejected(
          reason?.includes('CANCEL')
            ? 'cancelled'
            : reason === 'AUTHENTICATION_FAILED'
              ? null
              : 'failed'
        );
        throw error;
      }
    });

  return (
    <Page>
      <View style={styles.stage}>
        <Sensor
          size={Math.min(width * 0.68, 280)}
          scanning={asking}
          onPress={ask}
          disabled={busy !== null}
          label={`Ask for ${biometry}`}
        />
      </View>

      {answer ? (
        <Sentence
          parts={
            answer.success
              ? [
                  { fact: 'Authenticated' },
                  through ? ` with ${through}` : '',
                  answer.fallbackUsed ? ', after a fallback.' : '.',
                ]
              : rejected === 'cancelled'
                ? [{ fact: 'Cancelled.' }, ' Nobody was checked.']
                : rejected === 'failed'
                  ? [{ fact: 'The prompt could not finish.', danger: true }]
                  : [{ fact: 'Not authenticated.', danger: true }]
          }
        />
      ) : sensor ? (
        <Sentence
          parts={
            sensor.available
              ? [
                  { fact: biometry },
                  ' is ready. ',
                  sensor.isDeviceSecure
                    ? 'A passcode is set.'
                    : 'No passcode is set.',
                ]
              : [{ fact: 'Biometrics are unavailable.', danger: true }]
          }
        />
      ) : unread ? (
        <Sentence
          parts={[{ fact: 'The sensor could not be read.', danger: true }]}
        />
      ) : (
        <Sentence parts={['Reading the sensor.']} />
      )}
      {code ? (
        <Text style={[styles.code, { color: theme.ink2 }]}>{code}</Text>
      ) : null}

      <View style={styles.choice}>
        <Choice
          label="Kind of prompt"
          value={prompt}
          onChange={setPrompt}
          options={(Object.keys(PROMPTS) as Prompt[]).map((value) => ({
            value,
            label: PROMPTS[value].label,
          }))}
        />
      </View>
      <Text style={[styles.api, { color: theme.ink }]}>{chosen.api}</Text>
      <Text style={[styles.about, { color: theme.ink2 }]}>{chosen.about}</Text>

      <View style={styles.action}>
        <Pill
          title={`Ask for ${biometry}`}
          onPress={ask}
          running={asking}
          disabled={busy !== null}
        />
      </View>

      <Group title="This device">
        <Fact
          label="Biometry"
          value={
            sensor ? (sensor.available ? biometry : 'Unavailable') : unknown
          }
          danger={sensor ? !sensor.available : false}
        />
        <Fact
          label="Passcode"
          value={sensor ? (sensor.isDeviceSecure ? 'Set' : 'Not set') : unknown}
        />
        {sensor?.error ? (
          <Fact label="Error" value={sensor.error} danger />
        ) : null}
        <Row
          title="Check the sensor again"
          api="isSensorAvailable()"
          onPress={checkSensor}
        />
        <Row
          title="Check weak biometrics"
          api="isSensorAvailable({ Weak })"
          onPress={() =>
            run('isSensorAvailable({ Weak })', async () => {
              const info = await isSensorAvailable({
                biometricStrength: BiometricStrength.Weak,
              });
              return {
                ok: info.available,
                title: info.available
                  ? 'Weak biometrics available'
                  : 'No weak biometrics',
                data: info,
              };
            })
          }
        />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', marginTop: space.md },
  choice: { marginTop: space.xl },
  code: {
    fontFamily: mono,
    fontSize: type.small,
    marginTop: space.sm,
    marginHorizontal: 2,
  },
  api: {
    fontFamily: mono,
    fontSize: type.small,
    marginTop: space.md + 2,
    marginHorizontal: 4,
  },
  about: {
    fontSize: type.body,
    lineHeight: 21,
    marginTop: 4,
    marginHorizontal: 4,
  },
  action: { marginTop: space.xl - 4 },
});
