# Handling failures

## Contents

- How each function reports a failure
- The same condition under different codes
- A helper that reads both styles
- What to do for each kind of failure
- Codes from keys and signing
- Things that surprise

## How each function reports a failure

| Function | Failure arrives as | Notes |
|---|---|---|
| `simplePrompt`, `authenticateWithOptions` | Rejection, `error.code` | They resolve only on success, with `success: true`. `authenticateWithOptions` can add `authType`, and on Android `fallbackUsed` and `biometricStrength`. The `error` and `errorCode` fields on the result type are never filled. |
| `createKeys`, `createKeysWithOptions` | Rejection, `error.code` | `KEY_ALREADY_EXISTS` on both platforms, only with `failIfExists: true`. Without it, a key that is already under the alias is replaced. `KEY_TYPE_NOT_SUPPORTED` on both when the device has no support for `mldsa65`; the old key is kept. When the Android Keystore cannot create any key at that moment, the code is `CREATE_KEYS_ERROR`, so a later attempt can succeed. Android uses `CREATE_KEYS_ERROR` for every other creation failure; the message says which. |
| `deleteKeys` | Rejection, `error.code` | Resolves `{ success: true }` also when there was no key. It never resolves `success: false`. |
| `getPublicKey` | Rejection, `error.code` | `KEY_NOT_FOUND` on both. iOS: `KEY_REQUIRES_AUTHENTICATION` for a protected key. |
| `getAllKeys`, `configureKeyAlias` | Rejection, `error.code` | |
| `isSensorAvailable` | Resolved `{ available: false, errorCode, error }` | Android also rejects, with `BIOMETRIC_ERROR`, when the check itself throws. iOS does not. Wrap the call in `try`/`catch` on both. |
| `signWithOptions`, `verifyKeySignature`, `sign` | Resolved `{ success: false, errorCode, error }` | Includes a cancelled prompt and a missing key. |
| `keyExists` | Resolves a boolean | `false` also when the lookup itself fails. On iOS one failure resolves `undefined`, so test for truthiness, not with `=== false`. |
| `isKeyValid` | Resolves a boolean; rejects when the state is unknown | `false` means the key is missing or invalidated. A rejection means "retry later", not "invalid". Android: `IS_KEY_VALID_ERROR`. iOS: a Keychain code, or `BIOMETRY_LOCKOUT` during a lockout. |
| `getKeyAttributes` | Resolved `{ exists: false, error? }` | iOS: one failure resolves `{ success: false, error, errorCode }` with no `exists`. iOS can also answer `exists: true` for a protected key with only `userAuthenticationRequired` in `attributes`. |
| `validateSignature` | Resolved `{ valid: false, error? }` | No code. Android leaves `error` out when the signature does not match, so test `valid`. |
| `validateKeyIntegrity` | Resolved | Treat anything other than `valid === true` as a failure; some failure results leave `valid` out. |
| `sha256` | Resolved `{ hash: '', error }` | |
| `getDeviceIntegrityStatus` | Android: resolved, with an `error` field. iOS has no failure result. | When `error` is set, the result has `riskLevel: 'UNKNOWN'` and its other fields are placeholders. Read `error` first. |
| Every native call | Rejection with `NATIVE_MODULE_UNAVAILABLE` | The module is not in the build. On web with react-native-web no call is reached, because importing the package throws. Keep the import out of the web bundle. See [setup.md](setup.md). |

## The same condition under different codes

