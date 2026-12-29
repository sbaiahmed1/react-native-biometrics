# Biometric Change Detection

> 📖 This guide is also published at https://sbaiahmed1.github.io/react-native-biometrics/docs/guides/biometric-change-detection

This feature allows you to subscribe to biometric changes on the device, such as when biometrics are enabled/disabled, enrolled/unenrolled, or when hardware availability changes.

## Overview

The library records the device's biometric state when `startBiometricChangeDetection()` is called. Each time the app returns to the foreground, the library compares the current state with that record and emits one event if they differ. The record is kept in memory, so the library does not report a change made while the app was not running or while detection was stopped. This is useful for:

- Detecting when users add or remove biometric enrollments. Android reliably reports only the first enrollment and the removal of every biometric
- Monitoring biometric hardware availability
- Responding to biometric changes when the app returns to the foreground
- Updating UI based on biometric capabilities

**New Architecture Support**: This implementation uses React Native's new architecture (TurboModules) with codegen-generated EventEmitters. It requires the new architecture.

## API

### Functions

#### `subscribeToBiometricChanges(callback: (event: BiometricChangeEvent) => void): EventSubscription`

Subscribes to biometric change events. Note that subscribing alone does not start detection - you must call `startBiometricChangeDetection()` to begin monitoring.

**Parameters:**
- `callback`: Function that will be called when biometric changes are detected

**Returns:**
- `EventSubscription`: Subscription object that can be used to unsubscribe

**Example:**
```typescript
const subscription = subscribeToBiometricChanges((event) => {
  console.log('Biometric change:', event);
});
```

#### `unsubscribeFromBiometricChanges(subscription: EventSubscription): void`

Unsubscribes from biometric change events.

**Parameters:**
- `subscription`: The subscription object returned from `subscribeToBiometricChanges`

**Example:**
```typescript
unsubscribeFromBiometricChanges(subscription);
```

#### `startBiometricChangeDetection(): Promise<void>`

Starts monitoring for biometric changes. Must be called explicitly to begin detection.

**Returns:**
- `Promise<void>`: Resolves when detection has started

**Example:**
```typescript
await startBiometricChangeDetection();
console.log('Detection started');
```

#### `stopBiometricChangeDetection(): Promise<void>`

Stops monitoring for biometric changes. Useful for conserving battery and resources when detection is not needed.

**Returns:**
- `Promise<void>`: Resolves when detection has stopped

**Example:**
```typescript
await stopBiometricChangeDetection();
console.log('Detection stopped');
```

### Types

#### `BiometricChangeEvent`

```typescript
interface BiometricChangeEvent {
  timestamp: number;        // Time of the check, in Unix epoch milliseconds
  changeType:               // Type of change (see Change Types below)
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

#### Change Types

| Change type | iOS | Android |
|---|---|---|
| `BIOMETRIC_ENABLED` | Biometrics became usable, for example after the first face or fingerprint was enrolled. | The sensor became available. The event can arrive with nothing enrolled. |
| `BIOMETRIC_DISABLED` | Biometrics stopped being usable, for example after every face or fingerprint was removed. | The sensor became unavailable. |
| `ENROLLMENT_CHANGED` | A face or fingerprint was added or removed, and at least one is still enrolled. | The first biometric was enrolled, every biometric was removed, or the number of private keys in the app's Keystore changed. |
| `HARDWARE_UNAVAILABLE` | The biometry type changed while biometrics stayed usable. | The sensor is still unavailable, and `biometryType` changed. |
| `STATE_CHANGED` | iOS never sends this type. | The sensor is still unavailable, and the system reports a different status code. |

The same user action can give a different change type on each platform, or no event on one of them. To learn whether biometrics can be used, read the fields: they can be used when `event.available && event.enrolled`.

## Usage Example

### Complete Example with Manual Control

```typescript
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import {
  subscribeToBiometricChanges,
  unsubscribeFromBiometricChanges,
  startBiometricChangeDetection,
  stopBiometricChangeDetection,
} from '@sbaiahmed1/react-native-biometrics';
import type { BiometricChangeEvent } from '@sbaiahmed1/react-native-biometrics';
import type { EventSubscription } from 'react-native';

