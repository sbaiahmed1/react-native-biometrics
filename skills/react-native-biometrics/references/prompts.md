# Availability checks and prompts

## Contents

- `isSensorAvailable`
- `simplePrompt` or `authenticateWithOptions`
- `authenticateWithOptions` options on each platform
- What a successful result contains
- Rules for showing a prompt

## `isSensorAvailable`

It never prompts. When biometrics cannot be used it resolves `available: false` with an `errorCode`. Wrap it in `try`/`catch` like every other call: Android rejects with `BIOMETRIC_ERROR` when the check itself throws, and both platforms reject when the native module is missing. Call it when the screen appears and again when the app returns to the foreground: enrollment changes in the system settings, outside the app.

```ts
const sensor = await isSensorAvailable(); // call it without options: see `biometricStrength` below
```

| Field | iOS | Android |
|---|---|---|
| `available` | Biometrics can be used now | Biometrics can be used now, at the requested strength or a weaker one (see `biometricStrength`) |
| `biometryType` | `'FaceID'`, `'TouchID'` or `'OpticID'`, or `'Biometrics'` for a sensor of another type; `'None'` when unavailable | `'Biometrics'` when available; missing when not |
| `biometricStrength` | Missing | `'strong'` or `'weak'`, when `available` is true. The default call reports the best class that can be used. A call with `{ biometricStrength: BiometricStrength.Weak }` always reports `'weak'`, also on a device with strong biometrics. |
| `fallbackUsed` | Missing | Present when strong was requested and only weak is usable. Test it for truthiness; the value is the string `'weak'`, not `true`. |
| `isDeviceSecure` | A passcode is set | A screen lock is set |
| `errorCode`, `error` | Why it is unavailable | Why it is unavailable |

What follows from this:

- **Wording.** Android cannot tell a face from a fingerprint, so label by type on iOS and fall back to a neutral word. Keep the labels in a map of your own, such as `const BIOMETRY_NAMES: Record<string, string> = { FaceID: 'Face ID', TouchID: 'Touch ID', OpticID: 'Optic ID' }`, and read it with `BIOMETRY_NAMES[sensor.biometryType ?? ''] ?? 'Biometrics'`. `BiometryTypes` is exported for comparisons.
- **Keys on Android need strong biometrics.** From the default call, `available: true` with `biometricStrength: 'weak'` means prompts work and creating a biometric-only key will not. A prompt-free key can still be created, and on Android 11 and later so can a key that allows the device credential. Test `sensor.available && sensor.biometricStrength !== BiometricStrength.Weak`. The strength alone is not enough: the field is missing when nothing can be used, and on iOS it is always missing, so the second half is true in both cases. Run this test on the default call only.
- **The Face ID permission.** The first Face ID use shows a system alert. If the user declines, the result is `available: false` with `BIOMETRY_NOT_AVAILABLE`, and only the Settings app can turn it back on (`Linking.openSettings()`).

## `simplePrompt` or `authenticateWithOptions`

Use `authenticateWithOptions` unless a bare presence check is enough.

`simplePrompt(message, options?)` takes the text and an optional `{ biometricStrength }`. It has no fallback option:

- iOS: biometrics only. The message is the reason text. `biometricStrength` is ignored.
- Android: the message is the dialog title and the cancel button always reads "Cancel". The prompt asks for the requested class, strong unless you pass `BiometricStrength.Weak`. When that class cannot be used, it asks for the device credential instead (PIN, pattern or password) and resolves the same `{ success: true }`. On Android 11 and later there is no step from strong to weak, so a phone with only a weak biometric gets the device-credential prompt although `isSensorAvailable()` answers `available: true`. On Android 10 and earlier that prompt accepts a weak biometric or the device credential. Nothing in the result says which one the user passed.

Both functions reject on every failure. See [errors.md](errors.md).

## `authenticateWithOptions` options on each platform