| Meaning | iOS | Android prompts and signing | Android `isSensorAvailable` |
|---|---|---|---|
| The user dismissed the prompt or tapped its cancel button | `USER_CANCEL` | `USER_CANCELED` | |
| The system dismissed it (app went to the background) | `SYSTEM_CANCEL` | `SYSTEM_CANCELED` | |
| The user tapped the fallback button | `USER_FALLBACK` | | |
| The prompt timed out | | `BIOMETRIC_TIMEOUT` | |
| Too many failed attempts | `BIOMETRY_LOCKOUT` from `isSensorAvailable`, and from a prompt when the lockout starts while it is open. A biometric-only prompt (`simplePrompt`, or `authenticateWithOptions` without `allowDeviceCredentials`) that is asked for during a lockout rejects with `BIOMETRY_NOT_AVAILABLE`. A prompt that allows the device credential shows the passcode. | `BIOMETRIC_LOCKOUT`, `BIOMETRIC_LOCKOUT_PERMANENT` | |
| Nothing enrolled | `BIOMETRY_NOT_ENROLLED` from `isSensorAvailable`. A biometric-only prompt (`simplePrompt`, or `authenticateWithOptions` without `allowDeviceCredentials`) rejects with `BIOMETRY_NOT_AVAILABLE`. A prompt that allows the device credential shows the passcode. | `NO_BIOMETRICS_ENROLLED` from `authenticateWithOptions`. Signing with a biometric-only key reports `SIGNATURE_CREATION_FAILED` when removing the biometrics invalidated the key, and otherwise `BIOMETRIC_NOT_AVAILABLE` from its check before the prompt. A key that allows the device credential asks for that credential, unless `disableDeviceFallback` is set for the signature, and a prompt-free key signs with no biometric at all. `simplePrompt` asks for the device credential instead. | `BiometricErrorNoneEnrolled` |
| No sensor, or it cannot be used now | `BIOMETRY_NOT_AVAILABLE`. From a prompt it is the code for every reason the prompt cannot start. | `NO_BIOMETRIC_HARDWARE`, `BIOMETRIC_UNAVAILABLE`; from signing also `BIOMETRIC_NOT_AVAILABLE`, for any failed check before the prompt | `BiometricErrorNoHardware`, `BiometricErrorHwUnavailable`, `BiometricErrorSecurityUpdateRequired`, `BiometricErrorUnsupported`, `BiometricStatusUnknown` |
| No device passcode or screen lock | `PASSCODE_NOT_SET` from `isSensorAvailable`. A prompt rejects with `BIOMETRY_NOT_AVAILABLE`, with or without `allowDeviceCredentials`. | `NO_DEVICE_CREDENTIAL` | read `isDeviceSecure` |
| No screen to show the prompt on | | `ACTIVITY_ERROR` (`simplePrompt`), `NO_ACTIVITY` (`authenticateWithOptions`), `ACTIVITY_NOT_AVAILABLE` (signing) | |
| The face or finger did not match | `AUTHENTICATION_FAILED` | none: the prompt stays open for another try | |
| Anything else | `UNKNOWN_ERROR` | `BIOMETRIC_ERROR`, `PROMPT_ERROR` | |

iOS does not send `TOUCH_ID_NOT_AVAILABLE`, `TOUCH_ID_NOT_ENROLLED` or `TOUCH_ID_LOCKOUT` today, although the native source names them. A Touch ID device reports the `BIOMETRY_…` codes of the table. The helper below maps the three names as well, so that it stays right if a later version sends them.

The complete list for every function: https://sbaiahmed1.github.io/react-native-biometrics/docs/api/error-codes

## A helper that reads both styles

Copy this into the app. It takes a caught error or an `errorCode` string and returns one meaning for both platforms.