const MyComponent = () => {
  const [subscription, setSubscription] = useState<EventSubscription | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const handleBiometricChange = useCallback((event: BiometricChangeEvent) => {
    console.log('Biometric change detected:', {
      changeType: event.changeType,
      biometryType: event.biometryType,
      available: event.available,
      enrolled: event.enrolled,
      timestamp: new Date(event.timestamp).toISOString(),
    });

    // Read the fields before the change type. The same user action can give
    // a different change type on iOS and on Android.
    if (event.enrolled === false) {
      Alert.alert('Biometrics Unavailable', 'Biometric authentication cannot be used right now');
    } else if (event.changeType === 'BIOMETRIC_ENABLED') {
      Alert.alert('Biometrics Enabled', 'Biometric authentication is now available');
    } else if (event.changeType === 'ENROLLMENT_CHANGED') {
      Alert.alert('Enrollment Changed', 'The biometric setup of this device may have changed');
    } else {
      console.log('Biometric state changed:', event.changeType);
    }
  }, []);

  useEffect(() => {
    // Subscribe to events on mount
    const sub = subscribeToBiometricChanges(handleBiometricChange);
    setSubscription(sub);

    // Cleanup on unmount
    return () => {
      if (sub) {
        unsubscribeFromBiometricChanges(sub);
      }
      // Stop detection when component unmounts
      stopBiometricChangeDetection();
    };
  }, [handleBiometricChange]);

  const handleStartDetection = async () => {
    try {
      await startBiometricChangeDetection();
      setIsDetecting(true);
      console.log('Detection started');
    } catch (error) {
      console.error('Failed to start detection:', error);
    }
  };

  const handleStopDetection = async () => {
    try {
      await stopBiometricChangeDetection();
      setIsDetecting(false);
      console.log('Detection stopped');
    } catch (error) {
      console.error('Failed to stop detection:', error);
    }
  };

  return (
    <View>
      <Text>Biometric Change Detection</Text>
      <Text>Status: {isDetecting ? 'Detecting' : 'Stopped'}</Text>

      <TouchableOpacity onPress={handleStartDetection}>
        <Text>Start Detection</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={handleStopDetection}>
        <Text>Stop Detection</Text>
      </TouchableOpacity>
    </View>
  );
};
```

### Simplified Auto-Start Example

If you want detection to start automatically when your component mounts:

```typescript
useEffect(() => {
  // Subscribe and start detection
  const sub = subscribeToBiometricChanges(handleBiometricChange);
  startBiometricChangeDetection();

  // Cleanup on unmount
  return () => {
    unsubscribeFromBiometricChanges(sub);
    stopBiometricChangeDetection();
  };
}, [handleBiometricChange]);
```

## Platform-Specific Behavior

### iOS

iOS has a sophisticated biometric change detection implementation using Apple's Local Authentication framework:

**Core Technologies:**
- Uses `LAContext` to check biometric availability
- Monitors `UIApplication.didBecomeActiveNotification` to detect when app returns to foreground
- Tracks `evaluatedPolicyDomainState` - Apple's built-in mechanism for detecting enrollment changes
- Runs only between `startBiometricChangeDetection()` and `stopBiometricChangeDetection()`

**Enhanced State Detection:**
The iOS implementation tracks multiple state indicators:

1. **Availability** (`available`): Whether biometrics can be used
2. **Biometry Type** (`biometryType`): `'FaceID'`, `'TouchID'`, `'OpticID'` (iOS 17+) or `'Biometrics'` while biometrics can be used, and `'None'` while they cannot
3. **Domain State** (`domainState`): Cryptographic hash that changes when enrollments change
4. **Enrolled Count** (`enrolledCount`): 1 when biometrics can be used and 0 when they cannot. iOS does not expose the number of enrollments, so the event's `enrolled` field always equals `available`

**Change Type Detection:**
- `BIOMETRIC_ENABLED`: Device transitions from no biometrics to having biometrics available
- `BIOMETRIC_DISABLED`: Device transitions from biometrics available to unavailable
- `ENROLLMENT_CHANGED`: Domain state changes (fingerprints/faces added or removed)
- `HARDWARE_UNAVAILABLE`: The biometry type changed while biometrics stayed usable

**Advantages over Android:**
- **Better enrollment detection**: iOS's `evaluatedPolicyDomainState` is a cryptographic hash that changes whenever ANY enrollment is added/removed, making it much more reliable than Android's BiometricManager
- **Event-driven**: Both platforms now use lifecycle-based event detection for battery efficiency

**How It Works:**
When you call `startBiometricChangeDetection()`, the iOS native module:
1. Captures the initial biometric state
2. Sets up a notification observer for `UIApplication.didBecomeActiveNotification`
3. Checks for changes every time the app becomes active
4. Emits events when domain state or availability changes

### Android

Our Android implementation uses advanced state tracking to detect biometric changes:

**Core Technologies:**
- Uses `BiometricManager` API to monitor biometric state
- Monitors `LifecycleEventListener` to detect when app returns to foreground (similar to iOS)
- Checks biometric state when app resumes via `onHostResume()` callback
- Stops detection when the app's activity ends. Call `startBiometricChangeDetection()` again when the user opens the app again
- Compares a count of the private keys in the app's Android Keystore between checks, as a proxy for enrollment changes
- Monitors hardware availability, enrollment status, and status codes

**Enhanced State Detection:**
The implementation tracks multiple state indicators to maximize change detection:

1. **Availability** (`available`): Whether the sensor can be used. It is `true` also when nothing is enrolled, so read it together with `enrolled`
2. **Enrollment** (`enrolled`): Whether a biometric is enrolled and can be used (`BIOMETRIC_SUCCESS`)
3. **Key Count** (`keyCount`): Number of private keys in the app's Keystore
4. **Status Code** (`statusCode`): Raw BiometricManager status code
5. **Biometry Type** (`biometryType`): `'Biometrics'` while the sensor can be used, and `'None'`, `'Unavailable'` or `'Unknown'` while it cannot

**Change Type Detection:**
- `BIOMETRIC_ENABLED`: The sensor became available. The event can arrive with nothing enrolled
- `BIOMETRIC_DISABLED`: The sensor became unavailable (no hardware, hardware unavailable, or another error status)
- `HARDWARE_UNAVAILABLE`: The sensor is still unavailable, and `biometryType` changed
- `ENROLLMENT_CHANGED`: The first biometric was enrolled, every biometric was removed, or the number of private keys in the app's Keystore changed
- `STATE_CHANGED`: The sensor is still unavailable, and `BiometricManager` reports a different status code

**Platform Limitations:**
Android's `BiometricManager.canAuthenticate()` has limitations:
- Returns same status (BIOMETRIC_SUCCESS) whether device has 1 or 5 fingerprints enrolled
- Cannot tell when additional fingerprints are added to an already-enrolled device, so do not rely on a change event for a second fingerprint
  - A second fingerprint still invalidates biometric-only keys. Call [`isKeyValid()`](https://sbaiahmed1.github.io/react-native-biometrics/docs/api/key-management#iskeyvalid) to check whether a key is still usable, for example when the app returns to the foreground
- Can only reliably detect:
  - First enrollment (None → Enrolled)
  - Complete removal of all enrollments (Enrolled → None)
  - Biometric enable/disable state changes
- `enrolled` is `true` only when `canAuthenticate()` returns `BIOMETRIC_SUCCESS`. With no hardware, unavailable hardware or nothing enrolled it is `false`

The library also compares a count of the private keys in the app's Keystore between checks, and reports a change in that count as `ENROLLMENT_CHANGED`. Treat an event as a hint for the user interface. To learn whether a key still works, call `isKeyValid()`.

## Best Practices

1. **Always unsubscribe**: Make sure to unsubscribe when your component unmounts to prevent memory leaks.

2. **Start detection explicitly**: Subscribing does not start monitoring on either platform. Call `startBiometricChangeDetection()` after subscribing, and `stopBiometricChangeDetection()` when you no longer need events.

3. **Check current state on mount**: When your component mounts, you may want to call `isSensorAvailable()` to get the current biometric state, as the change listener only fires on actual changes.

4. **Expect one event per return to the foreground**: The library emits at most one event each time the app returns to the foreground. Several changes made during one visit to Settings arrive as one event.

5. **User experience**: Consider showing user-friendly messages when biometric changes are detected, especially for security-related changes.

6. **Error handling**: Wrap your event handler in try-catch blocks to handle any unexpected errors gracefully.

7. **Battery conservation**: Both platforms use lifecycle-based detection (event-driven, not polling) for efficient battery usage

## Example Use Cases

### Security Monitoring

```typescript
const handleBiometricChange = (event: BiometricChangeEvent) => {
  if (event.enrolled === false) {
    // No biometric can be used right now - might want to require re-authentication
    showSecurityAlert('Biometric authentication is not available');
  }
};
```

An event is a hint for the user interface. To learn whether a key still works, call `isKeyValid()` when the app starts and when it returns to the foreground.

### UI Updates

```typescript
const [biometricAvailable, setBiometricAvailable] = useState(false);

