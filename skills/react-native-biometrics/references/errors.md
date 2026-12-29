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
| `simplePrompt`, `authenticateWithOptions` | Rejection, `error.code` | They resolve only with `{ success: true }`. The `error` and `errorCode` fields on the result type are never filled. |
| `createKeys`, `createKeysWithOptions` | Rejection, `error.code` | `KEY_ALREADY_EXISTS` on both platforms. Android uses `CREATE_KEYS_ERROR` for every other creation failure; the message says which. |
| `deleteKeys` | Rejection, `error.code` | Resolves `{ success: true }` also when there was no key. It never resolves `success: false`. |
| `getPublicKey` | Rejection, `error.code` | `KEY_NOT_FOUND` on both. iOS: `KEY_REQUIRES_AUTHENTICATION` for a protected key. |
| `isKeyValid` | Resolves a boolean; rejects when the state is unknown | A rejection means "retry later", not "invalid". Android: `IS_KEY_VALID_ERROR`. iOS: a Keychain code, or `BIOMETRY_LOCKOUT` during a lockout. |
| `getAllKeys`, `configureKeyAlias` | Rejection, `error.code` | |
| `isSensorAvailable` | Resolved `{ available: false, errorCode, error }` | |
| `signWithOptions`, `verifyKeySignature`, `sign` | Resolved `{ success: false, errorCode, error }` | Includes a cancelled prompt and a missing key. |
| `keyExists` | Resolves a boolean | `false` also when the lookup itself fails. |
| `getKeyAttributes` | Resolved `{ exists: false, error? }` | |
| `validateSignature` | Resolved `{ valid: false, error }` | No code. |
| `validateKeyIntegrity` | Resolved | Treat anything other than `valid === true` as a failure; some failure results leave `valid` out. |
| `sha256` | Resolved `{ hash: '', error }` | |
| `getDeviceIntegrityStatus` | Resolved, with an `error` field | |
| Every native call | Rejection with `NATIVE_MODULE_UNAVAILABLE` | The module is not in the build. |

## The same condition under different codes

| Meaning | iOS | Android prompts and signing | Android `isSensorAvailable` |
|---|---|---|---|
| The user dismissed the prompt | `USER_CANCEL` | `USER_CANCELED` | |
| The system dismissed it (app went to the background) | `SYSTEM_CANCEL` | `SYSTEM_CANCELED` | |
| The user tapped the fallback button | `USER_FALLBACK` | | |
| The prompt timed out | | `BIOMETRIC_TIMEOUT` | |
| Too many failed attempts | `BIOMETRY_LOCKOUT` | `BIOMETRIC_LOCKOUT`, `BIOMETRIC_LOCKOUT_PERMANENT` | |
| Nothing enrolled | `BIOMETRY_NOT_ENROLLED` | `NO_BIOMETRICS_ENROLLED` | `BiometricErrorNoneEnrolled` |
| No sensor, or it cannot be used now | `BIOMETRY_NOT_AVAILABLE` | `NO_BIOMETRIC_HARDWARE`, `BIOMETRIC_UNAVAILABLE`; from signing also `BIOMETRIC_NOT_AVAILABLE` | `BiometricErrorNoHardware`, `BiometricErrorHwUnavailable`, `BiometricErrorSecurityUpdateRequired`, `BiometricErrorUnsupported`, `BiometricStatusUnknown` |
| No device passcode or screen lock | `PASSCODE_NOT_SET` | `NO_DEVICE_CREDENTIAL` | read `isDeviceSecure` |
| No screen to show the prompt on | | `ACTIVITY_ERROR` (`simplePrompt`), `NO_ACTIVITY` (`authenticateWithOptions`), `ACTIVITY_NOT_AVAILABLE` (signing) | |
| The face or finger did not match | `AUTHENTICATION_FAILED` | none: the prompt stays open for another try | |
| Anything else | `UNKNOWN_ERROR` | `BIOMETRIC_ERROR`, `PROMPT_ERROR` | |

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
    case 'BIOMETRIC_TIMEOUT':
      return 'cancelled';
    case 'USER_FALLBACK': // iOS
      return 'fallback';
    case 'BIOMETRY_LOCKOUT': // iOS
    case 'BIOMETRIC_LOCKOUT': // Android
    case 'BIOMETRIC_LOCKOUT_PERMANENT':
      return 'lockout';
    case 'BIOMETRY_NOT_ENROLLED': // iOS
    case 'NO_BIOMETRICS_ENROLLED': // Android prompts
    case 'BiometricErrorNoneEnrolled': // Android isSensorAvailable
      return 'not-enrolled';
    case 'PASSCODE_NOT_SET': // iOS
    case 'NO_DEVICE_CREDENTIAL': // Android
      return 'no-passcode';
    case 'BIOMETRY_NOT_AVAILABLE': // iOS
    case 'NO_BIOMETRIC_HARDWARE': // Android prompts
    case 'BIOMETRIC_UNAVAILABLE':
    case 'BIOMETRIC_NOT_AVAILABLE': // Android signWithOptions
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
| `lockout` | Offer the alternative. A short lockout clears by itself; a permanent one clears when the user unlocks the device with their passcode. |
| `not-enrolled` | Offer the alternative, and optionally a route to the system settings. |
| `no-passcode` | Explain that the device needs a screen lock before biometrics can be used. |
| `unavailable` | Hide the biometric option. On iOS this is also what a user sees after declining the Face ID permission; `Linking.openSettings()` takes them to the switch. |
| `not-linked` | A build problem, not a user problem. Log it loudly in development. |
| `failed` | A neutral "could not confirm, try again". |

