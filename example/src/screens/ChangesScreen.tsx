import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, type EventSubscription } from 'react-native';
import {
  startBiometricChangeDetection,
  stopBiometricChangeDetection,
  subscribeToBiometricChanges,
  unsubscribeFromBiometricChanges,
  type BiometricChangeEvent,
} from '@sbaiahmed1/react-native-biometrics';
import { useResults } from '../results';
import { Card, Fact, Group, Page, Pill, Sentence } from '../ui';

// A no-break space keeps each name on one line of the sentence.
const BIOMETRY_NAMES: Record<string, string> = {
  FaceID: 'Face\u00a0ID',
  TouchID: 'Touch\u00a0ID',
  OpticID: 'Optic\u00a0ID',
  Biometrics: 'Biometrics',
};

// What the library hears on each platform. iOS reports any change to the
// enrolled faces or fingerprints. Android reports biometrics being set up
// or removed, and not one more face or fingerprint next to the first. It
// also counts the keys of the app, so a key made or deleted there arrives
// as an enrollment change.
const HEARS =
  Platform.OS === 'ios'
    ? 'Hear when someone adds or removes a face or a fingerprint, so you can ask the user to sign in again.'
    : 'Hear when biometrics are set up or removed on the device, so you can ask the user to sign in again. Android does not report one more face or fingerprint next to the first. It does report a key of this app being made or deleted, as an enrollment change.';
const TRY =
  Platform.OS === 'ios'
    ? 'change the enrolled biometrics in Settings'
    : 'set up biometrics, or remove them all, in Settings';

/** A change in plain words, as the list and the console show it. */
const describe = (event: BiometricChangeEvent) =>
  ({
    BIOMETRIC_ENABLED: 'Biometrics turned on',
    BIOMETRIC_DISABLED: 'Biometrics turned off',
    // On Android this is also a change in the number of the app's keys.
    ENROLLMENT_CHANGED:
      Platform.OS === 'android'
        ? 'Enrollment or keys changed'
        : 'Enrollment changed',
    // Sent when the kind of biometry changed and the sensor is as
    // available as before. On Android only an unavailable sensor has more
    // than one kind, so there it is a sensor that stayed unavailable.
    HARDWARE_UNAVAILABLE:
      Platform.OS === 'android'
        ? 'Sensor unavailable'
        : 'Biometric hardware changed',
    STATE_CHANGED: 'State changed',
  })[event.changeType];

export default function ChangesScreen() {
  const { run, report, busy } = useResults();
  const [listening, setListening] = useState(false);
  const [since, setSince] = useState<Date | null>(null);
  const [events, setEvents] = useState<BiometricChangeEvent[]>([]);
  // The changes heard since listening last started. The list above keeps
  // the latest twenty of every start, so it can't be counted for this.
  const [heard, setHeard] = useState(0);
  const subscription = useRef<EventSubscription | null>(null);

  const onChange = useCallback(
    (event: BiometricChangeEvent) => {
      setEvents((previous) => [event, ...previous].slice(0, 20));
      setHeard((count) => count + 1);
      report({
        api: 'subscribeToBiometricChanges()',
        // Android calls a sensor with nothing enrolled available.
        ok: event.available && event.enrolled,
        title: describe(event),
        data: event,
      });
    },
    [report]
  );

  const unsubscribe = () => {
    if (subscription.current) {
      unsubscribeFromBiometricChanges(subscription.current);
      subscription.current = null;
    }
  };

  // The sections stay mounted, so this only runs when the app closes.
  useEffect(
    () => () => {
      if (subscription.current) {
        unsubscribeFromBiometricChanges(subscription.current);
        stopBiometricChangeDetection().catch(() => undefined);
      }
    },
    []
  );

  const toggle = (on: boolean) =>
    run(
      on ? 'startBiometricChangeDetection()' : 'stopBiometricChangeDetection()',
      async () => {
        if (on) {
          subscription.current = subscribeToBiometricChanges(onChange);
          try {
            await startBiometricChangeDetection();
          } catch (error) {
            unsubscribe();
            throw error;
          }
          setListening(true);
          setSince(new Date());
          setHeard(0);
          return { title: 'Listening for changes' };
        }
        await stopBiometricChangeDetection();
        unsubscribe();
        setListening(false);
        setSince(null);
        return { title: 'Stopped listening' };
      }
    );

  // The sentence is about now, so it speaks only while the app listens,
  // and only of a change heard since it started. The list keeps the rest.
  const last = listening && heard > 0 ? events[0] : undefined;
  // An event names a biometry only while the sensor can be used. Without
  // one, it says the sensor is unavailable, and not why.
  const biometry = last ? BIOMETRY_NAMES[last.biometryType] : undefined;
  const count = `${heard} ${heard === 1 ? 'change' : 'changes'}`;

  return (
    <Page>
      <Card
        label={
          listening
            ? 'subscribeToBiometricChanges()'
            : 'startBiometricChangeDetection()'
        }
        chip={listening ? 'live' : undefined}
        word={listening ? 'Listening' : 'Off'}
        caption={
          listening && since
            ? `Since ${since.toLocaleTimeString()}. ${count} heard. It keeps listening on the other sections.`
            : HEARS
        }
      >
        <Pill
          on="accent"
          title={listening ? 'Stop listening' : 'Start listening'}
          onPress={() => toggle(!listening)}
          running={
            busy === 'startBiometricChangeDetection()' ||
            busy === 'stopBiometricChangeDetection()'
          }
          disabled={busy !== null}
        />
      </Card>

      <Sentence
        parts={
          last
            ? biometry
              ? // Nothing enrolled can't be used, whatever else is said.
                !last.enrolled
                ? [
                    { fact: biometry },
                    ' is ',
                    { fact: 'not enrolled', danger: true },
                    '.',
                  ]
                : [
                    { fact: biometry },
                    ' is enrolled and ',
                    {
                      fact: last.available ? 'available' : 'unavailable',
                      danger: !last.available,
                    },
                    '.',
                  ]
              : [
                  { fact: 'Biometrics are unavailable', danger: true },
                  ' on this device now.',
                ]
            : listening
              ? [
                  { fact: 'Nothing has changed yet.' },
                  ` ${TRY.charAt(0).toUpperCase()}${TRY.slice(1)}, then come back to this app.`,
                ]
              : [{ fact: 'Not listening.' }, ` Start, then ${TRY}.`]
        }
      />

      {events.length > 0 ? (
        <Group title="Heard">
          {events.map((event, index) => (
            <Fact
              key={`${event.timestamp}-${index}`}
              label={describe(event)}
              value={new Date(event.timestamp).toLocaleTimeString()}
              code
            />
          ))}
        </Group>
      ) : null}
    </Page>
  );
}