// Read the current state once. Events arrive only when something changes.
useEffect(() => {
  isSensorAvailable()
    .then((info) => setBiometricAvailable(info.available))
    .catch(() => setBiometricAvailable(false));
}, []);

const handleBiometricChange = (event: BiometricChangeEvent) => {
  setBiometricAvailable(event.available && event.enrolled);
};

// In your render method
{biometricAvailable && (
  <TouchableOpacity onPress={authenticateWithBiometrics}>
    <Text>Use Biometric Authentication</Text>
  </TouchableOpacity>
)}
```

### Analytics

```typescript
const handleBiometricChange = (event: BiometricChangeEvent) => {
  // Track biometric usage patterns
  analytics.track('biometric_change', {
    changeType: event.changeType,
    biometryType: event.biometryType,
    available: event.available,
    enrolled: event.enrolled,
  });
};
```

## Troubleshooting

### Events Not Firing

1. Call `startBiometricChangeDetection()` after subscribing. A subscription alone does not receive events
2. Send the app to the background and bring it back. The library checks only when the app returns to the foreground
3. Make the change after detection started. The library does not report a change made before that, or while the app was not running
4. On Android, do not rely on an event when a fingerprint is added to a device that already has one
5. Check that the app includes the native module. Without it, for example in Expo Go, the subscription never fires and `startBiometricChangeDetection()` rejects with `NATIVE_MODULE_UNAVAILABLE`

### Multiple Events

1. The library emits at most one event each time the app returns to the foreground
2. Several changes made during one visit to Settings arrive as one event
3. Read `available` and `enrolled` to decide what to do. The `changeType` for the same user action differs between iOS and Android

### Performance

1. Both platforms use lifecycle-based detection (checking on app resume) - no continuous polling needed
2. Unsubscribe when not needed to save resources
3. Avoid heavy processing in the event handler

## Migration from Manual Polling

If you were previously manually checking biometric status, you can replace that with lifecycle-based event detection:

```typescript
// Old approach - manual polling
setInterval(async () => {
  const result = await isSensorAvailable();
  // Update UI based on result
}, 5000);

