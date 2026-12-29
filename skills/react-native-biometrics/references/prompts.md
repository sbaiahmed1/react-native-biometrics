# Availability checks and prompts

## Contents

- `isSensorAvailable`
- `simplePrompt` or `authenticateWithOptions`
- `authenticateWithOptions` options on each platform
- What a successful result contains
- Rules for showing a prompt

## `isSensorAvailable`

It never prompts, and it resolves whether or not biometrics can be used. Call it when the screen appears and again when the app returns to the foreground: enrollment changes in the system settings, outside the app.

```ts
const sensor = await isSensorAvailable(); // Android: add { biometricStrength } to ask for one class
```

| Field | iOS | Android |
|---|---|---|
| `available` | Biometrics can be used now | Biometrics can be used now, at the requested strength or a weaker one (see `biometricStrength`) |
| `biometryType` | `'FaceID'`, `'TouchID'` or `'OpticID'`; `'None'` when unavailable | `'Biometrics'` when available; missing when not |
| `biometricStrength` | Missing | `'strong'` or `'weak'`: the class that is actually usable |
| `fallbackUsed` | Missing | Present when strong was requested and only weak is usable. Test it for truthiness; the value is not a boolean. |
| `isDeviceSecure` | A passcode is set | A screen lock is set |
| `errorCode`, `error` | Why it is unavailable | Why it is unavailable |

What follows from this:

- **Wording.** Android cannot tell a face from a fingerprint, so label by type on iOS and fall back to a neutral word: `BIOMETRY_NAMES[sensor.biometryType] ?? 'Biometrics'`. `BiometryTypes` is exported for the comparison.
- **Keys on Android need strong biometrics.** `available: true` with `biometricStrength: 'weak'` means prompts work and key creation will not. Test `sensor.biometricStrength !== BiometricStrength.Weak`, which is also true on iOS where the field is missing.
- **The Face ID permission.** The first Face ID use shows a system alert. If the user declines, the result is `available: false` with `BIOMETRY_NOT_AVAILABLE`, and only the Settings app can turn it back on (`Linking.openSettings()`).

## `simplePrompt` or `authenticateWithOptions`

Use `authenticateWithOptions` unless a bare presence check is enough.

`simplePrompt(message)` takes one string and no fallback option:

- iOS: biometrics only. The message is the reason text.
- Android: the message is the dialog title and the cancel button always reads "Cancel". When no biometric of the requested class can be used, it shows the PIN, pattern or password prompt instead and resolves the same `{ success: true }`. Nothing in the result says which one the user passed.

Both functions reject on every failure. See [errors.md](errors.md).

## `authenticateWithOptions` options on each platform

| Option | iOS | Android |
|---|---|---|
| `title` | First line of the reason text. Default "Biometric Authentication". | Dialog title. Same default. |
| `subtitle`, `description` | Added to the reason text on new lines | Dialog subtitle (default "Please verify your identity") and description |
| `cancelLabel` | Cancel button | Cancel button. Ignored when device credentials are allowed, because Android then supplies its own. |
| `fallbackLabel` | Title of the fallback button | Ignored |
| `allowDeviceCredentials` (default `false`) | `true` lets the passcode stand in | `true` lets the PIN, pattern or password stand in |
| `disableDeviceFallback` | Only hides the fallback button | With `allowDeviceCredentials: true`, turns the credential off again |
| `biometricStrength` | Ignored | `Weak` accepts Class 2. `Strong` or unset prefers Class 3 and falls back to Class 2 when that is all the device has. |
| `returnAuthType` | Adds `authType` to the result | Adds `authType` to the result |

To get the same behavior on both platforms:

- **Biometrics only:** leave `allowDeviceCredentials` at `false`.
- **Passcode allowed:** set `allowDeviceCredentials: true` and leave `disableDeviceFallback` unset.

`Strong` is a preference on Android, not a requirement. When Class 3 is required, check `result.biometricStrength === 'strong'` after the prompt.

## What a successful result contains

```ts
const result = await authenticateWithOptions({ title: 'Confirm', returnAuthType: true });
// iOS:     { success: true, authType }
// Android: { success: true, authType, biometricStrength, fallbackUsed? }
```

- `authType` appears only with `returnAuthType: true`. Compare with the `AuthType` enum.
  - Android reports what happened: `AuthType.DeviceCredentials` or `AuthType.Biometrics`.
  - iOS reports the device's sensor (`FaceID`, `TouchID`, `OpticID`), also when the user typed the passcode. Don't use it on iOS to decide whether a biometric was used.
- `biometricStrength` (Android) is `'strong'`, `'weak'`, or `'unavailable'` when the user passed with the device credential and no biometric is enrolled.
- `simplePrompt` resolves `{ success: true }` and nothing else.

## Rules for showing a prompt

- **One at a time.** Keep a pending flag and disable the trigger while a call is in flight. The library does not queue prompts, and on Android a second prompt can leave the first promise pending forever.
- **Only in the foreground.** Start a prompt from a user action or after the app has become active. On Android a prompt requested while the app is in the background may never settle, so don't fire one from a timer or a push handler.
- **Never empty text.** An empty `title`, `promptMessage` or `cancelLabel` makes Android reject with an error that has no library code. Pass real strings, and don't pass `null`.
- **Say what is being approved in your own UI.** Face ID shows little or none of the prompt text, and iOS folds title, subtitle and description into one reason string.
- **A prompt cannot be cancelled from code.** Plan the flow so it does not need to be.
- **Localize the text.** The strings you pass are shown as they are. `simplePrompt` on Android keeps an English "Cancel", which is one more reason to use `authenticateWithOptions`.
