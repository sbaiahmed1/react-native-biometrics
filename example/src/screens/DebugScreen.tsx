import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  configureLogger,
  getDeviceIntegrityStatus,
  getDiagnosticInfo,
  logger,
  runBiometricTest,
  setDebugMode,
  type BiometricTestResult,
  type DeviceIntegrityResult,
  type DiagnosticInfo,
} from '@sbaiahmed1/react-native-biometrics';
import { useResults } from '../results';
import { space } from '../theme';
import { Card, Fact, Group, Page, Pill, Row, Sentence, SwitchRow } from '../ui';

const list = (items: string[]) => items.join(', ') || 'None';

/** True when the integrity check itself failed, so it found nothing. */
const undetermined = (result: DeviceIntegrityResult) =>
  Boolean(result.error) || result.riskLevel === 'UNKNOWN';

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * A value of a result as the library sent it. The three groups of results
 * below show each field under its own name with its own value, and add no
 * reading of it: what a field means on iOS and on Android is the library's
 * to say.
 */
const raw = (value: unknown): string =>
  Array.isArray(value)
    ? list(value.map(String))
    : value !== null && typeof value === 'object'
      ? // A field that holds fields of its own, each under its own name.
        list(
          Object.entries(value)
            .sort(([one], [other]) => one.localeCompare(other))
            .map(([key, inner]) => `${key}: ${raw(inner)}`)
        )
      : String(value);

/** The fields of the integrity result, in the order they are shown. */
const INTEGRITY: (keyof DeviceIntegrityResult)[] = [
  'riskLevel',
  'isCompromised',
  'isRooted',
  'isJailbroken',
  'hasRuntimeHooks',
  'runtimeHookDetails',
  'isDebuggerAttached',
  'isKeyguardSecure',
  'hasSecureHardware',
  'error',
];

/** The fields of the diagnostics that the sentence above them leaves out. */
const DIAGNOSTICS: (keyof DiagnosticInfo)[] = [
  'biometricCapabilities',
  'enrolledBiometrics',
  'securityLevel',
  'keyguardSecure',
  'lastError',
];

