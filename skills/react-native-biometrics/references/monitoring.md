# Enrollment changes, device integrity, diagnostics and logging

## Contents

- Biometric change detection
- What a change event means
- Choosing between change events and `isKeyValid`
- Device integrity
- Diagnostics
- Logging

## Biometric change detection

Two steps are needed, in this order: subscribe, then start. Subscribing alone never delivers an event, on either platform.

```ts
import { useEffect } from 'react';
import {
  type BiometricChangeEvent,
  startBiometricChangeDetection,
  stopBiometricChangeDetection,
  subscribeToBiometricChanges,
} from '@sbaiahmed1/react-native-biometrics';

/** Mount once, near the root: stopping detection stops it for every subscriber. */
export function useBiometricChanges(
  onChange: (event: BiometricChangeEvent) => void
): void {
  useEffect(() => {
    const subscription = subscribeToBiometricChanges(onChange);
    // Subscribing alone delivers nothing; detection has to be started.
    startBiometricChangeDetection().catch(() => subscription.remove());
    return () => {
      subscription.remove();
      stopBiometricChangeDetection().catch(() => undefined);
    };
  }, [onChange]);
}
```

Pass a stable callback (`useCallback`), or the effect restarts detection on every render.

How it works, which decides what it can see:

- **It is not live.** The library compares the biometric state with a remembered baseline each time the app returns to the foreground. An event arrives then, and `timestamp` is the time of that check, not of the change.
- **The baseline is in memory.** It is taken when detection starts and nothing is emitted at that moment. A change made while the app was not running, or while detection was stopped, is never reported.
- **Start and stop are global.** There is one native observer and no reference count, so one component's cleanup stops events for all. Keep a single owner.
- **Android stops it when the activity is destroyed.** Start it again when the app comes back.
- **Without the native module**, `subscribeToBiometricChanges` returns a subscription that never fires, and `startBiometricChangeDetection` rejects.

For the current state, call `isSensorAvailable()`; events report changes only.

## What a change event means

```ts
type BiometricChangeEvent = {
  timestamp: number; // epoch milliseconds of the check
  changeType: 'BIOMETRIC_ENABLED' | 'BIOMETRIC_DISABLED' | 'ENROLLMENT_CHANGED' | 'HARDWARE_UNAVAILABLE' | 'STATE_CHANGED';
  biometryType: string;
  available: boolean;
  enrolled: boolean;
};
```

The same user action produces different events on the two platforms:

| User action | iOS | Android |
|---|---|---|
| Enrolls the first biometric | `BIOMETRIC_ENABLED` | `ENROLLMENT_CHANGED` |
| Removes every biometric | `BIOMETRIC_DISABLED` | `ENROLLMENT_CHANGED` |
| Adds another fingerprint or face | `ENROLLMENT_CHANGED` | **No event** |
| The app itself creates or deletes a key under a new alias | No event | `ENROLLMENT_CHANGED`, a false positive |

So:

- Branch on the fields, not on `changeType` alone. "Biometrics can no longer be used" is `!event.available || !event.enrolled` on both platforms. A handler that waits for `BIOMETRIC_DISABLED` misses it on Android.
- On Android, `ENROLLMENT_CHANGED` does not prove that a biometric changed. A handler that recreates keys on that event triggers itself.
- `available` on Android means the sensor exists, also with nothing enrolled. On iOS `enrolled` always equals `available`.
- `biometryType` on Android can be `'Unavailable'` or `'Unknown'`, which are not in `BiometryTypes`.

## Choosing between change events and `isKeyValid`

| Question | Use |
|---|---|
| Should the settings screen still offer biometrics? | `isSensorAvailable()` when the app becomes active |
| Has the signing key been invalidated by an enrollment change? | `isKeyValid(alias)` when the app becomes active (after 1.0.0), and handle the signing failure either way |
| Tell the user that their biometric setup changed while the app was open | Change events |

Change events are a hint for the interface. They are not the security signal: Android does not report an added fingerprint, and that is the change that invalidates a key. The key itself is the authority, and the server should accept only valid signatures.

## Device integrity

```ts
const status = await getDeviceIntegrityStatus();
// status.isCompromised, status.riskLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN'
// Android: isRooted, isKeyguardSecure, hasSecureHardware    iOS: isJailbroken
// Both: hasRuntimeHooks, runtimeHookDetails, isDebuggerAttached
```

These are heuristics that run inside the app: file paths, system properties, loaded libraries, the default Frida port. Use them accordingly:

- **A clean result is not proof.** Whoever controls the runtime can defeat the checks. For a signal a server can trust, use Play Integrity on Android and App Attest on iOS.
- **`isCompromised` is true on an Android device with no screen lock** (`riskLevel: 'MEDIUM'`). That is a different situation from a rooted phone, so read `isRooted`, `hasRuntimeHooks` and `isKeyguardSecure` separately before deciding what to tell the user.
- **Emulators and simulators can read as compromised.** Skip the check, or only log it, when `__DEV__` is true, and judge the behavior on a physical device.
- `isRooted` is undefined on iOS and `isJailbroken` is undefined on Android. Test `status.isRooted || status.isJailbroken`.
- `isDebuggerAttached` is informational and does not change `isCompromised`.
- If the check itself fails on Android, the result is `isCompromised: true` with `riskLevel: 'UNKNOWN'` and an `error`. Decide whether unknown should block.
- Prefer limiting a sensitive feature to blocking the whole app. False positives lock out real customers.

## Diagnostics

`getDiagnosticInfo()` and `runBiometricTest()` never prompt. They are for a debug screen and for bug reports.

- `runBiometricTest()` can report `success: true` with nothing enrolled, because that is only a warning. Read `results.canAuthenticate` and `results.hasEnrolledBiometrics`.
- Several values are constants and not measurements, such as `secureHardware` on iOS and `biometricCapabilities` on Android. Don't build product logic on these two functions; use `isSensorAvailable()`.

## Logging

- The library's logger is off by default. `enableLogging(true)`, `configureLogger({ enabled: true, level: LogLevel.DEBUG })` or `setDebugMode(true)` turns it on. `getLogs()` returns the last 100 entries.
- In a development build with logging on, each call logs its arguments and its full result. That includes signatures and public keys. The payload being signed is logged as a length only.
- In a release build the library's own call logging is skipped, whatever the settings say.
- **`setDebugMode(true)` is different: it also turns on native logging, and that flag is saved on the device.** It survives restarts and works in release builds, and the native lines include prompt text and key aliases. Guard it:

```ts
if (__DEV__) {
  await setDebugMode(true);
}
```

- `setDebugMode(false)` also switches the JavaScript logger off, overriding an earlier `enableLogging(true)`.
- For production monitoring, report `error.code` and `result.errorCode` to your own telemetry.
