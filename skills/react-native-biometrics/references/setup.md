# Setup, builds and tests

## Contents

- Requirements
- Expo
- Bare React Native
- When the native module is missing
- Web and other platforms without the module
- Mocking in Jest
- Simulators and emulators
- Coming from `react-native-biometrics`

## Requirements

| | Minimum |
|---|---|
| React Native | 0.81, with the new architecture. Apps on the old architecture stay on library 0.17.x. |
| Expo | SDK 54, in a development build |
| iOS | 15.1 |
| Android | `minSdkVersion` 24 |

```bash
npm install @sbaiahmed1/react-native-biometrics
```

The package contains native code. After installing or upgrading it, rebuild the app; a JavaScript reload is not enough.

## Expo

Add the config plugin to `app.json` or `app.config.js`. It writes `NSFaceIDUsageDescription` on iOS and adds the `USE_BIOMETRIC` and `USE_FINGERPRINT` permissions on Android.

```json
{
  "expo": {
    "plugins": [
      [
        "@sbaiahmed1/react-native-biometrics",
        {
          "faceIDPermission": "Allow $(PRODUCT_NAME) to use Face ID to confirm it is you"
        }
      ]
    ]
  }
}
```

- `faceIDPermission` is the only option. Leave it out for a generic default, or pass `false` to leave `Info.plist` alone when the text is set through `ios.infoPlist`.
- Write the text for the user: it is shown in the system permission alert.
- **Expo Go cannot load the library.** Use a development build: `npx expo run:ios`, `npx expo run:android` or EAS Build.
- A plugin change needs `npx expo prebuild`. `expo run:*` runs prebuild only when the native folders are missing, so an existing `ios/` or `android/` folder keeps the old settings.
- Remove `"newArchEnabled": false` if the app config has it.

## Bare React Native

**iOS.** Add the usage description to `Info.plist`, then install pods:

```xml
<key>NSFaceIDUsageDescription</key>
<string>Use Face ID to confirm it is you</string>
```

```bash
cd ios && pod install
```

The library does not check for this key. Without it, iOS refuses Face ID and ends the app when the prompt is requested, so a missing key looks like a crash on Face ID devices only.

With React Native 0.88 or later and Swift Package Manager, run `npx react-native spm` in place of `pod install`. The usage description is still required.

**Android.**

- Permissions: `USE_BIOMETRIC` and `USE_FINGERPRINT` reach the app through the `androidx.biometric` dependency. Declaring them in `AndroidManifest.xml` as well is harmless.
- The prompt needs a `FragmentActivity`. `ReactActivity` is one; a custom host activity in a brownfield app must be one too.
- If the build stops with "requires libraries and applications that depend on it to compile against version 36.1 or later", raise `compileSdkVersion` to 37 in the `ext` block of the **root** `android/build.gradle`. In Expo, set it with `expo-build-properties`. Changing only `android/app/build.gradle` leaves the library module on the old value.
- If a release build with R8 cannot find the module, add:

```text
-keep class androidx.biometric.** { *; }
-keep class com.sbaiahmed1.reactnativebiometrics.** { *; }
```

## When the native module is missing

In Expo Go, or in an app that was not rebuilt after installing:

- The import works.
- Every call that needs native code rejects with an error whose `code` is `'NATIVE_MODULE_UNAVAILABLE'`. That includes `isSensorAvailable()`, which otherwise never rejects.
- These still work, because they are JavaScript only: `subscribeToBiometricChanges()` (it never fires), `configure({})`, `getLogs()`, `clearLogs()`, the logger functions, and every enum and constant.

So a successful import, or a subscription that was created, says nothing about whether biometrics work. The fix is a rebuild, not a code change.

## Web and other platforms without the module

Calls reject with `NATIVE_MODULE_UNAVAILABLE` there too. Guard features with `Platform.OS`. Code that must not load `react-native` at all can take the enums and types from the subpath:

```ts
import { AuthType, BiometricStrength, BiometryTypes } from '@sbaiahmed1/react-native-biometrics/types';
```

It exports only `AuthType`, `BiometricStrength`, `BiometryTypes` and the `BiometryType` type. `InputEncoding` and `SignatureAlgorithm` come from the package root.

## Mocking in Jest

The package ships no mock. Without one, the import works under the React Native Jest preset and native calls reject with `NATIVE_MODULE_UNAVAILABLE`.

Put this in the Jest setup file. It keeps the real enums and replaces the calls, with the shapes the native module returns:

