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

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

/** The five checks of the self-test, in the words of the result. */
const CHECKS: [keyof BiometricTestResult['results'], string][] = [
  ['sensorAvailable', 'Sensor available'],
  ['canAuthenticate', 'Can authenticate'],
  ['hardwareDetected', 'Hardware detected'],
  ['hasEnrolledBiometrics', 'Biometrics enrolled'],
  ['secureHardware', 'Secure hardware'],
];

export default function DebugScreen({
  onPlayShowreel,
}: {
  onPlayShowreel: () => void;
}) {
  const { run, busy } = useResults();
  const [diagnostics, setDiagnostics] = useState<DiagnosticInfo | null>(null);
  const [test, setTest] = useState<BiometricTestResult | null>(null);
  const [integrity, setIntegrity] = useState<DeviceIntegrityResult | null>(
    null
  );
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
      .catch(() => undefined);
  }, []);

  // The library keeps its debug mode on the device from one launch to the
  // next, and the switch below starts off. Turning the mode off here makes
  // the two agree.
  useEffect(() => {
    setDebugMode(false).catch(() => undefined);
  }, []);

  const passed = test ? CHECKS.filter(([key]) => test.results[key]).length : 0;
  // A check can say no without being an error, so the count decides.
  const allPassed = passed === CHECKS.length;

  return (
    <Page>
      <Card
        label="runBiometricTest()"
        chip={
          test
            ? test.success
              ? allPassed
                ? 'passed'
                : undefined
              : 'failed'
            : undefined
        }
        word={
          test ? `${passed} of ${CHECKS.length}` : `${CHECKS.length} checks`
        }
        caption={
          test
            ? allPassed && test.success
              ? 'Every check passed on this device.'
              : `${plural(CHECKS.length - passed, 'check')} did not pass, with ${plural(test.errors.length, 'error')} and ${plural(test.warnings.length, 'warning')}. The console lists them.`
            : 'The self-test reads the sensor, the hardware, the enrollment and the secure storage. It shows no prompt.'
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
              const yes = CHECKS.filter(([key]) => result.results[key]).length;
              return {
                ok: result.success,
                title:
                  result.success && yes === CHECKS.length
                    ? 'Every check passed'
                    : `${yes} of ${CHECKS.length} checks passed, ${plural(result.errors.length, 'error')}, ${plural(result.warnings.length, 'warning')}`,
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
        <Group title="Checks">
          {CHECKS.map(([key, label]) => (
            <Fact
              key={key}
              label={label}
              value={test.results[key] ? 'Yes' : 'No'}
              danger={!test.results[key]}
            />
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
            : ['Reading the device.']
        }
      />
      <View style={styles.afterSentence}>
        <Group>
          {diagnostics ? (
            <>
              <Fact
                label="Capabilities"
                value={list(diagnostics.biometricCapabilities)}
              />
              <Fact
                label="Enrolled"
                value={list(diagnostics.enrolledBiometrics)}
              />
              <Fact label="Security level" value={diagnostics.securityLevel} />
              <Fact
                label="Screen lock"
                value={diagnostics.keyguardSecure ? 'Set' : 'Not set'}
                danger={!diagnostics.keyguardSecure}
              />
            </>
          ) : null}
          <Row
            title="Read diagnostics"
            api="getDiagnosticInfo()"
            onPress={() =>
              run('getDiagnosticInfo()', async () => {
                const info = await getDiagnosticInfo();
                setDiagnostics(info);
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
        note="Looks for root, a jailbreak, runtime hooks such as Frida, and an attached debugger."
      >
        {integrity ? (
          <>
            <Fact
              label="Risk"
              value={integrity.riskLevel}
              danger={integrity.isCompromised}
            />
            <Fact
              label="Rooted or jailbroken"
              value={
                integrity.isRooted || integrity.isJailbroken ? 'Yes' : 'No'
              }
            />
            <Fact
              label="Runtime hooks"
              value={integrity.hasRuntimeHooks ? 'Found' : 'None'}
            />
          </>
        ) : null}
        <Row
          title="Check the device"
          api="getDeviceIntegrityStatus()"
          onPress={() =>
            run('getDeviceIntegrityStatus()', async () => {
              const result = await getDeviceIntegrityStatus();
              setIntegrity(result);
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
        note="Logs go to the Metro terminal. Colours show where ANSI codes are supported."
      >
        <SwitchRow
          title="Native debug logs"
          api="setDebugMode()"
          value={debugMode}
          onValueChange={(on) =>
            run('setDebugMode()', async () => {
              try {
                await setDebugMode(on);
              } finally {
                // The call turns the logger on or off before it reaches the
                // device, so the switch follows the logger also when the
                // device refuses.
                setDebugModeOn(logger.getConfig().enabled);
              }
              return { title: `Debug logs ${on ? 'on' : 'off'}` };
            })
          }
        />
        <SwitchRow
          title="Coloured output"
          api="configureLogger({ useColors })"
          value={colors}
          onValueChange={setColors}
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
                  data: { hint: 'Turn on native debug logs first' },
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