```ts
export type BiometricFailure =
  | 'cancelled' // user or system dismissed the prompt: say nothing
  | 'fallback' // iOS: the user tapped the fallback button
  | 'lockout' // too many failed attempts
  | 'not-enrolled' // sensor present, nothing enrolled
  | 'no-passcode' // no device PIN, pattern or passcode
  | 'unavailable' // no sensor, sensor busy, or Face ID switched off for the app
  | 'not-linked' // native module missing: Expo Go or a stale build
  | 'failed'; // anything else

/** Accepts a caught error (reads `.code`) or an `errorCode` string from a result. */
export function biometricFailure(errorOrCode: unknown): BiometricFailure {
  const code =
    typeof errorOrCode === 'string'
      ? errorOrCode
      : typeof errorOrCode === 'object' &&
          errorOrCode !== null &&
          'code' in errorOrCode
        ? String(errorOrCode.code)
        : undefined;

  switch (code) {
    case 'USER_CANCEL': // iOS
    case 'SYSTEM_CANCEL':
    case 'USER_CANCELED': // Android
    case 'SYSTEM_CANCELED':
      return 'cancelled';
    case 'BIOMETRIC_TIMEOUT': // Android: the prompt closed by itself after a while
      return 'failed';
    case 'USER_FALLBACK': // iOS
      return 'fallback';
    case 'BIOMETRY_LOCKOUT': // iOS
    case 'TOUCH_ID_LOCKOUT': // iOS names the three TOUCH_ID codes but does not send them today
    case 'BIOMETRIC_LOCKOUT': // Android
    case 'BIOMETRIC_LOCKOUT_PERMANENT':
      return 'lockout';
    case 'BIOMETRY_NOT_ENROLLED': // iOS
    case 'TOUCH_ID_NOT_ENROLLED':
    case 'NO_BIOMETRICS_ENROLLED': // Android prompts
    case 'BiometricErrorNoneEnrolled': // Android isSensorAvailable
      return 'not-enrolled';
    case 'PASSCODE_NOT_SET': // iOS
    case 'NO_DEVICE_CREDENTIAL': // Android
      return 'no-passcode';
    case 'BIOMETRY_NOT_AVAILABLE': // iOS
    case 'TOUCH_ID_NOT_AVAILABLE':
    case 'NO_BIOMETRIC_HARDWARE': // Android prompts
    case 'BIOMETRIC_UNAVAILABLE':
    case 'BIOMETRIC_NOT_AVAILABLE': // Android signing: any reason, also nothing enrolled
    case 'BiometricErrorNoHardware': // Android isSensorAvailable
    case 'BiometricErrorHwUnavailable':
    case 'BiometricErrorSecurityUpdateRequired':
    case 'BiometricErrorUnsupported':
    case 'BiometricStatusUnknown':
      return 'unavailable';
    case 'NATIVE_MODULE_UNAVAILABLE':
      return 'not-linked';
    default:
      return 'failed';
  }
}
```

## What to do for each kind of failure

| Kind | Response |
|---|---|
| `cancelled` | Nothing. The user chose to stop; leave them on the same screen. |
| `fallback` | Show the app's own alternative, such as the password form. |
| `lockout` | Offer the alternative. On Android `BIOMETRIC_LOCKOUT` clears by itself after a while, and `BIOMETRIC_LOCKOUT_PERMANENT` clears when the user unlocks the device with their PIN, pattern or password. On iOS `BIOMETRY_LOCKOUT` clears when the user enters the passcode. |
| `not-enrolled` | Offer the alternative, and optionally a route to the system settings. |
| `no-passcode` | Explain that the device needs a screen lock before biometrics can be used. |
| `unavailable` | Hide the biometric option. On iOS this is also what a user sees after declining the Face ID permission; `Linking.openSettings()` takes them to the switch. From an iOS prompt it can also mean nothing enrolled or a lockout, and from Android signing it can mean nothing enrolled. Call `isSensorAvailable()` for the reason. On Android that call does not explain every signing failure: with only weak biometrics set up it answers `available: true` with `biometricStrength: 'weak'`, and those cannot unlock a key. A key created with `allowDeviceCredentials: true` can still sign there with the device credential, as long as `disableDeviceFallback` is not set for that signature. |
| `not-linked` | A build problem, not a user problem. Log it loudly in development. |
| `failed` | A neutral "could not confirm, try again". This is also where an Android prompt that timed out arrives: nobody chose to stop, so say that it can be tried again. |

`error.message` and `result.error` hold the native message, in English or the system language. Log them; don't parse them and don't show them to users.

