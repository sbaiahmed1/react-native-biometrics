---
title: Biometric Change Detection
---

Get an event when the biometric settings or enrollments of the device have changed. The library checks each time the app returns to the foreground. It does not report a change made while the app was not running.

## `subscribeToBiometricChanges()`

Subscribes to biometric change events. Returns an event subscription that can be used to unsubscribe later. Subscribing alone delivers no events. Call `startBiometricChangeDetection()` too.

```typescript
const subscribeToBiometricChanges = (
  callback: (event: BiometricChangeEvent) => void
): EventSubscription => {
};
```

**Parameters:**

- `callback`: Function called when biometric changes are detected

**Returns:** `EventSubscription` - Subscription object for unsubscribing

**Example:**

```javascript
import { subscribeToBiometricChanges } from '@sbaiahmed1/react-native-biometrics';

const subscription = subscribeToBiometricChanges((event) => {
  console.log('Change type:', event.changeType);
  console.log('Available:', event.available);
  console.log('Biometry type:', event.biometryType);
});
```

## `unsubscribeFromBiometricChanges()`

Unsubscribes from biometric change events to prevent memory leaks.

```typescript
const unsubscribeFromBiometricChanges = (subscription: EventSubscription): void => {
};
```

**Parameters:**

- `subscription`: The subscription object returned from `subscribeToBiometricChanges`

**Example:**

```javascript
import { unsubscribeFromBiometricChanges } from '@sbaiahmed1/react-native-biometrics';

unsubscribeFromBiometricChanges(subscription);
```

## `startBiometricChangeDetection()`

Starts monitoring for biometric changes. Must be called explicitly to begin detection after subscribing.

```typescript
const startBiometricChangeDetection = (): Promise<void> => {
};
```

**Returns:** `Promise<void>` - Resolves when detection has started

**Example:**

```javascript
import { startBiometricChangeDetection } from '@sbaiahmed1/react-native-biometrics';

await startBiometricChangeDetection();
console.log('Monitoring biometric changes...');
```

## `stopBiometricChangeDetection()`

Stops monitoring for biometric changes. Useful for conserving battery and resources.

```typescript
const stopBiometricChangeDetection = (): Promise<void> => {
};
```

**Returns:** `Promise<void>` - Resolves when detection has stopped

**Example:**

```javascript
import { stopBiometricChangeDetection } from '@sbaiahmed1/react-native-biometrics';

await stopBiometricChangeDetection();
console.log('Stopped monitoring');
```

## `BiometricChangeEvent`

```typescript
interface BiometricChangeEvent {
  timestamp: number;        // Time of the check, in Unix epoch milliseconds
  changeType:               // Type of change (see below)
    | 'BIOMETRIC_ENABLED'
    | 'BIOMETRIC_DISABLED'
    | 'ENROLLMENT_CHANGED'
    | 'HARDWARE_UNAVAILABLE'
    | 'STATE_CHANGED';
  biometryType: string;     // iOS: 'FaceID', 'TouchID', 'OpticID', 'Biometrics'
                            // or 'None'. Android: 'Biometrics', 'None',
                            // 'Unavailable' or 'Unknown'
  available: boolean;       // Biometrics can be used only when available and
                            // enrolled are both true
  enrolled: boolean;        // Whether a biometric is enrolled and can be used.
                            // On iOS this always equals available
}
```

**Change Types:**

| Change type | iOS | Android |
|---|---|---|
| `BIOMETRIC_ENABLED` | Biometrics became usable, for example after the first face or fingerprint was enrolled. | The sensor became available. The event can arrive with nothing enrolled. |
| `BIOMETRIC_DISABLED` | Biometrics stopped being usable, for example after every face or fingerprint was removed. | The sensor became unavailable. |
| `ENROLLMENT_CHANGED` | A face or fingerprint was added or removed, and at least one is still enrolled. | The first biometric was enrolled, every biometric was removed, or the number of private keys in the app's Keystore changed. |
| `HARDWARE_UNAVAILABLE` | The biometry type changed while biometrics stayed usable. | The sensor is still unavailable, and `biometryType` changed. |
| `STATE_CHANGED` | iOS never sends this type. | The sensor is still unavailable, and the system reports a different status code. |

The same user action can give a different change type on each platform, or no event on one of them. To learn whether biometrics can be used, read the fields: they can be used when `event.available && event.enrolled`.

:::note Android
Android reports enrollment only as enrolled or not enrolled. Do not rely on an event when a fingerprint is added to a device that already has one. The added fingerprint does invalidate biometric-only keys, and [`isKeyValid()`](./key-management.md#iskeyvalid) detects that without a prompt. See the [platform limitations](../guides/biometric-change-detection.md) in the guide.
:::

**Complete Example:**

```javascript
import React, { useEffect } from 'react';
import { View } from 'react-native';
import {
  subscribeToBiometricChanges,
  unsubscribeFromBiometricChanges,
  startBiometricChangeDetection,
  stopBiometricChangeDetection
} from '@sbaiahmed1/react-native-biometrics';

const MyComponent = () => {
  useEffect(() => {
    // Subscribe to changes
    const sub = subscribeToBiometricChanges((event) => {
      console.log('Biometric change:', event.changeType);

      // Read the fields. The same user action can give a different change
      // type on iOS and on Android.
      if (event.enrolled === false) {
        alert('Biometrics cannot be used on this device right now');
      }
    });

    // Start detection. Subscribing alone delivers no events.
    startBiometricChangeDetection();

    // Cleanup on unmount. Stopping detection stops it for every subscriber.
    return () => {
      if (sub) {
        unsubscribeFromBiometricChanges(sub);
      }
      stopBiometricChangeDetection();
    };
  }, []);

  return <View>{/* Your UI */}</View>;
};
```

**For comprehensive documentation including platform-specific behavior, implementation details, and best practices, see the [Biometric Change Detection Guide](../guides/biometric-change-detection.md).**