export default function DebugScreen({
  onPlayShowreel,
}: {
  onPlayShowreel: () => void;
}) {
  const { run, report, busy } = useResults();
  const [diagnostics, setDiagnostics] = useState<DiagnosticInfo | null>(null);
  const [test, setTest] = useState<BiometricTestResult | null>(null);
  const [integrity, setIntegrity] = useState<DeviceIntegrityResult | null>(
    null
  );
  // True when the first read of the device failed.
  const [unread, setUnread] = useState(false);
  const [debugMode, setDebugModeOn] = useState(false);
  const [colors, setColors] = useState(true);

  // Sets how a log line looks. Whether the library logs at all is left to
  // setDebugMode(), so the logs are off until the switch below is on.
  useEffect(() => {
    configureLogger({
      useColors: colors,
      prefix: '[RNBiometrics]',
      includeTimestamp: true,
      includeContext: true,
    });
  }, [colors]);

  // Reads the device when the app opens, without a line on the console.
  useEffect(() => {
    getDiagnosticInfo()
      .then(setDiagnostics)
      .catch(() => setUnread(true));
  }, []);

  // The library keeps its debug mode on the device from one launch to the
  // next, and the switch below starts off. Turning the mode off here makes
  // the two agree.
  useEffect(() => {
    setDebugMode(false).catch(() => undefined);
  }, []);

  return (
    <Page>
      <Card
        label="runBiometricTest()"
        // The library calls the test a success when it has no errors.
        chip={test ? (test.success ? 'success' : 'no success') : undefined}
        word={test ? plural(test.errors.length, 'error') : 'Self-test'}
        caption={
          test
            ? `And ${plural(test.warnings.length, 'warning')}.${
                test.errors.length + test.warnings.length > 0
                  ? ' The console lists them.'
                  : ''
              }`
            : 'Runs the self-test of the library. It shows no prompt.'
        }
      >
        <Pill
          on="accent"
          title={test ? 'Run it again' : 'Run the self-test'}
          running={busy === 'runBiometricTest()'}
          disabled={busy !== null}
          onPress={() =>
            run('runBiometricTest()', async () => {
              const result = await runBiometricTest();
              setTest(result);
              return {
                ok: result.success,
                title: `${plural(result.errors.length, 'error')}, ${plural(result.warnings.length, 'warning')}`,
                data: {
                  ...result.results,
                  errors: result.errors,
                  warnings: result.warnings,
                },
              };
            })
          }
        />
      </Card>

      {test ? (
        <Group
          title="Results"
          note="The values the self-test returned, under the names the library gives them."
        >
          {/* iOS sends the fields in no fixed order, so they are sorted. */}
          {Object.entries(test.results)
            .sort(([one], [other]) => one.localeCompare(other))
            .map(([key, value]) => (
              <Fact key={key} field label={key} value={raw(value)} />
            ))}
        </Group>
      ) : null}

      <Sentence
        parts={
          diagnostics
            ? [
                { fact: `${diagnostics.platform} ${diagnostics.osVersion}` },
                ' on ',
                { fact: diagnostics.deviceModel },
                '.',
              ]
            : unread
              ? [{ fact: 'The device could not be read.', danger: true }]
              : ['Reading the device.']
        }
      />
      <View style={styles.afterSentence}>
        <Group>
          {diagnostics
            ? DIAGNOSTICS.filter(
                (key) =>
                  diagnostics[key] !== undefined && diagnostics[key] !== ''
              ).map((key) => (
                <Fact
                  key={key}
                  field
                  label={key}
                  value={raw(diagnostics[key])}
                />
              ))
            : null}
          <Row
            title="Read diagnostics"
            api="getDiagnosticInfo()"
            onPress={() =>
              run('getDiagnosticInfo()', async () => {
                const info = await getDiagnosticInfo();
                setDiagnostics(info);
                setUnread(false);
                return {
                  // lastError tells about the device, such as a missing
                  // passcode. It does not mean that this read failed.
                  ok: true,
                  title: 'Diagnostics read',
                  data: info,
                };
              })
            }
          />
        </Group>
      </View>

      <Group
        title="Device integrity"
        note="Looks for root, a jailbreak, runtime hooks such as Frida, and an attached debugger. The rows show the fields of the result under their own names."
      >
        {integrity
          ? INTEGRITY.filter((key) => integrity[key] !== undefined).map(
              (key) => (
                <Fact key={key} field label={key} value={raw(integrity[key])} />
              )
            )
          : null}
        <Row
          title="Check the device"
          api="getDeviceIntegrityStatus()"
          onPress={() =>
            run('getDeviceIntegrityStatus()', async () => {
              const result = await getDeviceIntegrityStatus();
              setIntegrity(result);
              // A check that failed also says "compromised", with an
              // unknown risk. That is not a finding about the device.
              if (undetermined(result)) {
                return {
                  ok: false,
                  title: 'Integrity could not be determined',
                  data: result,
                };
              }
              return {
                ok: !result.isCompromised,
                title: result.isCompromised
                  ? `Compromised, ${result.riskLevel.toLowerCase()} risk`
                  : 'Device looks secure',
                data: result,
              };
            })
          }
        />
      </Group>

      <Group
        title="Logging"
        note="Debug mode turns on both kinds of log. The library’s JavaScript logs go to the Metro terminal. Its native logs go to Logcat on Android and to the Xcode console on iOS. Colours show where ANSI codes are supported."
      >
        <SwitchRow
          title="Debug mode"
          api="setDebugMode()"
          value={debugMode}
          onValueChange={(on) =>
            run('setDebugMode()', async () => {
              // The call turns the JavaScript logger on or off before it
              // asks the device. When the device refuses, the logger goes
              // back to what it was and the switch stays where it is.
              const before = logger.getConfig();
              try {
                await setDebugMode(on);
              } catch (error) {
                configureLogger({
                  enabled: before.enabled,
                  level: before.level,
                });
                throw error;
              }
              setDebugModeOn(on);
              return { title: `Debug mode ${on ? 'on' : 'off'}` };
            })
          }
        />
        <SwitchRow
          title="Coloured output"
          api="configureLogger({ useColors })"
          value={colors}
          onValueChange={(on) => {
            setColors(on);
            report({
              api: 'configureLogger({ useColors })',
              ok: true,
              title: `Coloured output ${on ? 'on' : 'off'}`,
              data: { useColors: on },
            });
          }}
        />
        <Row
          title="Write one line per level"
          api="logger.debug(), info(), warn(), error()"
          onPress={() =>
            run('logger.debug(), info(), warn(), error()', async () => {
              // setDebugMode(false) turns the logger off, and then these
              // four calls write nothing.
              if (!logger.getConfig().enabled) {
                return {
                  ok: false,
                  title: 'Logs are off',
                  data: { hint: 'Turn on debug mode first' },
                };
              }
              logger.debug('Debug message, in grey', 'Example');
              logger.info('Info message, in blue', 'Example');
              logger.warn('Warning message, in yellow', 'Example');
              logger.error(
                'Error message, in red',
                'Example',
                new Error('Sample error')
              );
              return {
                title: 'Four lines written to Metro',
                data: { levels: ['debug', 'info', 'warn', 'error'], colors },
              };
            })
          }
        />
      </Group>

      <Group
        title="Showreel"
        note="Plays a short sequence by itself, for recording the promo film. Answer each prompt as it appears."
      >
        <Row
          title="Play the showreel"
          api="Showreel"
          onPress={onPlayShowreel}
        />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  afterSentence: { marginTop: -space.md },
});
