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

// What the device's own lock is called. iOS has a passcode. Android has a
// PIN, a pattern or a password, and the library does not say which of them
// is set, so there it is a screen lock.
const LOCK = Platform.OS === 'ios' ? 'passcode' : 'screen lock';
const LOCK_TITLE = Platform.OS === 'ios' ? 'Passcode' : 'Screen lock';

/**
 * The four prompts of the library, one for each choice under the sensor.
 * `takesPasscode` says whether the prompt can be answered with the device's
 * lock. On iOS the result does not tell that apart from a face or a finger.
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
    // It asks for biometrics first, so it is not named for the lock.
    label: 'Fallback',
    api: 'authenticateWithOptions()',
    about: `Asks for biometrics, and falls back to the ${LOCK} of the device.`,
    takesPasscode: true,
    ask: () =>
      authenticateWithOptions({
        returnAuthType: true,
        title: 'Confirm it’s you',
        subtitle: `Use biometrics or your ${LOCK}`,
        description: 'A prompt with every option set',
        cancelLabel: 'Not now',
        fallbackLabel: `Use ${LOCK}`,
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
    about: `Accepts weak biometrics, and falls back to the ${LOCK}. Only Android tells weak and strong biometrics apart.`,
    takesPasscode: true,
    ask: () =>
      authenticateWithOptions({
        returnAuthType: true,
        title: 'Weak biometrics',
        subtitle: 'Class 2 biometrics are accepted',
        cancelLabel: 'Not now',
        fallbackLabel: `Use ${LOCK}`,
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
    return `the ${LOCK}`;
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

  // The ways through the chosen prompt, which the two controls name. On
  // Android the simple prompt asks for strong biometrics. Without them it
  // shows the screen lock instead, together with weak biometrics before
  // Android 11.
  // Which of the two it shows depends on the sensor, so while the sensor
  // is not read the controls name neither.
  const strong = sensor?.available && sensor.biometricStrength === 'strong';
  const ways: 'biometric' | 'lock' | 'both' | 'unknown' = chosen.takesPasscode
    ? 'both'
    : Platform.OS === 'android' && prompt === 'simple' && !strong
      ? !sensor
        ? 'unknown'
        : Number(Platform.Version) >= 30
          ? 'lock'
          : 'both'
      : 'biometric';
  const asks =
    ways === 'both'
      ? `Ask for ${biometry} or ${LOCK}`
      : ways === 'lock'
        ? `Ask for the ${LOCK}`
        : ways === 'unknown'
          ? 'Ask to authenticate'
          : `Ask for ${biometry}`;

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
          // Not available is also a sensor with nothing enrolled, or one
          // that is locked out. It does not mean there is no sensor.
          title: info.available ? 'Sensor available' : 'Biometrics unavailable',
          data: info,
        };
      }),
    [run]
  );

  // Reads the sensor when the app opens. It is the same call as the row
  // "Check the sensor again", so it reports on the console as well.
  useEffect(() => {
    checkSensor();
  }, [checkSensor]);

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
          label={asks}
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
                ? [{ fact: 'Cancelled.' }]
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
                    ? `A ${LOCK} is set.`
                    : `No ${LOCK} is set.`,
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
          title={asks}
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
          label={LOCK_TITLE}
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
        {/* iOS has one strength and ignores the one asked for, so the
            check for weak biometrics is an Android row. */}
        {Platform.OS === 'android' ? (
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
                    : 'Weak biometrics unavailable',
                  data: info,
                };
              })
            }
          />
        ) : null}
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
