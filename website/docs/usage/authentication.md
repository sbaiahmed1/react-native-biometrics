---
title: Authentication
---

## Check Sensor Availability

Before attempting authentication, check if biometric sensors are available on the device.

```typescript
import { isSensorAvailable } from '@sbaiahmed1/react-native-biometrics';

const checkBiometrics = async () => {
  try {
    const sensorInfo = await isSensorAvailable();

    if (sensorInfo.available) {
      console.log('✅ Biometric authentication available');
      console.log('📱 Type:', sensorInfo.biometryType);
      // 'FaceID', 'TouchID' or 'OpticID' on iOS, 'Biometrics' on Android
    } else {
      console.log('❌ Biometric authentication not available');
      console.log('🚫 Reason:', sensorInfo.error);
    }
  } catch (error) {
    console.error('💥 Error checking biometrics:', error);
  }
};
```

## Simple Authentication

Show a biometric prompt with a custom message. On Android, when no biometric of the requested strength can be used, the prompt asks for the device PIN, pattern or password instead. On Android 10 and earlier, that prompt also accepts a weak biometric.

```typescript
import { simplePrompt } from '@sbaiahmed1/react-native-biometrics';

const authenticate = async () => {
  try {
    // The promise rejects when authentication fails or the user cancels.
    await simplePrompt('Please authenticate to continue');

    console.log('✅ Authentication successful!');
    // Proceed with authenticated action
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'USER_CANCEL' || code === 'USER_CANCELED') {
      console.log('❌ Authentication cancelled');
    } else {
      console.error('💥 Authentication error:', error);
    }
  }
};
```

> Android: choose biometric strength using an enum

```typescript
import { simplePrompt, BiometricStrength } from '@sbaiahmed1/react-native-biometrics';

await simplePrompt('Please authenticate to continue', {
  biometricStrength: BiometricStrength.Weak, // or BiometricStrength.Strong
});
```

## Enhanced Authentication

Use advanced authentication options with customizable prompts and fallback mechanisms.

```typescript
import { authenticateWithOptions } from '@sbaiahmed1/react-native-biometrics';

const enhancedAuth = async () => {
  try {
    await authenticateWithOptions({
      title: '🔐 Secure Login',
      subtitle: 'Verify your identity',
      description: 'Use your biometric to access your account securely',
      cancelLabel: 'Cancel',           // Android hides it when device credentials are offered
      fallbackLabel: 'Use Password',   // iOS only
      allowDeviceCredentials: true,    // Allow PIN/password fallback
      disableDeviceFallback: false,    // Enable fallback options
    });

    console.log('✅ Authentication successful!');
    // User authenticated successfully
    navigateToSecureArea();
  } catch (error) {
    // The promise rejects when authentication fails or the user cancels.
    const { code, message } = error as { code?: string; message?: string };
    console.log('❌ Authentication failed:', message);
    console.log('🔢 Error code:', code);
    // A cancel is 'USER_CANCEL' on iOS and 'USER_CANCELED' on Android.
    handleAuthFailure(code);
  }
};

// Example: Different authentication scenarios
const authScenarios = {
  // Strict biometric only (no fallback)
  strictBiometric: {
    title: 'Biometric Required',
    subtitle: 'Touch sensor or look at camera',
    allowDeviceCredentials: false,
    disableDeviceFallback: true,
  },

  // Flexible authentication (with fallbacks)
  flexibleAuth: {
    title: 'Secure Access',
    subtitle: 'Use biometric or device passcode',
    allowDeviceCredentials: true,
    disableDeviceFallback: false,
    fallbackLabel: 'Use Passcode',
  },

  // Custom branded experience
  brandedAuth: {
    title: 'MyApp Security',
    subtitle: 'Protect your data',
    description: 'Authenticate to access your personal information',
    cancelLabel: 'Not Now',
    fallbackLabel: 'Enter PIN',
  },
 };
```
