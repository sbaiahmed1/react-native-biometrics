---
title: Quick Start
---

```typescript
import {
  isSensorAvailable,
  simplePrompt,
  setDebugMode
} from '@sbaiahmed1/react-native-biometrics';

const authenticate = async () => {
  try {
    // Debug mode in development builds only. The setting is saved on the
    // device, so a release build turns it off.
    await setDebugMode(__DEV__);

    // Check if biometric authentication is available
    const sensorInfo = await isSensorAvailable();

    if (sensorInfo.available) {
      console.log(`✅ ${sensorInfo.biometryType} available`);

      // Perform authentication. A failure or a cancel rejects the promise.
      await simplePrompt('Please authenticate to continue');

      console.log('🎉 Authentication successful!');
      // Navigate to secure content
    } else {
      console.log('❌ Biometric authentication not available:', sensorInfo.error);
      // Show alternative authentication method
    }
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'USER_CANCEL' || code === 'USER_CANCELED') {
      console.log('❌ Authentication cancelled');
    } else {
      console.error('💥 Authentication error:', error);
    }
  }
};

// Call it from a button press, a screen mount, etc.
```

## Next steps

- Explore the [Usage guides](../usage/authentication.md) for authentication flows, key management, and debugging
- Browse the full [API Reference](../api/index.md)
- Coming from the unmaintained `react-native-biometrics`? See the [Migration guide](./migration.md)