## Codes from keys and signing

Same on both platforms: `KEY_NOT_FOUND`, `KEY_ALREADY_EXISTS`, `KEY_REQUIRES_AUTHENTICATION`, `INVALID_INPUT`, `INVALID_INPUT_ENCODING`, `INVALID_ALGORITHM`, `UNSUPPORTED_ALGORITHM`, `SIGNATURE_CREATION_FAILED`.

| Code | Platform | Meaning |
|---|---|---|
| `KEY_REQUIRES_AUTHENTICATION` | Both | `sign()` was called on a protected key. Use `signWithOptions()`. On iOS also from `getPublicKey()`. |
| `INVALID_ALGORITHM` | Both | `sign()`: the algorithm does not match the key type. |
| `UNSUPPORTED_ALGORITHM` | Both | `sign()`: the key cannot use that digest, for example SHA-512 on an Android StrongBox key. |
| `INVALID_INPUT_ENCODING` | Both | `inputEncoding` is base64 and `data` could not be decoded. iOS sends it for any input that is not standard base64. Android sends it only for some malformed input, such as bad padding: it skips characters outside the alphabet, so base64url input can be signed as other bytes with `success: true`. |
| `BIOMETRY_CURRENT_SET_CHANGED` | iOS | Enrollment changed since a `Strong` key was created. Recreate the key. It arrives only while the library has its record of the enrolled biometrics for the key. Without that record, for example after a reinstall, signing fails with another code. |
| `SIGNATURE_CREATION_FAILED` | Both | Signing failed. On Android this is also the only sign of an invalidated key. On iOS it can be one too, when `BIOMETRY_CURRENT_SET_CHANGED` does not arrive. `isKeyValid()` resolving `false` means the key is missing or invalidated, and in both cases it has to be set up again. When it resolves `true`, or on 1.0.0 where it does not exist, set the key up again when the failure repeats. |
| `KEY_USER_NOT_AUTHENTICATED` | Android | Keystore refused after a successful prompt. Ask the user to try again; if it persists on a device, see `useStrongBox` in [keys-and-signing.md](keys-and-signing.md). |
| `SIGNATURE_OPERATION_EXPIRED` | Android | The prompt stayed open too long, twice. Ask the user to try again. |
| `KEY_TYPE_NOT_SUPPORTED` | Both | The device cannot create an `mldsa65` key. Create an `'ec256'` key, or tell the user. |
| `CREATE_KEYS_ERROR` | Android | Any other creation failure. Messages include "At least one biometric must be enrolled" and "allowDeviceCredentials requires Android API 30+". |
| `KEY_CREATION_FAILED`, `PUBLIC_KEY_EXTRACTION_FAILED`, `KEY_EXPORT_FAILED`, `INVALID_PARAMETERS`, `ACCESS_CONTROL_CREATION_FAILED` | iOS | Creation failures. After the two public-key codes a key can be left under the alias, so create it again or delete it. |

## Things that surprise

- **iOS prompts hide the reason.** When the pre-check fails, `simplePrompt` and `authenticateWithOptions` reject with `BIOMETRY_NOT_AVAILABLE` whatever the cause, including nothing enrolled, no passcode and a lockout that already exists. Call `isSensorAvailable()` for the specific code.
- **iOS signing reports fewer codes on a device than on the Simulator.** When the prompt fails, a device reports `USER_CANCEL`, `AUTHENTICATION_FAILED`, `KEY_ACCESS_FAILED` or `SIGNATURE_CREATION_FAILED`. The Simulator takes a different path and reports the prompt codes. Treat every `success: false` as "not signed", and test the error handling on a physical device.
- **The constant is not exported.** Compare with the string `'NATIVE_MODULE_UNAVAILABLE'`.
- **A missing `data` throws synchronously.** The signing functions read `data.length` before they return a promise, so `undefined` is a `TypeError`, not a rejection.