```js
jest.mock('@sbaiahmed1/react-native-biometrics', () => {
  const actual = jest.requireActual('@sbaiahmed1/react-native-biometrics');
  const resolves = (value) => jest.fn(() => Promise.resolve(value));
  return {
    __esModule: true,
    ...actual, // real enums, BiometryTypes and logger helpers
    isSensorAvailable: resolves({ available: true, biometryType: 'FaceID', isDeviceSecure: true }),
    simplePrompt: resolves({ success: true }),
    authenticateWithOptions: resolves({ success: true }),
    createKeys: resolves({ publicKey: 'BASE64_SPKI_DER' }),
    createKeysWithOptions: resolves({ publicKey: 'BASE64_SPKI_DER' }),
    keyExists: resolves(true),
    isKeyValid: resolves(true), // releases after 1.0.0
    getPublicKey: resolves({ publicKey: 'BASE64_SPKI_DER', keyType: 'ec256' }),
    deleteKeys: resolves({ success: true }),
    signWithOptions: resolves({ success: true, signature: 'BASE64_SIGNATURE' }),
    sign: resolves({ success: true, signature: 'BASE64_SIGNATURE' }),
    startBiometricChangeDetection: resolves(undefined),
    stopBiometricChangeDetection: resolves(undefined),
    subscribeToBiometricChanges: jest.fn(() => ({ remove: jest.fn() })),
  };
});
```

Anything not listed stays real and rejects with `NATIVE_MODULE_UNAVAILABLE`.

Failures come in the two styles the library uses. Test both:

```js
const rejection = (code) => Object.assign(new Error(code), { code });

// A cancelled prompt REJECTS (iOS 'USER_CANCEL', Android 'USER_CANCELED').
jest.mocked(authenticateWithOptions).mockRejectedValueOnce(rejection('USER_CANCELED'));

// A cancelled signature RESOLVES with success: false.
jest.mocked(signWithOptions).mockResolvedValueOnce({ success: false, errorCode: 'USER_CANCEL' });

// No biometrics RESOLVES with available: false.
jest.mocked(isSensorAvailable).mockResolvedValueOnce({
  available: false,
  biometryType: 'None',
  errorCode: 'BIOMETRY_NOT_ENROLLED',
  isDeviceSecure: true,
});

// Expo Go or a stale build.
jest.mocked(isSensorAvailable).mockRejectedValueOnce(rejection('NATIVE_MODULE_UNAVAILABLE'));
```

With `resetMocks: true` in the Jest config, the implementations are cleared between tests; set them again in `beforeEach`.

## Simulators and emulators

**iOS Simulator.** In the Simulator menu choose Features, then Face ID, then Enrolled. Answer a prompt with Matching Face or Non-matching Face from the same menu. On newer Xcode versions the same items sit under the Device menu.

**Android emulator.** Set a PIN, enroll a fingerprint in the system settings, and touch the sensor from the host:

```bash
adb -e emu finger touch 1
```

What a simulator cannot show:

- The iOS Simulator has no Secure Enclave. Keys are software keys there, and `hardwareBacked` reads `false`.
- Signing errors follow a different code path on the iOS Simulator than on a device, so the codes differ. See [errors.md](errors.md).
- Lockout and "a new finger invalidates the key" are not reliable on simulators.
- `getDeviceIntegrityStatus()` can report an emulator or simulator as compromised.

Test cancel, lockout, key invalidation and the device-integrity result on physical devices before shipping.

## Coming from `react-native-biometrics`

The unscoped package by SelfLender used a class. This package uses functions, and some of them report failure differently from what code written for the old one expects.

| Old call | Use here | Watch for |
|---|---|---|
| `new ReactNativeBiometrics({ allowDeviceCredentials })` | No instance | Pass `allowDeviceCredentials` per call: to `authenticateWithOptions`, and to `createKeysWithOptions` for keys. |
| `rnBiometrics.isSensorAvailable()` | `isSensorAvailable()` | `BiometryTypes` is exported under the same name. Android reports `'Biometrics'`. |
| `simplePrompt({ promptMessage })` | `simplePrompt(message)` or `authenticateWithOptions({ title })` | The message is positional, and **a cancel rejects**. Code that only checks `result.success` needs a `try`/`catch`. |
| `biometricKeysExist()` | `keyExists(alias)`, which resolves a boolean | Not `validateKeyIntegrity`, which prompts. |
| `createKeys()` | `createKeysWithOptions({ keyAlias, keyType })` | The key type defaults differ per platform here. If the server verifies RSA signatures today, pass `keyType: 'rsa2048'`, or move to `'ec256'` and update the verifier. |
| `createSignature({ promptMessage, payload })` | `signWithOptions({ keyAlias, data: payload, promptTitle })` | It resolves `{ success, signature, errorCode }`, also on cancel. Check `success`. |
| `deleteKeys()` | `deleteKeys(alias)` | It resolves `{ success: true }` also when there was no key. |

Don't assume a key made by the old package can be used by this one. Create a new key and register its public key.