| Option | iOS | Android |
|---|---|---|
| `title` | First line of the reason text. Default "Biometric Authentication". | Dialog title. Same default. |
| `subtitle`, `description` | Added to the reason text on new lines | Dialog subtitle (default "Please verify your identity") and description |
| `cancelLabel` | Cancel button. A tap rejects with `USER_CANCEL`, whatever the label says. | Cancel button. A tap rejects with `USER_CANCELED`, whatever the label says. Ignored when device credentials are allowed and `disableDeviceFallback` is not set, because Android then supplies its own. |
| `fallbackLabel` | Title of the fallback button | Ignored |
| `allowDeviceCredentials` (default `false`) | `true` lets the passcode stand in | `true` lets the PIN, pattern or password stand in |
| `disableDeviceFallback` | Only hides the fallback button | With `allowDeviceCredentials: true`, turns the credential off again |
| `biometricStrength` | Ignored | `Weak` accepts Class 2. `Strong` or unset prefers Class 3 and falls back to Class 2 when that is all the device has. |
| `returnAuthType` | Adds `authType` to the result | Adds `authType` to the result |

To get the same behavior on both platforms:

- **Biometrics only:** leave `allowDeviceCredentials` at `false`.
- **Passcode allowed:** set `allowDeviceCredentials: true` and leave `disableDeviceFallback` unset.

`Strong` is a preference on Android, not a requirement. When Class 3 is required, leave `allowDeviceCredentials` at `false` and check `result.biometricStrength === 'strong'` after the prompt. The field is worked out before the prompt opens and does not say what the user used: with `allowDeviceCredentials: true` it keeps that value, `'strong'` or `'weak'`, after a PIN, and on Android 10 and earlier that prompt also accepts a weak biometric.

## What a successful result contains

```ts
const result = await authenticateWithOptions({ title: 'Confirm', returnAuthType: true });
// iOS:     { success: true, authType }
// Android: { success: true, authType, biometricStrength, fallbackUsed? }
```

- `authType` appears only with `returnAuthType: true`. Compare with the `AuthType` enum.
  - Android reports the method used: `AuthType.DeviceCredentials` or `AuthType.Biometrics`. It can also be `AuthType.Unknown` or `AuthType.None`, so treat only `AuthType.Biometrics` as a biometric.
  - iOS reports the device's biometric type (`FaceID`, `TouchID`, `OpticID`), also when the user typed the passcode. It can also be `AuthType.DeviceCredentials` or `AuthType.Biometrics`. Don't use it on iOS to decide whether a biometric was used.
- `biometricStrength` (Android) is `'strong'`, `'weak'`, or `'unavailable'` when no biometric could be used and the user passed with the device credential. The type lists only the first two, so widen the value to `string` before you compare it with `'unavailable'`.
- `simplePrompt` resolves `{ success: true }` and nothing else.

## Rules for showing a prompt

- **One at a time.** Keep a pending flag and disable the trigger while a call is in flight. The library does not queue prompts, and on Android a second prompt can leave the first promise pending forever.
- **Only in the foreground.** Start a prompt from a user action or after the app has become active. On Android a prompt requested while the app is in the background may never settle, so don't fire one from a timer or a push handler.
- **Never empty text.** Pass real strings for `title`, `promptMessage` and `cancelLabel`, and don't pass `null`. On Android an empty title or message rejects with an error that has no library code, and an empty `cancelLabel` can reject the same way or with `PROMPT_ERROR`. iOS refuses an empty prompt text too, and shows its own cancel text for an empty `cancelLabel`.
- **Say what is being approved in your own UI.** Face ID shows little or none of the prompt text, and iOS folds title, subtitle and description into one reason string.
- **A prompt cannot be cancelled from code.** Plan the flow so it does not need to be.
- **Localize the text.** The strings you pass are shown as they are. `simplePrompt` on Android keeps an English "Cancel", which is one more reason to use `authenticateWithOptions`.
