---
title: Debugging & Diagnostics
---

## `getDiagnosticInfo()`

Returns comprehensive diagnostic information about the device's biometric capabilities.

```typescript
const getDiagnosticInfo = (): Promise<DiagnosticInfo> => {
};

type DiagnosticInfo = {
  platform: string;                 // 'iOS' or 'Android'
  osVersion: string;                // Operating system version
  deviceModel: string;              // iOS: a generic name such as 'iPhone'.
                                    // Android: the manufacturer and model
  biometricCapabilities: string[];  // iOS: one item, such as ['FaceID'] or
                                    // ['None']. The library reads it without
                                    // checking a policy first, so do not take
                                    // ['None'] as proof that the device has
                                    // no sensor. Android: ['None'] when no
                                    // strong biometric can be used, else a list
                                    // set by the Android version, not by the
                                    // device's sensors
  securityLevel: string;            // iOS: always 'SecureHardware'. Android:
                                    // 'Software' when the system reports that a
                                    // security update is required or when the
                                    // check fails, else 'SecureHardware'. It is
                                    // not a test of where keys are stored
  keyguardSecure: boolean;          // Whether device lock is secure
  enrolledBiometrics: string[];     // iOS: the sensor type, such as ['FaceID'],
                                    // or []. Android: ['Biometric'] or []
  lastError?: string;               // iOS: why the keyguardSecure check failed,
                                    // or '' when it passed. Android: not set
}
```

## `runBiometricTest()`

Asks the operating system whether biometric authentication can be used and returns the answers. It never shows a prompt.

```typescript
const runBiometricTest = (): Promise<BiometricTestResult> => {
};

type BiometricTestResult = {
  success: boolean;                 // true when `errors` is empty. With no
                                    // biometrics enrolled, it is false on iOS
                                    // and true on Android
  results: {
    sensorAvailable: boolean;         // Whether biometrics can be used. Android:
                                      // strong (Class 3) biometrics only
    canAuthenticate: boolean;         // Authentication capability
    hardwareDetected: boolean;        // Hardware detection
    hasEnrolledBiometrics: boolean;   // iOS: the same value as sensorAvailable.
                                      // Android: false only when the system
                                      // reports that nothing is enrolled
    secureHardware: boolean;          // iOS: always true. Android: false when
                                      // the system reports that a security
                                      // update is required or when the check
                                      // fails. It is not a test of where keys
                                      // are stored
  };
  errors: string[];                 // Critical errors found
  warnings: string[];               // Non-critical warnings
}
```

## `setDebugMode()`

Enables or disables debug logging for the biometric library.

```typescript
const setDebugMode = (enabled: boolean): Promise<void> => {
};
```

**Parameters:**

- `enabled` (boolean): Whether to enable debug mode

**Usage:**

- When enabled, most library operations log detailed information
- **iOS**: Check Xcode console for `[ReactNativeBiometrics Debug]` messages
- **Android**: Check Logcat for `ReactNativeBiometrics Debug` tags
- The library writes these native messages in release builds too, and the setting is saved on the device until `setDebugMode(false)` is called
- The JavaScript log entries for the library's own calls (`getLogs()`, Metro console) only appear in development builds
- `setDebugMode(true)` turns the JavaScript logger on at the `DEBUG` level, and `setDebugMode(false)` turns it off, even after `enableLogging(true)`
