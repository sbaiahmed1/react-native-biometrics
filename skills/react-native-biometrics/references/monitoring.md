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
import { useEffect, useRef } from 'react';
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
  // The latest callback lives in a ref, so a new callback does not restart
  // detection. A restart takes a new baseline and can miss a change.
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    const subscription = subscribeToBiometricChanges((event) => latest.current(event));
    // Subscribing alone delivers nothing. Detection has to be started.
    startBiometricChangeDetection().catch(() => subscription.remove());
    return () => {
      subscription.remove();
      stopBiometricChangeDetection().catch(() => undefined);
    };
  }, []);
}
```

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
| Adds another fingerprint or face | `ENROLLMENT_CHANGED` | **No event to rely on.** `ENROLLMENT_CHANGED` may or may not arrive |
| The app creates a key pair under a new alias or deletes one, with this library or with another that uses the Android Keystore | No event | `ENROLLMENT_CHANGED`, a false positive |

So:

- Branch on the fields, not on `changeType` alone. "Biometrics cannot be used now" is `!event.available || !event.enrolled` on both platforms. A handler that waits for `BIOMETRIC_DISABLED` misses it on Android.
- The event does not say why. On iOS, `BIOMETRIC_DISABLED` with `enrolled: false` arrives for every reason biometrics cannot be used at that moment, not only when the user removed them, and `BIOMETRIC_ENABLED` follows when they can be used again. Do not delete a key or turn biometric sign-in off on the event alone. Read the reason from `errorCode` of `isSensorAvailable()` and the state of the key from `isKeyValid(alias)` (after 1.0.0).
- On Android, `ENROLLMENT_CHANGED` does not prove that a biometric changed. A handler that recreates keys on that event triggers itself. It can also be the only sign of an invalidated key, so check the key with `isKeyValid(alias)` when it arrives and do not drop the event.
- `available` on Android means the sensor exists, also with nothing enrolled. Android works out both fields for the weak class, so `event.available && event.enrolled` is also true on a phone that has only a weak biometric, which cannot unlock a key. Before turning a key-based feature back on, call `isSensorAvailable()` with no options and read `biometricStrength`: `'weak'` there means that no biometric on the phone can unlock a key. On iOS `enrolled` always equals `available`.
- `biometryType` is typed `string`. On iOS it is `'FaceID'`, `'TouchID'`, `'OpticID'`, `'Biometrics'` or `'None'`. On Android it is `'Biometrics'`, `'None'`, `'Unavailable'` or `'Unknown'`, and `'Unavailable'` is the one value that is not in `BiometryTypes`.

## Choosing between change events and `isKeyValid`

| Question | Use |
|---|---|
| Should the settings screen still offer biometrics? | `isSensorAvailable()` when the app becomes active |
| Has the signing key been invalidated by an enrollment change? | `isKeyValid(alias)` when the app becomes active (after 1.0.0), and handle the signing failure either way. On iOS it can resolve `true` for an invalidated key, so a signing failure that repeats still means set up again. |
| Tell the user that their biometric setup changed while the app was open | Change events |

Change events are a hint for the interface. They are not the security signal: on Android an added fingerprint may bring no event, and that is the change that invalidates a key. The key itself is the authority, and the server should accept only valid signatures.

## Device integrity

```ts
const status = await getDeviceIntegrityStatus();
// status.isCompromised, status.riskLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN'
// Android: isRooted, isKeyguardSecure, hasSecureHardware, error    iOS: isJailbroken
// Both: hasRuntimeHooks, runtimeHookDetails, isDebuggerAttached
```

These are heuristics that run inside the app: file paths, system properties, loaded libraries, the default Frida port. Use them accordingly:

- **A clean result is not proof.** Whoever controls the runtime can defeat the checks. For a signal a server can trust, use Play Integrity on Android and App Attest on iOS.
- **`isCompromised` is true on an Android device with no screen lock** (`riskLevel: 'MEDIUM'`), and also when `hasSecureHardware` is false (`riskLevel: 'LOW'`). Neither is a rooted phone, so read `isRooted`, `hasRuntimeHooks`, `isKeyguardSecure` and `hasSecureHardware` separately before deciding what to tell the user. `hasSecureHardware` is false only when strong biometrics need a security update, or when that check failed. It does not say where keys are kept. On iOS `isCompromised` is `isJailbroken || hasRuntimeHooks`, and `riskLevel` is `'HIGH'` or `'NONE'`.
- **Emulators and simulators can read as compromised.** Skip the check, or only log it, when `__DEV__` is true, and judge the behavior on a physical device.
- `isRooted` is undefined on iOS and `isJailbroken` is undefined on Android. Test `status.isRooted || status.isJailbroken`.
- `isDebuggerAttached` is informational and does not change `isCompromised`.
- If the check itself fails on Android, the promise still resolves, with `isCompromised: true`, `riskLevel: 'UNKNOWN'` and an `error`. The other fields are then placeholders (`isKeyguardSecure: false`, for example) or missing, so test `status.error` before reading them. Decide whether unknown should block. iOS has no such result.
- Prefer limiting a sensitive feature to blocking the whole app. False positives lock out real customers.

## Diagnostics

`getDiagnosticInfo()` and `runBiometricTest()` never prompt. They are for a debug screen and for bug reports.

- With nothing enrolled, `runBiometricTest()` reports `success: true` on Android, where that is only a warning, and `success: false` on iOS. The field for "biometrics can be used" is `results.sensorAvailable`, which on Android tests strong biometrics only. `results.canAuthenticate` accepts a device credential too, so `true` there does not show a biometric. `results.hasEnrolledBiometrics` is true on an Android device with no biometric hardware.
- Several values are constants and not measurements, on both platforms. Examples are `securityLevel` and `secureHardware` on iOS, and `biometricCapabilities` on Android, which is a fixed list and not the device's sensors. Don't build product logic on these two functions; use `isSensorAvailable()`.

## Logging

- The library's logger is off by default. `enableLogging(true)`, `configureLogger({ enabled: true, level: LogLevel.DEBUG })` or `setDebugMode(true)` turns it on. `getLogs()` returns the last 100 entries.
- In a development build with logging on, each call that completes logs its full result. That includes signatures and public keys. Arguments are logged at the `DEBUG` level when a call starts, and again with the error when a call rejects. `enableLogging(true)` does not change the level, which is `INFO` unless you set it. Set `LogLevel.DEBUG` with `setLogLevel` or `configureLogger`, or call `setDebugMode(true)`, to see the arguments of every call. `authenticateWithOptions` logs no arguments. The signing calls log the alias and the length of the payload, not the payload or the prompt text.
- In a release build the library's own call logging is skipped, whatever the settings say.
- **`setDebugMode(true)` is different: it also turns on native logging, and that flag is saved on the device.** It survives restarts and app updates and works in release builds, and the native lines include prompt text and key aliases. Only `setDebugMode(false)` or clearing the app's data turns it off. An `if (__DEV__)` around `setDebugMode(true)` never clears a flag that an earlier build saved. Pass `__DEV__` as the value:

```ts
// On in a development build. A release build clears the saved flag.
await setDebugMode(__DEV__);
```

- `setDebugMode(false)` also switches the JavaScript logger off, overriding an earlier `enableLogging(true)`.
- For production monitoring, report `error.code` and `result.errorCode` to your own telemetry.
