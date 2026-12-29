---
title: Migrating from react-native-biometrics
sidebar_label: Migration
---

This guide is for users migrating from the popular but deprecated `react-native-biometrics` library by SelfLender. Our library offers a more modern, functional API with enhanced features, but the migration process is straightforward.

## 1. Installation

First, uninstall the old library and install ours:

**Uninstall `react-native-biometrics`:**

```bash
npm uninstall react-native-biometrics
# or
yarn remove react-native-biometrics
```

**Install `@sbaiahmed1/react-native-biometrics`:**

```bash
npm install @sbaiahmed1/react-native-biometrics
# or
yarn add @sbaiahmed1/react-native-biometrics
```

## 2. API Changes

The most significant change is the shift from a class-based API to a functional one. You no longer need to instantiate a class; simply import the functions you need.

### From Class to Functions

**Before (`react-native-biometrics`):**

```javascript
import ReactNativeBiometrics from 'react-native-biometrics';

const rnBiometrics = new ReactNativeBiometrics();
rnBiometrics.isSensorAvailable().then(...);
```

**After (`@sbaiahmed1/react-native-biometrics`):**

```javascript
import { isSensorAvailable } from '@sbaiahmed1/react-native-biometrics';

isSensorAvailable().then(...);
```

### `isSensorAvailable`

The function signature and return value are very similar.

**Before:**

```javascript
rnBiometrics.isSensorAvailable()
  .then((resultObject) => {
    const { available, biometryType } = resultObject;
    // ...
  });
```

**After:**

```javascript
import { isSensorAvailable } from '@sbaiahmed1/react-native-biometrics';

isSensorAvailable()
  .then((sensorInfo) => {
    const { available, biometryType } = sensorInfo;
    // ...
  });
```

`BiometryTypes` and the `BiometryType` type are exported under the same names, so checks like `biometryType === BiometryTypes.FaceID` keep working. This library can also report `'OpticID'` (iOS 17+). When no biometric can be used, iOS reports `'None'` and Android leaves `biometryType` out.

### `simplePrompt`

`simplePrompt` takes the prompt message as a string. The promise resolves with `success: true`. It rejects when authentication fails or the user cancels, and `error.code` holds the reason. Handle a cancel or a failure in `.catch`, not in `.then`.

**Before:**

```javascript
rnBiometrics.simplePrompt({ promptMessage: 'Authenticate' })
  .then((result) => {
    if (result.success) {
      // ...
    }
  });
```

**After:**

```javascript
import { simplePrompt } from '@sbaiahmed1/react-native-biometrics';

simplePrompt('Authenticate')
  .then(() => {
    // Authenticated
  })
  .catch((error) => {
    // The user cancelled or authentication failed; `error.code` says why
  });
```

### Key Management

The key management functions have been updated and are now named exports. Here are the most important changes:

| `react-native-biometrics` (Old) | `@sbaiahmed1/react-native-biometrics` (New) | Notes |
| ------------------------------- | ------------------------------------------- | ----- |
| `createKeys()`                  | `createKeys(keyAlias?, keyType?, biometricStrength?, allowDeviceCredentials?, failIfExists?)` | Supports key type, biometric strength, device credential fallback, and duplicate key protection. When `keyType` is left out, iOS creates an `ec256` key and Android creates an `rsa2048` key. |
| `biometricKeysExist()`          | `keyExists()`                               | Resolves with `true` or `false`. It never shows a prompt. |
| `createSignature()`             | `verifyKeySignature(keyAlias, data, promptTitle?)` | This function now creates the signature. The name is updated to reflect its primary use in verification flows. A failed or cancelled signature resolves with `success: false`, and `errorCode` holds the reason. |
| `deleteKeys()`                  | `deleteKeys()`                              | No change in function name. |

Additionally, this library introduces several new key management functions:

- `getKeyAttributes()`: Get detailed attributes of a key.
- `getAllKeys(customAlias?)`: Return the key stored under one alias: `customAlias` when it is passed, or the default alias. It does not list every key the app has.
- `configureKeyAlias()`: Set a default alias for keys.

### Using Fallback (Device Credentials)

In the old library, you would enable the device credential fallback in the constructor. In our library, you use the `authenticateWithOptions` function.

**Before:**

```javascript
const rnBiometrics = new ReactNativeBiometrics({ allowDeviceCredentials: true });
// All prompts will now have a fallback
```

**After:**

```javascript
import { authenticateWithOptions } from '@sbaiahmed1/react-native-biometrics';

authenticateWithOptions({
  title: 'Authenticate',
  allowDeviceCredentials: true,
}).then(...);
```

## 3. Configuration Changes

### Android

No manifest change is needed. The `androidx.biometric` dependency adds the `USE_BIOMETRIC` and `USE_FINGERPRINT` permissions to the app's merged manifest. If your `android/app/src/main/AndroidManifest.xml` already declares them, these lines can stay:

```xml
<uses-permission android:name="android.permission.USE_FINGERPRINT" />
<uses-permission android:name="android.permission.USE_BIOMETRIC" />
```

## Full Example: Before and After

Here's a complete example of a common authentication flow.

**Before (`react-native-biometrics`):**

```javascript
import ReactNativeBiometrics, { BiometryTypes } from 'react-native-biometrics';

const rnBiometrics = new ReactNativeBiometrics();

rnBiometrics.isSensorAvailable()
  .then((resultObject) => {
    const { available, biometryType } = resultObject;

    if (available && biometryType === BiometryTypes.TouchID) {
      console.log('TouchID is supported');
      return rnBiometrics.simplePrompt({ promptMessage: 'Confirm fingerprint' });
    }
    // ... handle other cases
  })
  .then((result) => {
    if (result && result.success) {
      console.log('Successful authentication');
    } else {
      console.log('User cancelled or authentication failed');
    }
  })
  .catch((error) => {
    console.log(error);
  });
```

**After (`@sbaiahmed1/react-native-biometrics`):**

```javascript
import {
  BiometryTypes,
  isSensorAvailable,
  simplePrompt,
} from '@sbaiahmed1/react-native-biometrics';

const authenticate = async () => {
  try {
    const sensorInfo = await isSensorAvailable();
    if (sensorInfo.available && sensorInfo.biometryType === BiometryTypes.TouchID) {
      console.log('TouchID is supported');
      await simplePrompt('Confirm fingerprint');
      console.log('Successful authentication');
    }
    // ... handle other cases
  } catch (error) {
    if (error.code === 'USER_CANCEL' || error.code === 'USER_CANCELED') {
      console.log('User cancelled');
    } else {
      console.log('Authentication failed', error.code);
    }
  }
};

authenticate();
```
