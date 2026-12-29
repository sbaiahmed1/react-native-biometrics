import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  authenticateWithOptions,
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

/** The four prompts of the library, one for each choice under the sensor. */
const PROMPTS = {
  simple: {
    label: 'Simple',
    api: 'simplePrompt()',
    about: 'Asks for biometrics and nothing else.',
    ask: () => simplePrompt('Please authenticate to continue'),
  },
  passcode: {
    label: 'Passcode',
    api: 'authenticateWithOptions()',
    about: 'Falls back to the device passcode.',
    ask: () =>
      authenticateWithOptions({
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
    about: 'Asks for strong biometrics, and falls back to weak ones.',
    ask: () =>
      authenticateWithOptions({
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
    ask: () =>
      authenticateWithOptions({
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

export default function AuthScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { run, busy } = useResults();
  const [sensor, setSensor] = useState<BiometricSensorInfo | null>(null);
  const [prompt, setPrompt] = useState<Prompt>('simple');
  const [answer, setAnswer] = useState<BiometricAuthResult | null>(null);

  const chosen = PROMPTS[prompt];
  const asking = busy === chosen.api;
  const biometry = sensor?.biometryType
    ? (BIOMETRY_NAMES[sensor.biometryType] ?? 'Biometrics')
    : 'Biometrics';

  // The code of the failure that the sentence is about, if there is one.
  const code = answer
    ? answer.success
      ? undefined
      : answer.errorCode
    : sensor?.available
      ? undefined
      : sensor?.errorCode;

  // Reads the sensor when the app opens, without a line on the console.
  useEffect(() => {
    isSensorAvailable()
      .then(setSensor)
      .catch(() => undefined);
  }, []);

  const checkSensor = useCallback(
    () =>
      run('isSensorAvailable()', async () => {
        const info = await isSensorAvailable();
        setSensor(info);
        setAnswer(null);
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
        return {
          ok: result.success,
          title: result.success ? 'Authenticated' : 'Not authenticated',
          data: result,
        };
      } catch (error) {
        // A cancelled prompt rejects. The sentence has to say so as well.
        setAnswer({ success: false, errorCode: errorCode(error) });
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
                  answer.fallbackUsed
                    ? ' after a fallback.'
                    : ` with ${biometry}.`,
                ]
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
              : [{ fact: 'No biometrics', danger: true }, ' on this device.']
          }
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
          value={sensor?.available ? biometry : 'None'}
          danger={sensor ? !sensor.available : false}
        />
        <Fact
          label="Passcode"
          value={sensor ? (sensor.isDeviceSecure ? 'Set' : 'Not set') : '…'}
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