`error.message` and `result.error` hold the native message, in English or the system language. Log them; don't parse them and don't show them to users.

## Codes from keys and signing

Same on both platforms: `KEY_NOT_FOUND`, `KEY_ALREADY_EXISTS`, `KEY_REQUIRES_AUTHENTICATION`, `INVALID_INPUT`, `INVALID_INPUT_ENCODING`, `INVALID_ALGORITHM`, `UNSUPPORTED_ALGORITHM`, `SIGNATURE_CREATION_FAILED`.

| Code | Platform | Meaning |
|---|---|---|
| `KEY_REQUIRES_AUTHENTICATION` | Both | `sign()` was called on a protected key. Use `signWithOptions()`. On iOS also from `getPublicKey()`. |
| `INVALID_ALGORITHM` | Both | `sign()`: the algorithm does not match the key type. |
| `UNSUPPORTED_ALGORITHM` | Both | `sign()`: the key cannot use that digest, for example SHA-512 on an Android StrongBox key. |
| `INVALID_INPUT_ENCODING` | Both | `inputEncoding` is base64 and `data` is not valid standard base64. |
| `BIOMETRY_CURRENT_SET_CHANGED` | iOS | Enrollment changed since a `Strong` key was created. Recreate the key. |
| `SIGNATURE_CREATION_FAILED` | Both | Signing failed. On Android this is also the only sign of an invalidated key; `isKeyValid()` tells the two apart. |
| `KEY_USER_NOT_AUTHENTICATED` | Android | Keystore refused after a successful prompt. Ask the user to try again; if it persists on a device, see `useStrongBox` in [keys-and-signing.md](keys-and-signing.md). |
| `SIGNATURE_OPERATION_EXPIRED` | Android | The prompt stayed open too long, twice. Ask the user to try again. |
| `CREATE_KEYS_ERROR` | Android | Any creation failure. Messages include "At least one biometric must be enrolled" and "allowDeviceCredentials requires Android API 30+". |
| `KEY_CREATION_FAILED`, `INVALID_PARAMETERS`, `ACCESS_CONTROL_CREATION_FAILED` | iOS | Creation failures. |

## Things that surprise

- **iOS prompts hide the reason.** When the pre-check fails, `simplePrompt` and `authenticateWithOptions` reject with `BIOMETRY_NOT_AVAILABLE` whatever the cause, including nothing enrolled and a lockout. Call `isSensorAvailable()` for the specific code.
- **iOS signing reports fewer codes on a device than on the Simulator.** A device reports `USER_CANCEL`, `AUTHENTICATION_FAILED`, `KEY_ACCESS_FAILED` or `SIGNATURE_CREATION_FAILED`. The Simulator takes a different path and reports the prompt codes. Treat every `success: false` as "not signed", and test the error handling on a physical device.
- **The constant is not exported.** Compare with the string `'NATIVE_MODULE_UNAVAILABLE'`.
- **A missing `data` throws synchronously.** The signing functions read `data.length` before they return a promise, so `undefined` is a `TypeError`, not a rejection.
