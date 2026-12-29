---
title: Troubleshooting
---

## Common Issues

### Expo

- **`NATIVE_MODULE_UNAVAILABLE`**: The native module isn't in the running binary. Expo Go can't load it, so use a development build (`npx expo run:ios`, `npx expo run:android`, or EAS Build). If you're already on a development build, rebuild it after installing or upgrading the library.

### iOS

- **`BIOMETRY_NOT_AVAILABLE`** (from a prompt): The prompt cannot be shown, whatever the reason. Call `isSensorAvailable()` and read its `errorCode` for the reason
- **`BIOMETRY_NOT_ENROLLED`** (from `isSensorAvailable()`): Set up Face ID, Touch ID or Optic ID in the device settings
- **`PASSCODE_NOT_SET`** (from `isSensorAvailable()`): The device must have a passcode
- **Build errors**: Make sure the iOS deployment target is 15.1 or higher

### Android

- **`BiometricErrorNoHardware` or `BiometricErrorNoneEnrolled`** (from `isSensorAvailable()`), **`NO_BIOMETRIC_HARDWARE` or `NO_BIOMETRICS_ENROLLED`** (from a prompt): Check that the device has a biometric sensor and that a biometric is enrolled
- **Build errors**: Make sure `minSdkVersion` is 24 or higher (the library's default). The library adds the `androidx.biometric` dependency itself.
- **Permission denied**: Check that the app's merged manifest has the `USE_FINGERPRINT` and `USE_BIOMETRIC` permissions. The `androidx.biometric` dependency adds both, so they are missing only when the app's own manifest removes them.
- **Face unlock is not offered when signing**: Android only lets Class 3 (strong) biometrics or the device credential unlock a Keystore key, and a `BiometricPrompt` carrying a `CryptoObject` rejects Class 2 (weak) biometrics. Camera-based face unlock is Class 2 on most phones, so `signWithOptions()` cannot use it, whatever `biometricStrength` you pass. The prompt offers the Class 3 biometrics enrolled on the phone (fingerprint, iris, or Class 3 face) and, when the key allows it, the device credential. See [`signWithOptions()`](./api/key-integrity.md#signwithoptions) for the prompt-then-sign alternative.

### Native crash on 32-bit Android (armeabi-v7a) release builds

Version 1.0 of the library requires React Native 0.81 or later, which the table below lists as not affected.

If your app crashes on startup on 32-bit devices in release builds with a backtrace pointing at `JavaTurboModule::setEventEmitterCallback` / `NativeReactNativeBiometricsSpecJSI`, this is a React Native core bug ([facebook/react-native#51628](https://github.com/facebook/react-native/issues/51628)), not a bug in this library. RN used an unsafe variadic JNI call that misreads the stack on 32-bit ABIs; it is triggered by any TurboModule that declares an event emitter (this library's `onBiometricChange`). See [issue #89](https://github.com/sbaiahmed1/react-native-biometrics/issues/89) for the full analysis.

**Fix**: upgrade React Native to a version containing [the upstream fix](https://github.com/facebook/react-native/pull/51695):

| RN line | Affected | Fixed in |
|---|---|---|
| ≤ 0.78.x | all | never backported — upgrade to 0.79.6+ |
| 0.79.x | 0.79.0 – 0.79.5 | 0.79.6 |
| 0.80.x | 0.80.0 | 0.80.1 |
| 0.81.x and later | — | not affected |

## Debug Mode

Enable debug mode to get detailed logs:

```typescript
import {
  isSensorAvailable,
  setDebugMode,
} from '@sbaiahmed1/react-native-biometrics';

if (__DEV__) {
  // Enable debug logging
  await setDebugMode(true);

  // Perform operations - check console for detailed logs
  const result = await isSensorAvailable();

  // Disable when done
  await setDebugMode(false);
}
```

## Getting Help

1. Check the sections above
2. Run diagnostic tests using `getDiagnosticInfo()` and `runBiometricTest()`
3. Enable debug mode for detailed logging
4. Search existing [GitHub issues](https://github.com/sbaiahmed1/react-native-biometrics/issues)
5. Create a new issue with:
   - Device information
   - OS version
   - Library version
   - Debug logs
   - Minimal reproduction code
