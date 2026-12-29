---
title: Core Functions
---

## `isSensorAvailable()`

Checks if biometric authentication is available on the device.

```typescript
const isSensorAvailable = (options?: {
  biometricStrength?: BiometricStrength;  // Android only — the strength class to check for (defaults to Strong)
}): Promise<BiometricSensorInfo> => {
};

type BiometricSensorInfo = {
  available: boolean;        // Whether biometric auth is available
  biometryType?: BiometryType;  // 'Biometrics' | 'FaceID' | 'TouchID' | 'OpticID' | 'None' | 'Unknown'
  isDeviceSecure: boolean;   // Whether the device has a passcode/PIN/password set
  error?: string;            // Error message if not available
  errorCode?: string;        // Error code if not available (platform-specific)
  fallbackUsed?: boolean;    // Android only. Present when strong biometrics could not be used and weak ones could. At run time the value is the string 'weak', not true, so test it for truthiness
  biometricStrength?: BiometricStrength;  // Android only: the biometric class that can be used, set when available is true
}
```

**Platform Notes:**

- `biometricStrength` is Android-only; iOS ignores it
- On Android, a check for `BiometricStrength.Strong` also resolves with `available: true` when only weak biometrics can be used. The `biometricStrength` field of the result says which class can be used
- Android reports `'Biometrics'` for available sensors; `'FaceID'`/`'TouchID'`/`'OpticID'` are iOS values
- When biometrics can't be used, iOS reports `'None'` and Android leaves `biometryType` out. `isSensorAvailable()` does not report `'Unknown'` on either platform
- The `BiometryType` type and the `BiometryTypes` constants (`BiometryTypes.FaceID`, …) are exported for comparisons
- `errorCode` is available on both iOS and Android platforms
- iOS returns error codes like `"BIOMETRY_NOT_AVAILABLE"`, `"BIOMETRY_NOT_ENROLLED"`, etc. (see [Error Codes](./error-codes.md))
- Android returns descriptive error codes like `"BiometricErrorNoHardware"`, `"BiometricErrorNoneEnrolled"`, etc.
- The `error` property provides human-readable messages on both platforms

## `simplePrompt()`

Shows a biometric prompt with a custom message. On iOS, only a biometric passes. On Android, when no biometric of the requested strength can be used, the prompt asks for the device PIN, pattern or password instead. On Android 10 and earlier, that prompt also accepts a weak biometric. To accept only a biometric on both platforms, call `authenticateWithOptions()` and leave `allowDeviceCredentials` at `false`.

```typescript
const simplePrompt = (
  promptMessage: string,
  options?: { biometricStrength?: BiometricStrength }  // Android only
): Promise<BiometricAuthResult> => {
};
```

**Parameters:**

- `promptMessage` (string): Message to display to the user
- `options.biometricStrength` (optional, Android only): `BiometricStrength.Strong` or `BiometricStrength.Weak`

**Returns:** `Promise<BiometricAuthResult>`. The promise resolves with `success: true`. It rejects when authentication fails or the user cancels, and `error.code` holds the reason (see [Error Codes](./error-codes.md)).

## `authenticateWithOptions()`

Enhanced authentication with customizable options and detailed results.

```typescript
const authenticateWithOptions = (options: BiometricAuthOptions): Promise<BiometricAuthResult> => {
};

type BiometricAuthOptions = {
  title?: string;                    // Dialog title. iOS joins title, subtitle and description into one prompt text
  subtitle?: string;                 // Dialog subtitle
  description?: string;              // Additional description
  cancelLabel?: string;              // Cancel button text. Android shows it unless allowDeviceCredentials is true and disableDeviceFallback is false
  fallbackLabel?: string;            // Fallback button text (iOS only)
  allowDeviceCredentials?: boolean;  // Allow PIN/password fallback
  disableDeviceFallback?: boolean;   // Android: the prompt accepts biometrics only, even when allowDeviceCredentials is true. iOS: only hides the fallback button
  biometricStrength?: BiometricStrength;  // Android only
  returnAuthType?: boolean;          // Include authType in result (see AuthType below)
}

type BiometricAuthResult = {
  success: boolean;          // Always true. A failure or a cancel rejects the promise
  error?: string;            // Never set. Read error.message from the rejection
  errorCode?: string;        // Never set. Read error.code from the rejection
  fallbackUsed?: boolean;    // Android only. Present when strong biometrics could not be used and weak ones could. At run time the value is the string 'weak', not true, so test it for truthiness. Only authenticateWithOptions() sets it. simplePrompt() never does
  biometricStrength?: BiometricStrength;  // Android only, from authenticateWithOptions(): the biometric class that could be used when the prompt was built. When no biometric could be used, it is the string 'unavailable', which the type does not list
  authType?: AuthType;       // Only when returnAuthType is true. Android: the method the user used. iOS: the biometric type of the device, not the method used
}

enum AuthType {
  Unknown = -1,           // Android: the system did not report the method
  None = 0,
  DeviceCredentials = 1,  // Android: PIN, pattern or password. iOS: the device reports no biometric sensor, or, when signing, no biometric can be used
  Biometrics = 2,         // Android: a biometric
  FaceID = 3,             // iOS
  TouchID = 4,            // iOS
  OpticID = 5,            // iOS
}
```

**Returns:** `Promise<BiometricAuthResult>`. The promise resolves with `success: true`. It rejects when authentication fails or the user cancels, and `error.code` holds the reason (see [Error Codes](./error-codes.md)).