// New approach - read the state once, then listen for changes
isSensorAvailable().then((result) => {
  // Update UI based on result
});

subscribeToBiometricChanges((event) => {
  // Update UI based on event
  // Automatically checked when app resumes
});
startBiometricChangeDetection();
```

This provides better performance, battery life, and user experience by checking only when the app comes to the foreground.

## Technical Implementation

### Architecture Overview

This biometric change detection feature is built using React Native's **new architecture** (TurboModules). The old architecture is not supported.

#### Key Components

**1. TypeScript Codegen Spec** (`NativeReactNativeBiometrics.ts`):
```typescript
export interface Spec extends TurboModule {
  // Event emitter using codegen-generated EventEmitter type
  readonly onBiometricChange: CodegenTypes.EventEmitter<BiometricChangeEvent>;

  // Manual control methods
  startBiometricChangeDetection(): Promise<void>;
  stopBiometricChangeDetection(): Promise<void>;
}
```

**2. Native Android Module** (`ReactNativeBiometricsModule.kt`):
- Extends `NativeReactNativeBiometricsSpec` (generated by codegen)
- Emits events through the codegen-generated `emitOnBiometricChange()`

**3. Shared Implementation** (`ReactNativeBiometricsSharedImpl.kt`):
- Contains the Android detection logic
- Manages state tracking and change detection
- Handles lifecycle events (`onHostResume`, `onHostPause`, `onHostDestroy`)

**4. Native iOS Module** (`ReactNativeBiometrics.mm` + `ReactNativeBiometrics.swift`):
- The Objective-C++ class extends the generated `NativeReactNativeBiometricsSpecBase` and forwards calls to the Swift implementation
- The Swift implementation reports changes through a callback, which the Objective-C++ class passes to `emitOnBiometricChange:`

**5. TypeScript API** (`index.tsx`):
- Exposes user-friendly functions
- Subscribes through the codegen event emitter (`onBiometricChange`)
- Provides TypeScript type safety

### Enhanced Android State Tracking

On Android, each reading of the biometric state contains `available`, `enrolled`, `biometryType`, the count of private keys in the app's Keystore and the raw `BiometricManager` status code. The library keeps each reading in a Kotlin data class and compares two readings for equality.

### Manual Start/Stop Control

Detection is **not auto-started** to give developers explicit control:

**Why Manual Control?**
1. **Battery Conservation**: Apps can stop detection when not needed
2. **Resource Management**: Avoid unnecessary lifecycle monitoring when app is backgrounded
3. **User Privacy**: Only monitor when user expects it
4. **Flexibility**: Developers choose when to start/stop

**Lifecycle Integration:**
```kotlin
// In init block - set up listener but don't auto-start
init {
  sharedImpl.setBiometricChangeListener { event ->
    emitOnBiometricChange(event)
  }
  // Note: Detection NOT started here - must call startBiometricChangeDetection()
}

