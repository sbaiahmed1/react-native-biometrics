import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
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

/** The five checks of the self-test, in the words of the result. */
const CHECKS: [keyof BiometricTestResult['results'], string][] = [
  ['sensorAvailable', 'Sensor available'],
  ['canAuthenticate', 'Can authenticate'],
  ['hardwareDetected', 'Hardware detected'],
  ['hasEnrolledBiometrics', 'Biometrics enrolled'],
  // iOS answers yes for secure hardware without checking anything, so it
  // is no check there and is not counted. Android answers whether the
  // sensor needs no security update, which is what the row is named for.
  ...(Platform.OS === 'android'
    ? ([['secureHardware', 'Sensor security update']] as [
        keyof BiometricTestResult['results'],
        string,
      ][])
    : []),
];

type Checks = BiometricTestResult['results'];

/**
 * What a check of the self-test shows about the device, in words. Some of
 * its values do not establish the fact they are named for, and those read
 * "Unknown" or say what was not checked.
 */
const shown = (key: keyof Checks, results: Checks) => {
  const word = (fact: boolean | undefined) =>
    fact === undefined ? 'Unknown' : fact ? 'Yes' : 'No';
  switch (key) {
    case 'hasEnrolledBiometrics':
      // Android answers yes for every state but "none enrolled", also with
      // no hardware. iOS repeats the sensor check, which fails for other
      // reasons too. A sensor that can be used does have something
      // enrolled, and Android's no is the one sure no.
      return word(
        results.sensorAvailable
          ? true
          : Platform.OS === 'android' && !results.hasEnrolledBiometrics
            ? false
            : undefined
      );
    case 'hardwareDetected':
      // Android answers yes for every state but "no hardware", so there a
      // yes counts only with a sensor that works or with nothing enrolled.
      return word(
        !results.hardwareDetected
          ? false
          : Platform.OS === 'ios' ||
              results.sensorAvailable ||
              !results.hasEnrolledBiometrics
            ? true
            : undefined
      );
    case 'secureHardware':
      // Android answers whether the sensor needs no security update, and
      // no also when that could not be read. It does not say which
      // hardware is there.
      return results.secureHardware ? 'Not needed' : 'Needed, or not read';
    default:
      return word(results[key]);
  }
};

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
            : Platform.OS === 'android'
              ? 'The self-test checks the sensor, the hardware, the enrollment and whether the sensor needs a security update. It shows no prompt.'
              : 'The self-test checks the sensor, the hardware and the enrollment. It shows no prompt.'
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
              value={shown(key, test.results)}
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
            : unread
              ? [{ fact: 'The device could not be read.', danger: true }]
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
        note="Looks for root, a jailbreak, runtime hooks such as Frida, and an attached debugger. On Android a device with no screen lock, or with a sensor that needs a security update, counts as compromised too."
      >
        {integrity ? (
          <>
            <Fact
              label="Risk"
              value={undetermined(integrity) ? 'Unknown' : integrity.riskLevel}
              danger={!undetermined(integrity) && integrity.isCompromised}
            />
            <Fact
              label="Rooted or jailbroken"
              value={
                // A check that failed still fills these fields in.
                undetermined(integrity) ||
                (integrity.isRooted === undefined &&
                  integrity.isJailbroken === undefined)
                  ? 'Unknown'
                  : integrity.isRooted || integrity.isJailbroken
                    ? 'Yes'
                    : 'No'
              }
            />
            <Fact
              label="Runtime hooks"
              value={
                undetermined(integrity) ||
                integrity.hasRuntimeHooks === undefined
                  ? 'Unknown'
                  : integrity.hasRuntimeHooks
                    ? 'Found'
                    : 'None'
              }
            />
            {/* Android also weighs these two, so they show where it sends them. */}
            {integrity.isKeyguardSecure === undefined ? null : (
              <Fact
                label="Screen lock"
                value={
                  undetermined(integrity)
                    ? 'Unknown'
                    : integrity.isKeyguardSecure
                      ? 'Set'
                      : 'Not set'
                }
                danger={!undetermined(integrity) && !integrity.isKeyguardSecure}
              />
            )}
            {/* Android's hasSecureHardware says that the sensor needs no
                security update. It is false too when that could not be
                read, and it says nothing about which hardware is there. */}
            {integrity.hasSecureHardware === undefined ? null : (
              <Fact
                label="Sensor security update"
                value={
                  undetermined(integrity)
                    ? 'Unknown'
                    : integrity.hasSecureHardware
                      ? 'Not needed'
                      : 'Needed, or not read'
                }
                danger={
                  !undetermined(integrity) && !integrity.hasSecureHardware
                }
              />
            )}
          </>
        ) : null}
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
