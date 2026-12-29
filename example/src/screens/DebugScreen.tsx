import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  configureLogger,
  getDeviceIntegrityStatus,
  getDiagnosticInfo,
  logger,
  LogLevel,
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

  useEffect(() => {
    configureLogger({
      enabled: true,
      level: LogLevel.DEBUG,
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

  const passed = test ? CHECKS.filter(([key]) => test.results[key]).length : 0;

  return (
    <Page>
      <Card
        label="runBiometricTest()"
        chip={test ? (test.success ? 'passed' : 'failed') : undefined}
        word={
          test ? `${passed} of ${CHECKS.length}` : `${CHECKS.length} checks`
        }
        caption={
          test
            ? test.success
              ? 'Every check passed on this device.'
              : `${test.errors.length} errors and ${test.warnings.length} warnings. The console lists them.`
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
              return {
                ok: result.success,
                title: result.success
                  ? 'Every check passed'
                  : `${result.errors.length} errors, ${result.warnings.length} warnings`,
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
                  ok: !info.lastError,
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
              await setDebugMode(on);
              setDebugModeOn(on);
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