// Cleanup on module destruction
override fun invalidate() {
  sharedImpl.stopBiometricChangeDetection()
  super.invalidate()
}
```

### Event Flow Diagram

```text
┌─────────────────────────────────────────────────────────────────┐
│  JavaScript Layer                                               │
├─────────────────────────────────────────────────────────────────┤
│  1. subscribeToBiometricChanges(callback)                       │
│  2. startBiometricChangeDetection()                             │
│                                                                  │
│  [Receives events via the codegen EventEmitter]                 │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  Native Bridge (TurboModule)                                    │
├─────────────────────────────────────────────────────────────────┤
│  ReactNativeBiometricsModule.kt                                 │
│  - emitOnBiometricChange()                                      │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  Shared Implementation                                          │
├─────────────────────────────────────────────────────────────────┤
│  ReactNativeBiometricsSharedImpl.kt                             │
│  - Lifecycle event listener (onHostResume/onHostPause)          │
│  - State comparison (available, enrolled, biometryType,         │
│    keyCount, statusCode)                                        │
│  - Change type determination                                     │
│  - Checks biometric state when app resumes                      │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  Android System APIs                                            │
├─────────────────────────────────────────────────────────────────┤
│  - BiometricManager.canAuthenticate()                           │
│  - KeyStore (AndroidKeyStore)                                   │
│  - Activity Lifecycle Events                                    │
└─────────────────────────────────────────────────────────────────┘
```

### Debugging and Development

The native code writes a log line when detection starts, when it stops and when a check finds a change. The lines appear only while debug mode is on. Turn debug mode on with `setDebugMode(true)` in a development build.

### Known Issues and Workarounds

**Issue 1: Android Might Not Report Additional Enrollments**
- **Symptom**: An event might not arrive when a second or third fingerprint is added
- **Cause**: BiometricManager limitation (same status for 1 or 5 fingerprints)
- **Workaround**: Call `isKeyValid()` to learn whether a key still works
- **Status**: Platform limitation, no complete solution

### Performance Considerations

**Lifecycle-Based Detection:**
- Checks biometric state only when app resumes (not continuously)
- Event-driven approach is battery efficient
- No background processing while app is inactive
- Only active when detection is started

**Memory Management:**
- Proper cleanup in `invalidate()` and component unmount
- Lifecycle listeners removed when detection stopped
- Lifecycle listeners removed on destroy

**CPU Usage:**
- Minimal: Only checking BiometricManager status on app resume
- KeyStore enumeration lightweight
- No continuous background processing

### Testing Recommendations

**Manual Testing:**
1. Start detection
2. Go to device Settings → Biometrics
3. Add/remove fingerprints or face data. On Android, enroll the first biometric or remove every one, because other enrollment changes might not produce an event
4. Return to app (bring to foreground)
5. Verify events are received when app resumes

**Automated Testing:**
- Mock BiometricManager responses
- Test state change detection logic
- Verify event emission
- Test lifecycle cleanup

### Future Improvements

Potential enhancements for future versions:

1. **Broadcast Receiver** (Android): Use Android system broadcasts to learn of a change before the app returns to the foreground (if available)
2. **Detailed Change Info**: Include which specific biometric type changed (e.g., "fingerprint 2 added")
3. **Background Detection** (iOS): Optionally detect changes even when app is in background

### Contributing

If you'd like to improve this feature:
- See `CONTRIBUTING.md` for guidelines
- Android code: `android/src/main/java/com/sbaiahmed1/reactnativebiometrics/`
- iOS code: `ios/`
- TypeScript: `src/index.tsx` and `src/NativeReactNativeBiometrics.ts`
- Example: `example/src/screens/ChangesScreen.tsx`
