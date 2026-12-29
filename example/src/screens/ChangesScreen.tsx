import { useCallback, useEffect, useRef, useState } from 'react';
import type { EventSubscription } from 'react-native';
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

/** A change in plain words, as the list and the console show it. */
const describe = (event: BiometricChangeEvent) =>
  ({
    BIOMETRIC_ENABLED: 'Biometrics turned on',
    BIOMETRIC_DISABLED: 'Biometrics turned off',
    ENROLLMENT_CHANGED: 'Enrollment changed',
    HARDWARE_UNAVAILABLE: 'Sensor unavailable',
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
        ok: event.available,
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

  const last = events[0];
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
            : 'Hear when someone adds or removes a face or a fingerprint, so you can ask the user to sign in again.'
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
              ? [
                  { fact: biometry },
                  ' is ',
                  {
                    fact: last.enrolled ? 'enrolled' : 'not enrolled',
                    danger: !last.enrolled,
                  },
                  ' and ',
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
                  ' Change the enrolled biometrics in Settings, then come back to this app.',
                ]
              : [
                  { fact: 'Not listening.' },
                  ' Start, then change the enrolled biometrics in Settings.',
                ]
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
