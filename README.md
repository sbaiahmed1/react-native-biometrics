<div align="center">
  <h1>🔐 React Native Biometrics</h1>
  <p><strong>A lightweight and unified React Native library for biometric authentication across iOS and Android</strong></p>

  <p>
    <img src="https://img.shields.io/npm/v/@sbaiahmed1/react-native-biometrics?style=for-the-badge&color=blue" alt="npm version" />
    <img src="https://img.shields.io/npm/dt/@sbaiahmed1/react-native-biometrics?style=for-the-badge&color=green" alt="downloads" />
    <img src="https://img.shields.io/github/license/sbaiahmed1/react-native-biometrics?style=for-the-badge&color=orange" alt="license" />
    <img src="https://img.shields.io/github/stars/sbaiahmed1/react-native-biometrics?style=for-the-badge&color=yellow" alt="stars" />
    <img src="https://img.shields.io/npm/types/@sbaiahmed1/react-native-biometrics?style=for-the-badge&color=blue" alt="typescript" />
  </p>

  <p>
    <img src="https://img.shields.io/badge/iOS-Face%20ID%20%7C%20Touch%20ID-blue?style=for-the-badge&logo=apple" alt="iOS Support" />
    <img src="https://img.shields.io/badge/Android-Fingerprint%20%7C%20Face-green?style=for-the-badge&logo=android" alt="Android Support" />
    <img src="https://img.shields.io/badge/New%20Architecture-Ready-purple?style=for-the-badge" alt="New Architecture" />
  </p>

  <p>
    <strong>📖 Documentation: <a href="https://sbaiahmed1.github.io/react-native-biometrics/">sbaiahmed1.github.io/react-native-biometrics</a></strong>
  </p>
</div>

## 🎬 Demo

<div style="display: flex; justify-content: center; gap: 20px;">
  <img src="./demo.gif" alt="React Native Biometrics Demo" width="300" height="803" />
  <img src="./android-demo.gif" alt="React Native Biometrics Demo" width="300" height="803" />
</div>

---

## ✨ Features

- 🔒 **Unified API** - Single interface for iOS and Android biometric authentication
- 📱 **Multiple Biometric Types** - Face ID, Touch ID, Fingerprint, and more
- 🛠️ **Advanced Options** - Customizable prompts, fallback options, and device credentials
- 🔑 **Key Management** - Create and manage cryptographic keys (EC256/RSA2048) for secure operations
- 🔏 **Non-Biometric Signing** - Keystore/Keychain-backed RSA/EC signing without prompts (SHA-256/SHA-512), hardware-backed where supported — a modern `react-native-rsa-native` alternative
- 🛡️ **Device Integrity** - Detect compromised devices (rooted/jailbroken) for enhanced security
- 🔔 **Biometric Change Detection** - Real-time monitoring of biometric enrollment changes with event-driven updates ([docs](./BIOMETRIC_CHANGE_DETECTION.md))
- 🐛 **Debug Tools** - Comprehensive diagnostic and testing utilities
- 📝 **Centralized Logging** - Advanced logging system for debugging and monitoring
- 🔐 **Key Integrity Validation** - Comprehensive cryptographic key validation and signature verification
- 🏗️ **StrongBox Support** - Automatic use of Android StrongBox hardware security with TEE fallback
- 🔍 **Authentication Type Reporting** - Know exactly how the user authenticated (FaceID, TouchID, PIN, etc.) via `AuthType`
- #️⃣ **Native SHA-256 Hashing** - Platform-native SHA-256 via `sha256()` function
- 📦 **Lightweight** - Minimal dependencies and optimized for performance
- 🎯 **TypeScript** - Full TypeScript support with detailed type definitions
- 🔄 **New Architecture** - Compatible with React Native's new architecture (TurboModules)
- ✅ **Old Architecture** - Compatible with React Native's old architecture
- 🌟 **Expo Compatible** - Works seamlessly with Expo development workflow
- 📱 **Modern** - Made with Swift and Kotlin for iOS and Android respectively
- 🚀 **Easy Integration** - Simple setup with comprehensive documentation
- 🔐 **Secure by Default** - Industry-standard security practices built-in

## 📋 Requirements

| Platform     | Minimum Version | Recommended |
|--------------|-----------------|-------------|
| React Native | 0.68+           | 0.75+       |

### Supported Biometric Types

- **iOS**: Face ID, Touch ID
- **Android**: Fingerprint, Face Recognition, Iris Scanner
- **Fallback**: Device PIN, Password, Pattern

## 🚀 Installation

### Migration from react-native-biometrics(unmaintained)

This guide is for users migrating from the popular but deprecated `react-native-biometrics` library by SelfLender. Our library offers a more modern, functional API with enhanced features, but the migration process is straightforward.

### 1. Installation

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

### 2. API Changes

The most significant change is the shift from a class-based API to a functional one. You no longer need to instantiate a class; simply import the functions you need.

#### From Class to Functions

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

#### `isSensorAvailable`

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

`BiometryTypes` and the `BiometryType` type are exported under the same names, so checks like `biometryType === BiometryTypes.FaceID` keep working. This library can also report `'OpticID'` (iOS 17+), `'None'` and `'Unknown'`.

#### `simplePrompt`

The `simplePrompt` function is now more direct.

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
  .then((result) => {
    if (result.success) {
      // ...
    }
  });
```

#### Key Management

The key management functions have been updated and are now named exports. Here are the most important changes:

| `react-native-biometrics` (Old) | `@sbaiahmed1/react-native-biometrics` (New) | Notes |
| ------------------------------- | ------------------------------------------- | ----- |
| `createKeys()`                  | `createKeys(keyAlias?, keyType?, biometricStrength?, allowDeviceCredentials?, failIfExists?)` | Supports key type, biometric strength, device credential fallback, and duplicate key protection. |
| `biometricKeysExist()`          | `validateKeyIntegrity()`                    | Check the `keyExists` boolean in the returned object. |
| `createSignature()`             | `verifyKeySignature()`                      | This function now creates the signature. The name is updated to reflect its primary use in verification flows. |
| `deleteKeys()`                  | `deleteKeys()`                              | No change in function name. |

Additionally, this library introduces several new key management functions:
- `getKeyAttributes()`: Get detailed attributes of a key.
- `getAllKeys(customAlias?)`: Retrieve all keys managed by the library, optionally filtered by custom alias.
- `configureKeyAlias()`: Set a default alias for keys.

#### Using Fallback (Device Credentials)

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

### 3. Configuration Changes

#### Android

In your `android/app/src/main/AndroidManifest.xml`, it's recommended to add the `USE_BIOMETRIC` permission alongside `USE_FINGERPRINT` for broader compatibility with modern Android versions.

```xml
<uses-permission android:name="android.permission.USE_FINGERPRINT" />
<uses-permission android:name="android.permission.USE_BIOMETRIC" />
```

### Full Example: Before and After

Here’s a complete example of a common authentication flow.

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
      const result = await simplePrompt('Confirm fingerprint');
      if (result.success) {
        console.log('Successful authentication');
      } else {
        console.log('User cancelled or authentication failed');
      }
    }
    // ... handle other cases
  } catch (error) {
    console.log(error);
  }
};

authenticate();
```

### Yarn
```bash
yarn add @sbaiahmed1/react-native-biometrics
```

### Expo

The library ships with an Expo config plugin. Instead of editing native files manually, add it to your app config — it sets `NSFaceIDUsageDescription` on iOS and adds the `USE_BIOMETRIC` / `USE_FINGERPRINT` permissions on Android during prebuild:

```json
{
  "expo": {
    "plugins": [
      [
        "@sbaiahmed1/react-native-biometrics",
        {
          "faceIDPermission": "Allow $(PRODUCT_NAME) to use Face ID for secure authentication"
        }
      ]
    ]
  }
}
```

The library contains native code, so it does not run in **Expo Go**. Use a [development build](https://docs.expo.dev/develop/development-builds/introduction/) (`npx expo run:ios`, `npx expo run:android`, or EAS Build). In Expo Go the import still works, but calls that need the native module reject with `NATIVE_MODULE_UNAVAILABLE`.

Then apply the changes by regenerating the native projects with `npx expo prebuild`. For a full regeneration use `npx expo prebuild --clean` — but note it deletes the `ios/` and `android/` directories, including any manual native edits. `npx expo run:ios` / `run:android` only run prebuild when the native directories are missing, so they won't pick up plugin changes on an existing project by themselves.

| Option | Type | Default | Description |
|---|---|---|---|
| `faceIDPermission` | `string \| false` | A generic Face ID message | The iOS `NSFaceIDUsageDescription` text. Pass `false` to leave `Info.plist` untouched (e.g. when you manage it via `ios.infoPlist`). |

With the plugin in place, the manual **iOS Setup** and **Android Setup** permission steps below are handled for you (Expo projects only).

### iOS Setup

1. **Add permissions to `Info.plist`:**
```xml
<key>NSFaceIDUsageDescription</key>
<string>This app uses Face ID for secure authentication</string>
```

2. **Install iOS dependencies:**
```bash
cd ios && pod install
```

### Android Setup

1. **Add permissions to `android/app/src/main/AndroidManifest.xml`:**
```xml
<uses-permission android:name="android.permission.USE_FINGERPRINT" />
<uses-permission android:name="android.permission.USE_BIOMETRIC" />
```

2. **Ensure minimum SDK version in `android/app/build.gradle`:**
```gradle
android {
    compileSdkVersion 34
    defaultConfig {
        minSdkVersion 23
        targetSdkVersion 34
    }
}
```

3. **Add ProGuard rules (if using ProGuard) in `android/app/proguard-rules.pro`:**
```proguard
-keep class androidx.biometric.** { *; }
-keep class com.sbaiahmed1.reactnativebiometrics.** { *; }
```

### Importing Types on Non-Native Platforms

The `AuthType` and `BiometricStrength` enums can be safely imported from `@sbaiahmed1/react-native-biometrics/types` on non-mobile platforms (e.g. web), as this entry point does not load native modules.

```typescript
import { AuthType, BiometricStrength } from '@sbaiahmed1/react-native-biometrics/types';
```

## 📖 Usage

### 🔍 Quick Start

```typescript
import {
  isSensorAvailable,
  simplePrompt,
  authenticateWithOptions,
  setDebugMode
} from '@sbaiahmed1/react-native-biometrics';

const BiometricAuth = () => {
  const authenticate = async () => {
    try {
      // Enable debug mode for development
      await setDebugMode(true);

      // Check if biometric authentication is available
      const sensorInfo = await isSensorAvailable();

      if (sensorInfo.available) {
        console.log(`✅ ${sensorInfo.biometryType} available`);

        // Perform authentication
        const result = await simplePrompt('Please authenticate to continue');

        if (result.success) {
          console.log('🎉 Authentication successful!');
          // Navigate to secure content
        } else {
          console.log('❌ Authentication failed');
        }
      } else {
        console.log('❌ Biometric authentication not available:', sensorInfo.error);
        // Show alternative authentication method
      }
    } catch (error) {
      console.error('💥 Authentication error:', error);
    }
  };

  return authenticate;
};
```

### 🔍 Check Sensor Availability

Before attempting authentication, check if biometric sensors are available on the device.

```typescript
import { isSensorAvailable } from '@sbaiahmed1/react-native-biometrics';

const checkBiometrics = async () => {
  try {
    const sensorInfo = await isSensorAvailable();

    if (sensorInfo.available) {
      console.log('✅ Biometric authentication available');
      console.log('📱 Type:', sensorInfo.biometryType);
      // Possible values: 'Biometrics' (Android), 'FaceID', 'TouchID', 'OpticID' (iOS), 'None', 'Unknown'
    } else {
      console.log('❌ Biometric authentication not available');
      console.log('🚫 Reason:', sensorInfo.error);
    }
  } catch (error) {
    console.error('💥 Error checking biometrics:', error);
  }
};
```

### 🔐 Simple Authentication

Perform basic biometric authentication with a custom message.

```typescript
import { simplePrompt } from '@sbaiahmed1/react-native-biometrics';

const authenticate = async () => {
  try {
    const result = await simplePrompt('Please authenticate to continue');

    if (result.success) {
      console.log('✅ Authentication successful!');
      // Proceed with authenticated action
    } else {
      console.log('❌ Authentication failed or cancelled');
    }
  } catch (error) {
    console.error('💥 Authentication error:', error);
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

### ⚙️ Enhanced Authentication

Use advanced authentication options with customizable prompts and fallback mechanisms.

```typescript
import { authenticateWithOptions } from '@sbaiahmed1/react-native-biometrics';

const enhancedAuth = async () => {
  try {
    const result = await authenticateWithOptions({
      title: '🔐 Secure Login',
      subtitle: 'Verify your identity',
      description: 'Use your biometric to access your account securely',
      cancelLabel: 'Cancel',
      fallbackLabel: 'Use Password',
      allowDeviceCredentials: true,    // Allow PIN/password fallback
      disableDeviceFallback: false,    // Enable fallback options
    });

    if (result.success) {
      console.log('✅ Authentication successful!');
      // User authenticated successfully
      navigateToSecureArea();
    } else {
      console.log('❌ Authentication failed:', result.error);
      console.log('🔢 Error code:', result.errorCode);
      // Handle authentication failure
      handleAuthFailure(result.errorCode);
    }
  } catch (error) {
    console.error('💥 Authentication error:', error);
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

### 🔑 Key Management

Manage cryptographic keys for secure biometric operations.

```typescript
import { createKeys, deleteKeys, getAllKeys } from '@sbaiahmed1/react-native-biometrics';

// Create biometric keys for secure operations
const createBiometricKeys = async () => {
  try {
    // Create keys with the platform default type
    // (EC256 on iOS, RSA2048 on Android — pass 'ec256' explicitly if you need it everywhere)
    const result = await createKeys();
    console.log('✅ EC256 keys created successfully');
    console.log('🔑 Public key:', result.publicKey);

    // Store the public key for server-side verification
    await storePublicKeyOnServer(result.publicKey);
  } catch (error) {
    console.error('💥 Failed to create keys:', error);
  }
};

// Create RSA keys for legacy system compatibility
const createRSAKeys = async () => {
  try {
    const result = await createKeys('com.myapp.rsa.key', 'rsa2048');
    console.log('✅ RSA2048 keys created successfully');
    console.log('🔑 Public key:', result.publicKey);
  } catch (error) {
    console.error('💥 Failed to create RSA keys:', error);
  }
};

// Delete biometric keys when no longer needed
const deleteBiometricKeys = async () => {
  try {
    const result = await deleteKeys();

    if (result.success) {
      console.log('✅ Keys deleted successfully');
      // Clean up any stored references
      await removePublicKeyFromServer();
    } else {
      console.log('❌ Failed to delete keys');
    }
  } catch (error) {
    console.error('💥 Failed to delete keys:', error);
  }
};

// Retrieve the library's stored biometric keys
const getAllBiometricKeys = async () => {
  try {
    // With no alias, returns the key(s) under the default (configured) alias
    const result = await getAllKeys();

    console.log(`📋 Found ${result.keys.length} stored keys`);

    result.keys.forEach((key, index) => {
      console.log(`🔑 Key ${index + 1}:`);
      console.log(`   Alias: ${key.alias}`);
      console.log(`   Public Key: ${key.publicKey.substring(0, 50)}...`);
      // For metadata such as creation date, use getKeyAttributes(key.alias)
    });

    return result.keys;
  } catch (error) {
    console.error('💥 Failed to retrieve keys:', error);
    return [];
  }
};

// Example: Complete key lifecycle management
const keyLifecycleExample = async () => {
  try {
    // 1. Check if biometrics are available
    const sensorInfo = await isSensorAvailable();
    if (!sensorInfo.available) {
      throw new Error('Biometric authentication not available');
    }

    // 2. Create keys for the user (EC256 by default)
    const keyResult = await createKeys();
    console.log('🔐 EC256 biometric keys created for user');

    // 3. Perform authenticated operations
    const authResult = await authenticateWithOptions({
      title: 'Verify Identity',
      subtitle: 'Authenticate to access secure features',
    });

    if (authResult.success) {
      console.log('🎉 User authenticated with biometric keys');
    }

    // 4. Clean up when user logs out
    // await deleteKeys();
  } catch (error) {
    console.error('💥 Key lifecycle error:', error);
  }
};
```

### 🔏 Non-Biometric Signing (No Prompts)

Create Keychain/Keystore-backed RSA or EC keys that sign **without any biometric prompt** — the modern replacement for the `react-native-rsa-native` use case. The private key never leaves the Keychain/Keystore and is hardware-backed where the platform supports it (Android TEE/StrongBox for both key types, iOS Secure Enclave for EC keys; iOS RSA keys reside in the regular Keychain); only the user-authentication requirement is removed.

```typescript
import {
  createKeysWithOptions,
  keyExists,
  getPublicKey,
  sign,
  deleteKeys,
  SignatureAlgorithm,
} from '@sbaiahmed1/react-native-biometrics';

const deviceBoundSigningExample = async () => {
  // Create a hardware-backed RSA-2048 key that never prompts
  await createKeysWithOptions({
    keyAlias: 'server-auth-key',
    keyType: 'rsa2048',
    requireAuthentication: false,
  });

  // Prompt-free existence check
  if (await keyExists('server-auth-key')) {
    // Public key as base64 X.509 SubjectPublicKeyInfo DER on both platforms —
    // consumable directly by e.g. `openssl pkey -pubin -inform DER`
    const { publicKey } = await getPublicKey('server-auth-key');
    await sendPublicKeyToServer(publicKey);
  }

  // Sign a payload — no prompt appears
  const result = await sign({
    keyAlias: 'server-auth-key',
    data: 'payload-to-sign',
    algorithm: SignatureAlgorithm.SHA512withRSA, // optional, defaults to SHA-256
  });

  if (result.success) {
    console.log('✍️ Signature:', result.signature);
  }
};
```

`sign()` never prompts: called on a normal biometric-gated key it resolves with `{ success: false, errorCode: 'KEY_REQUIRES_AUTHENTICATION' }` — use `signWithOptions()` for those. Conversely, `signWithOptions()` on a no-auth key signs silently with `authType: 0`.

> 📖 **See the [Cryptographic Keys Guide](./docs/CRYPTOGRAPHIC_KEYS.md) for algorithm constraints (SHA-512 availability on Android/StrongBox), key accessibility, and public key format details.**

### 🐛 Debugging Utilities

Comprehensive debugging tools to help troubleshoot biometric authentication issues.

```typescript
import {
  getDiagnosticInfo,
  runBiometricTest,
  setDebugMode,
  isSensorAvailable,
  simplePrompt
} from '@sbaiahmed1/react-native-biometrics';

// 🔍 Get comprehensive diagnostic information
const getDiagnostics = async () => {
  try {
    const info = await getDiagnosticInfo();

    console.log('📱 Platform:', info.platform);
    console.log('🔢 OS Version:', info.osVersion);
    console.log('📲 Device Model:', info.deviceModel);
    console.log('🔐 Biometric Capabilities:', info.biometricCapabilities);
    console.log('🛡️ Security Level:', info.securityLevel);
    console.log('🔒 Keyguard Secure:', info.keyguardSecure);
    console.log('👆 Enrolled Biometrics:', info.enrolledBiometrics);

    if (info.lastError) {
      console.log('⚠️ Last Error:', info.lastError);
    }

    return info;
  } catch (error) {
    console.error('💥 Failed to get diagnostic info:', error);
  }
};

// 🧪 Run comprehensive biometric functionality test
const testBiometrics = async () => {
  try {
    console.log('🧪 Running biometric tests...');
    const testResult = await runBiometricTest();

    if (testResult.success) {
      console.log('✅ All tests passed!');
    } else {
      console.log('❌ Test failures detected:');
      testResult.errors.forEach(error => console.log('  🚫', error));
    }

    // Warnings are reported independently of success/failure
    if (testResult.warnings.length > 0) {
      console.log('⚠️ Test warnings:');
      testResult.warnings.forEach(warning => console.log('  ⚠️', warning));
    }

    // Detailed test results
    console.log('📊 Test Results:');
    console.log('  🔍 Sensor Available:', testResult.results.sensorAvailable);
    console.log('  🔐 Can Authenticate:', testResult.results.canAuthenticate);
    console.log('  🔧 Hardware Detected:', testResult.results.hardwareDetected);
    console.log('  👆 Has Enrolled Biometrics:', testResult.results.hasEnrolledBiometrics);
    console.log('  🛡️ Secure Hardware:', testResult.results.secureHardware);

    return testResult;
  } catch (error) {
    console.error('💥 Failed to run biometric test:', error);
  }
};

// 🔧 Debug mode management
const debugModeExample = async () => {
  try {
    // Enable debug logging
    await setDebugMode(true);
    console.log('🐛 Debug mode enabled - all operations will be logged');

    // Perform some operations (they will now be logged)
    await isSensorAvailable();
    await simplePrompt('Debug test authentication');

    // Disable debug logging
    await setDebugMode(false);
    console.log('🔇 Debug mode disabled');
  } catch (error) {
    console.error('💥 Failed to manage debug mode:', error);
  }
};

// 🔍 Complete diagnostic workflow
const runDiagnosticWorkflow = async () => {
  console.log('🚀 Starting comprehensive biometric diagnostics...');

  // 1. Enable debug mode
  await setDebugMode(true);

  // 2. Get device information
  const diagnostics = await getDiagnostics();

  // 3. Run functionality tests
  const testResults = await testBiometrics();

  // 4. Generate report
  const report = {
    timestamp: new Date().toISOString(),
    device: diagnostics,
    tests: testResults,
    summary: {
      isFullyFunctional: testResults?.success || false,
      criticalIssues: testResults?.errors?.length || 0,
      warnings: testResults?.warnings?.length || 0,
    }
  };

  console.log('📋 Diagnostic Report:', JSON.stringify(report, null, 2));

  // 5. Disable debug mode
  await setDebugMode(false);

  return report;
};
```

## 📚 API Reference

### Configuration Methods

#### `configureKeyAlias(keyAlias: string)`
Configures a custom key alias for biometric key storage. This enhances security by allowing app-specific key aliases instead of using a shared hardcoded alias.

```javascript
import { configureKeyAlias } from '@sbaiahmed1/react-native-biometrics';

// Configure a custom key alias
await configureKeyAlias('com.myapp.biometric.main');
```

#### `getDefaultKeyAlias()`
Returns the current default key alias. If no custom alias is configured, returns an app-specific default based on bundle ID (iOS) or package name (Android).

```javascript
import { getDefaultKeyAlias } from '@sbaiahmed1/react-native-biometrics';

const defaultAlias = await getDefaultKeyAlias();
console.log('Current key alias:', defaultAlias);
```

#### `configure(config: BiometricConfig)`
Configures the library with a configuration object.

```javascript
import { configure } from '@sbaiahmed1/react-native-biometrics';

await configure({
  keyAlias: 'com.myapp.biometric.main'
});
```

### Core Functions

#### `isSensorAvailable()`

Checks if biometric authentication is available on the device.

```typescript
const isSensorAvailable = (): Promise<SensorInfo> => {
};

type SensorInfo = {
  available: boolean;        // Whether biometric auth is available
  biometryType?: BiometryType; // 'Biometrics' | 'FaceID' | 'TouchID' | 'OpticID' | 'None' | 'Unknown'
  isDeviceSecure: boolean;  // Whether the device has a passcode/PIN/password set
  error?: string;            // Error message if not available
  errorCode?: string;        // Error code if not available (platform-specific)
}
```

**Platform Notes:**
- `errorCode` is available on both iOS and Android platforms
- iOS returns error codes like `"BIOMETRY_NOT_AVAILABLE"`, `"BIOMETRY_NOT_ENROLLED"`, etc. (see [Error Codes](#error-codes))
- Android returns descriptive error codes like `"BiometricErrorNoHardware"`, `"BiometricErrorNoneEnrolled"`, etc.
- The `error` property provides human-readable messages on both platforms

#### `simplePrompt(promptMessage, options?)`

Performs basic biometric authentication with a custom message.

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

**Returns:** `Promise<BiometricAuthResult>` - check `result.success` for the outcome

#### `authenticateWithOptions(options)`

Enhanced authentication with customizable options and detailed results.

```typescript
const authenticateWithOptions = (options: AuthOptions): Promise<AuthResult> => {
};

type AuthOptions = {
  title?: string;                    // Dialog title
  subtitle?: string;                 // Dialog subtitle
  description?: string;              // Additional description
  cancelLabel?: string;              // Cancel button text
  fallbackLabel?: string;            // Fallback button text
  allowDeviceCredentials?: boolean;  // Allow PIN/password fallback
  disableDeviceFallback?: boolean;   // Disable fallback options
  returnAuthType?: boolean;          // Include authType in result (see AuthType enum)
}

type AuthResult = {
  success: boolean;          // Authentication result
  error?: string;            // Error message if failed
  errorCode?: string;        // Error code if failed
  authType?: AuthType;       // How the user authenticated (only when returnAuthType is true)
}
```

### Key Management

**Important note:** RSA keys are stored in the regular keychain (not Secure Enclave on iOS) and may have different security characteristics compared to EC256 keys. For maximum security, EC256 keys are recommended as they can leverage hardware-backed storage when available.

#### `createKeys(keyAlias?, keyType?, biometricStrength?, allowDeviceCredentials?, failIfExists?)`

Generates cryptographic keys for secure biometric operations. Optionally accepts a custom key alias, key type, and additional options.

```typescript
const createKeys = (
  keyAlias?: string,
  keyType?: 'ec256' | 'rsa2048',
  biometricStrength?: BiometricStrength,
  allowDeviceCredentials?: boolean,
  failIfExists?: boolean
): Promise<KeyResult> => {
};

type KeyResult = {
  publicKey: string;         // Base64 X.509 SPKI DER
}
```

**Parameters:**
- `keyAlias` (optional): Custom key identifier. If not provided, uses the configured default alias.
- `keyType` (optional): Type of cryptographic key to generate. Defaults to `'ec256'` on iOS and `'rsa2048'` on Android.
- `biometricStrength` (optional): Uses `BiometricStrength.Strong` or `BiometricStrength.Weak`. On iOS, `Strong` binds new keys to `.biometryCurrentSet`; `Weak`/unset uses `.biometryAny` for backward compatibility.
- `allowDeviceCredentials` (optional, default `false`): When `true`, the key can be unlocked by biometrics OR device credentials (PIN/passcode). On iOS this uses `.userPresence` to allow passcode fallback; on Android this requires API 30+.
- `failIfExists` (optional, default `false`): When `true`, rejects with `KEY_ALREADY_EXISTS` if a key with the alias already exists instead of overwriting it.

**iOS migration guidance**
- Existing keys keep the access-control policy they were created with; this setting only affects newly created keys.
- If you switch iOS key creation to `BiometricStrength.Strong`, recreate keys (`deleteKeys` + `createKeys`) to migrate.
- Keys created with `.biometryCurrentSet` are invalidated when biometric enrollment changes.

> 📖 **For detailed key type information, security considerations, and advanced usage patterns, see the [Cryptographic Keys Guide](./docs/CRYPTOGRAPHIC_KEYS.md)**

**⚠️ Platform Behavior Notes:**

| Behavior | iOS | Android |
|----------|-----|---------|
| **Biometric prompt during `createKeys()`** | Silent - no prompt shown | Silent - no prompt shown |
| **Key storage** | EC256 uses Secure Enclave; RSA uses regular Keychain | Android Keystore (hardware-backed when available) |
| **Authentication requirement** | Enforced when the key is used (e.g. `verifyKeySignature()`) | Enforced when the key is used (e.g. `verifyKeySignature()`) |
| **Requirement at creation time** | A device passcode must be set | A strong (Class 3) biometric must be enrolled — or a device credential when `allowDeviceCredentials: true` (API 30+) |

On both platforms, key generation is silent — no biometric prompt appears during `createKeys()`. Setting `setUserAuthenticationRequired(true)` (Android) or a Keychain access control (iOS) means authentication is required to *use* the private key, so the biometric prompt appears during signing operations like `verifyKeySignature()` / `signWithOptions()`, not during key creation.

One platform difference to be aware of: Android refuses to generate an auth-bound key unless a strong (Class 3) biometric is enrolled, rejecting with `CREATE_KEYS_ERROR: "At least one biometric must be enrolled"`. Devices whose only biometric is a weak/convenience one (e.g. camera-based face unlock on many budget devices) can only create keys with `allowDeviceCredentials: true` (Android 11+ / API 30+), which lets the device PIN/pattern/password unlock the key.

**Example:**
```javascript
import { createKeys } from '@sbaiahmed1/react-native-biometrics';

// Create keys with platform defaults
const result = await createKeys();
console.log('Keys created:', result.publicKey);

// Create keys with specific type
const rsaKeys = await createKeys(undefined, 'rsa2048');
const ecKeys = await createKeys(undefined, 'ec256');
```

#### `createKeysWithOptions(options?)`

Options-object variant of `createKeys` with one additional capability: `requireAuthentication: false` creates a Keystore/Keychain-backed key that can sign **without any biometric prompt** (see [`sign()`](#signoptions)).

```typescript
const createKeysWithOptions = (options?: {
  keyAlias?: string;
  keyType?: 'ec256' | 'rsa2048';
  requireAuthentication?: boolean;   // default true (same behavior as createKeys)
  biometricStrength?: BiometricStrength;   // ignored when requireAuthentication is false
  allowDeviceCredentials?: boolean;        // ignored when requireAuthentication is false
  failIfExists?: boolean;
  useStrongBox?: boolean;                  // Android only, default true
}): Promise<KeyResult> => {
};
```

With `requireAuthentication: false`:
- The private key remains non-exportable in the Android Keystore / iOS Keychain, but using it never requires user authentication. Non-exportability is guaranteed on all paths; hardware residency depends on platform and key type — Android keys are TEE/StrongBox-backed, iOS EC keys use the Secure Enclave on device, while iOS RSA keys live in the regular Keychain without hardware protection.
- No biometric enrollment or passcode is required at creation time on either platform (iOS uses `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`, so the key is only usable while the device is unlocked).

**Example:**
```javascript
const result = await createKeysWithOptions({
  keyAlias: 'server-auth-key',
  keyType: 'rsa2048',
  requireAuthentication: false,
});
```

**Opting out of StrongBox (Android):** by default, keys go into StrongBox when the device has one, with a TEE fallback if StrongBox generation fails. On some devices StrongBox rejects valid auth tokens, so `signWithOptions()` and `verifyKeySignature()` fail with `KEY_USER_NOT_AUTHENTICATED` right after a successful prompt ([#112](https://github.com/sbaiahmed1/react-native-biometrics/issues/112)). Pass `useStrongBox: false` to create the key in the TEE instead. The key stays hardware-backed and non-exportable, but StrongBox isolates it more strongly, so only opt out on devices where StrongBox misbehaves. The option takes effect at creation; recreate the key to change it. iOS ignores it.
```javascript
const result = await createKeysWithOptions({
  keyType: 'ec256',
  useStrongBox: false,
});
```

#### `keyExists(keyAlias?)`

Checks whether a key exists for the alias without triggering any biometric prompt.

```typescript
const keyExists = (keyAlias?: string): Promise<boolean> => {
};
```

#### `getPublicKey(keyAlias?)`

Retrieves the public key without triggering any biometric prompt. Like the `publicKey` returned by `createKeys`, the result is base64-encoded **X.509 SubjectPublicKeyInfo DER on both platforms and for both key types**, so, once base64-decoded, it can be consumed directly by standard tooling (`openssl pkey -pubin -inform DER`). Rejects with `KEY_NOT_FOUND` if no key exists. On iOS, a biometric-gated key may reject with `KEY_REQUIRES_AUTHENTICATION` — the Keychain can refuse even a non-interactive lookup of an auth-bound key — so for those keys capture the `publicKey` returned by `createKeys` at creation time instead (Android is unaffected).

```typescript
const getPublicKey = (keyAlias?: string): Promise<{
  publicKey: string;   // Base64 X.509 SPKI DER
  keyType?: string;    // 'rsa2048' | 'ec256'
}> => {
};
```

#### `sign(options)`

Signs data **without any user authentication prompt**. Only works with keys created via `createKeysWithOptions({ requireAuthentication: false })`; on a biometric-gated key it never prompts — it resolves with `{ success: false, errorCode: 'KEY_REQUIRES_AUTHENTICATION' }` (use `signWithOptions()` for those keys).

```typescript
const sign = (options: {
  keyAlias?: string;
  data: string;
  inputEncoding?: InputEncoding;      // 'utf8' (default) | 'base64'
  algorithm?: SignatureAlgorithm;     // defaults to the SHA-256 variant for the key type
}): Promise<SignatureResult> => {
};

enum SignatureAlgorithm {
  SHA256withRSA = 'SHA256withRSA',
  SHA512withRSA = 'SHA512withRSA',
  SHA256withECDSA = 'SHA256withECDSA',
  SHA512withECDSA = 'SHA512withECDSA',
}
```

**Error codes:** `KEY_NOT_FOUND`, `KEY_REQUIRES_AUTHENTICATION`, `INVALID_ALGORITHM` (algorithm/key-type mismatch), `UNSUPPORTED_ALGORITHM` (e.g. SHA-512 on an Android key minted before SHA-512 support or inside StrongBox), `INVALID_INPUT_ENCODING`.

**Example:**
```javascript
const result = await sign({
  keyAlias: 'server-auth-key',
  data: payload,
  algorithm: SignatureAlgorithm.SHA512withRSA,
});
if (result.success) {
  console.log('Signature:', result.signature);
}
```

#### `deleteKeys(keyAlias?: string)`

Deletes previously created cryptographic keys. Optionally accepts a custom key alias.

```typescript
const deleteKeys = (keyAlias?: string): Promise<DeleteResult> => {
};

type DeleteResult = {
  success: boolean;          // Whether deletion succeeded
}
```

**Example:**
```javascript
import { deleteKeys } from '@sbaiahmed1/react-native-biometrics';

// Delete keys with default (configured) alias
try {
  const result = await deleteKeys();
  console.log('Keys deleted successfully');
} catch (error) {
  console.error('Error deleting keys:', error);
}

// Delete keys with custom alias
try {
  const result = await deleteKeys('com.myapp.biometric.backup');
  console.log('Keys deleted with custom alias');
} catch (error) {
  console.error('Error deleting keys:', error);
}
```

#### `getAllKeys(customAlias?)`

Retrieves the library's stored key(s): with no argument it returns the key(s) under the default (configured) alias; pass a custom alias to look up that alias instead.

```typescript
const getAllKeys = (customAlias?: string): Promise<GetAllKeysResult> => {
};

type GetAllKeysResult = {
  keys: Array<{
    alias: string;           // Key identifier/alias
    publicKey: string;       // Base64 X.509 SPKI DER
  }>;
}
```

**Usage Examples:**

```typescript
// With no alias, returns the key(s) stored under the default (configured) alias
const defaultKeys = await getAllKeys();
console.log(`Found ${defaultKeys.keys.length} keys`);

// Look up a specific custom alias instead
const customKeys = await getAllKeys('my-custom-alias');
console.log(`Found ${customKeys.keys.length} keys with custom alias`);
```

### Device Security

#### `getDeviceIntegrityStatus()`

Checks the integrity and security status of the device, including detection of compromised devices (rooted/jailbroken) and active runtime instrumentation (Frida/Xposed).

```typescript
const getDeviceIntegrityStatus = (): Promise<DeviceIntegrityResult> => {
};

type DeviceIntegrityResult = {
  // Platform-specific properties
  isRooted?: boolean;           // 🤖 ANDROID ONLY: Whether device is rooted
  isJailbroken?: boolean;       // 🍎 iOS ONLY: Whether device is jailbroken
  isKeyguardSecure?: boolean;   // 🤖 ANDROID ONLY: Whether device lock is secure
  hasSecureHardware?: boolean;  // 🤖 ANDROID ONLY: Whether secure hardware is available

  // Cross-platform properties
  hasRuntimeHooks?: boolean;    // 🤖🍎 Whether an instrumentation framework (Frida, Xposed/LSPosed) is actively injected into the process
  isDebuggerAttached?: boolean; // 🤖🍎 Whether a debugger is attached — informational only, does NOT affect isCompromised (debuggers are routine in development)
  runtimeHookDetails?: {        // 🤖🍎 Per-framework breakdown of the hook detection
    fridaDetected: boolean;     // 🤖🍎 Frida artifacts, mapped libraries, or default server port detected
    xposedDetected?: boolean;   // 🤖 ANDROID ONLY: Xposed/EdXposed/LSPosed/Substrate detected
  };
  isCompromised: boolean;       // 🤖🍎 Overall compromise status (always present)
  riskLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';  // 🤖🍎 Risk assessment (always present)
  error?: string;               // 🤖🍎 Error message if check failed
}
```

> [!NOTE]
> **Runtime hook detection is best-effort.** Detected hooks set `isCompromised: true` and `riskLevel: 'HIGH'`, but a negative result is not proof of integrity: an attacker who already controls the runtime can hook the detection itself, rename binaries, or move frida-server off its default port. These checks raise the bar — for server-verifiable integrity signals, pair them with [Play Integrity](https://developer.android.com/google/play/integrity) (Android) and [App Attest](https://developer.apple.com/documentation/devicecheck) (iOS).
>
> Two environment notes: on Android the frida-server port probe requires the host app to hold `android.permission.INTERNET` (virtually all React Native apps do) — the library does not declare it for you, and without it that single probe silently reports nothing. On the iOS **Simulator**, localhost is shared with the macOS host, so a `frida-server` running on your Mac will register as a hook inside the simulator; verify hook detection on a physical device.

**Example:**
```javascript
import { getDeviceIntegrityStatus } from '@sbaiahmed1/react-native-biometrics';

const checkDeviceSecurity = async () => {
  try {
    const status = await getDeviceIntegrityStatus();

    if (status.isCompromised) {
      console.warn('⚠️ Device security compromised!');
      console.log('Risk level:', status.riskLevel);

      if (status.isRooted) {
        // Android ONLY
        console.log('📱 Device is rooted');
      }

      if (status.isJailbroken) {
        // IOS ONLY
        console.log('📱 Device is jailbroken');
      }

      if (status.hasRuntimeHooks) {
        console.log('🪝 Runtime instrumentation detected:', status.runtimeHookDetails);
      }

      // Handle compromised device (e.g., restrict functionality)
      return false;
    } else {
      console.log('✅ Device security intact');
      console.log('Risk level:', status.riskLevel);
      return true;
    }
  } catch (error) {
    console.error('💥 Device integrity check failed:', error);
    return false;
  }
};
```

**Platform Compatibility:**

| Property | Android | iOS | Description |
|----------|---------|-----|-------------|
| `isRooted` | ✅ | ❌ | Detects if Android device is rooted |
| `isJailbroken` | ❌ | ✅ | Detects if iOS device is jailbroken |
| `isKeyguardSecure` | ✅ | ❌ | Checks if device lock screen is secure |
| `hasSecureHardware` | ✅ | ❌ | Verifies secure hardware availability |
| `isCompromised` | ✅ | ✅ | Overall security compromise status |
| `riskLevel` | ✅ | ✅ | Risk assessment level |
| `error` | ✅ | ✅ | Error message if check fails |

**Security Considerations:**
- Device integrity checks are not foolproof and can be bypassed by sophisticated attackers
- Use this as an additional security layer, not as the sole security measure
- Consider implementing server-side validation for critical operations
- The risk level assessment helps you make informed decisions about feature restrictions
- Platform-specific properties (`isRooted`/`isJailbroken`) will be `undefined` on the opposite platform

### Debugging & Diagnostics

#### `getDiagnosticInfo()`

Returns comprehensive diagnostic information about the device's biometric capabilities.

```typescript
const getDiagnosticInfo = (): Promise<DiagnosticInfo> => {
};

type DiagnosticInfo = {
  platform: string;                 // 'iOS' or 'Android'
  osVersion: string;                // Operating system version
  deviceModel: string;              // Device model information
  biometricCapabilities: string[];  // Available biometric types
  securityLevel: string;            // 'SecureHardware' or 'Software'
  keyguardSecure: boolean;          // Whether device lock is secure
  enrolledBiometrics: string[];     // Currently enrolled biometric types
  lastError?: string;               // Last error encountered (if any)
}
```

#### `runBiometricTest()`

Runs a comprehensive test of biometric functionality and returns detailed results.

```typescript
const runBiometricTest = (): Promise<BiometricTestResult> => {
};

type BiometricTestResult = {
  success: boolean;                 // Overall test success
  results: {
    sensorAvailable: boolean;         // Biometric sensor availability
    canAuthenticate: boolean;         // Authentication capability
    hardwareDetected: boolean;        // Hardware detection
    hasEnrolledBiometrics: boolean;   // Enrolled biometrics check
    secureHardware: boolean;          // Secure hardware availability
  };
  errors: string[];                 // Critical errors found
  warnings: string[];               // Non-critical warnings
}
```

#### `setDebugMode(enabled: boolean)`

Enables or disables debug logging for the biometric library.

```typescript
const setDebugMode = (enabled: boolean): Promise<void> => {
};
```

**Parameters:**
- `enabled` (boolean): Whether to enable debug mode

**Usage:**
- When enabled, all library operations will log detailed information
- **iOS**: Check Xcode console for `[ReactNativeBiometrics Debug]` messages
- **Android**: Check Logcat for `ReactNativeBiometrics Debug` tags
- The native messages above appear in any build; the JS log entries (`getLogs()`, Metro console) only appear in development builds

### Logging & Monitoring

The library includes a comprehensive centralized logging system for debugging and monitoring biometric operations.

The library only logs in development builds (when `__DEV__` is true). Release builds compile its logging out, so in production library calls produce no log entries; use the returned `errorCode` values and rejections to track failures there. See the [logging guide](docs/LOGGING.md#development-and-release-builds).

#### `enableLogging(enabled: boolean)`

Enables or disables the centralized logging system.

```typescript
const enableLogging = (enabled: boolean): void => {
};
```

#### `setLogLevel(level: LogLevel)`

Sets the minimum log level for output.

```typescript
enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3
}

const setLogLevel = (level: LogLevel): void => {
};
```

#### `configureLogger(config: LoggerConfig)`

Configures the logger with advanced options.

```typescript
type LoggerConfig = {
  enabled: boolean;
  level: LogLevel;
  useColors: boolean;
  prefix: string;
  includeTimestamp: boolean;
  includeContext: boolean;
  maxStoredLogs: number;
};

const configureLogger = (config: Partial<LoggerConfig>): void => {
};
```

#### `getLogs()`

Retrieves stored log entries for analysis.

```typescript
type LogEntry = {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: string;
};

const getLogs = (): LogEntry[] => {
};
```

#### `clearLogs()`

Clears all stored log entries.

```typescript
const clearLogs = (): void => {
};
```

**Example Usage:**
```typescript
import {
  enableLogging,
  setLogLevel,
  LogLevel,
  configureLogger,
  getLogs,
  isSensorAvailable
} from '@sbaiahmed1/react-native-biometrics';

// Enable logging with INFO level
enableLogging(true);
setLogLevel(LogLevel.INFO);

// Configure advanced logging options
configureLogger({
  useColors: true,
  prefix: '[MyApp]',
  includeTimestamp: true,
  includeContext: true,
  maxStoredLogs: 1000
});

// Perform biometric operations - they will be automatically logged
const sensorInfo = await isSensorAvailable();

// Retrieve logs for analysis
const logs = getLogs();
console.log('Recent logs:', logs);
```

**For detailed logging documentation, see [docs/LOGGING.md](./docs/LOGGING.md).**

### Key Integrity Validation

#### `validateKeyIntegrity(keyAlias?: string): Promise<KeyIntegrityResult>`
Performs comprehensive validation of key integrity including format checks, accessibility tests, signature validation, and hardware backing verification. On Android API 31+, the result also reports `strongBoxBacked` in `integrityChecks` when the backing type can be distinguished.

If the key requires authentication, the signature test shows a prompt first. On Android, it can show a second prompt when Keystore discards the signing operation, as described under `signWithOptions()` below. If that attempt fails too, `signatureTestPassed` is `false`.

#### `verifyKeySignature(keyAlias?, data, promptTitle?, promptSubtitle?, cancelButtonText?, returnAuthType?): Promise<SignatureResult>`
Generates a cryptographic signature for the provided data using the specified key.

- `data`: The data to be signed.
- `keyAlias` (optional): The alias of the key to use for signing.
- `promptTitle` (optional): Title text displayed in the signature prompt dialog.
- `promptSubtitle` (optional): Subtitle text providing additional context in the prompt dialog (Android only).
- `cancelButtonText` (optional): Text for the cancel button in the prompt dialog (Android only).
- `returnAuthType` (optional): When `true`, includes `authType` in the result indicating how the user authenticated.
- Returns a `SignatureResult` with `success`, `signature`, `error`, `errorCode`, and optionally `authType` (when `returnAuthType` is `true`).

#### `signWithOptions(options: SignatureOptions): Promise<SignatureResult>` 🆕

Signs data with advanced security controls, including the ability to disable device credential fallback.

```typescript
import { InputEncoding, BiometricStrength } from '@sbaiahmed1/react-native-biometrics';

type SignatureOptions = {
  keyAlias?: string;                      // Key alias to use for signing
  data: string;                           // Data to sign
  inputEncoding?: InputEncoding;          // Input encoding: InputEncoding.UTF8 (default) or InputEncoding.Base64
  promptTitle?: string;                   // Prompt title
  promptSubtitle?: string;                // Prompt subtitle (Android only)
  cancelButtonText?: string;              // Cancel button text
  biometricStrength?: BiometricStrength;  // Android only; no effect on the prompt (see below)
  disableDeviceFallback?: boolean;        // Prevent PIN/pattern fallback (Android only)
  returnAuthType?: boolean;               // Include authType in result (see AuthType enum)
};

// InputEncoding enum values:
// - InputEncoding.UTF8: Data is treated as a UTF-8 string (default)
// - InputEncoding.Base64: Data is decoded from base64 before signing (for WebAuthn/binary data)
```

**`biometricStrength` has no effect on the signing prompt.** Android Keystore keys can only be unlocked by Class 3 (strong) biometrics or the device credential (`KeyProperties` has no weak-biometric auth type), and a `BiometricPrompt` that carries a `CryptoObject` throws if Class 2 (weak) biometrics are allowed. `signWithOptions` therefore shows the authenticators the key was created with, whatever you pass here. Camera-based face unlock is Class 2 on most phones, so it does not appear in the signing prompt even with `BiometricStrength.Weak`; fingerprint does, and so does Class 3 face unlock on the few phones that have it. To let face-unlock users sign anyway, authenticate them first with `authenticateWithOptions({ biometricStrength: BiometricStrength.Weak })` and then call `sign()` on a key created with `createKeysWithOptions({ requireAuthentication: false })`. That signature is tied to the biometric only by your app's flow, not by the hardware, so treat it as a weaker guarantee.

**Android can show a second prompt.** Some devices, StrongBox phones in particular, discard the signing operation when the prompt is open too long, so signing fails even though the user authenticated. `signWithOptions` then shows the prompt once more, with the same title and subtitle, on a new signing operation. Canceling it returns `USER_CANCELED`. If Keystore discards the operation again, the result has `errorCode: 'SIGNATURE_OPERATION_EXPIRED'`. `verifyKeySignature()` behaves the same way.

**Example - Requiring biometrics only (no PIN fallback):**
```javascript
import { signWithOptions, BiometricStrength, InputEncoding } from '@sbaiahmed1/react-native-biometrics';

// High-security signing - biometrics only, no PIN fallback
const result = await signWithOptions({
  keyAlias: 'transaction_key',
  data: JSON.stringify({ amount: 1000, recipient: 'user123' }),
  promptTitle: 'Authorize Transaction',
  promptSubtitle: 'Use biometrics to sign this transaction',
  biometricStrength: BiometricStrength.Strong,
  disableDeviceFallback: true,  // Fail if biometrics unavailable
});

if (result.success) {
  console.log('Signature:', result.signature);
} else if (result.errorCode === 'BIOMETRIC_NOT_AVAILABLE') {
  console.log('Biometrics required but not available');
}
```

**When to use `disableDeviceFallback: true`:**
- High-value financial transactions
- Multi-factor authentication where biometric is the second factor
- Operations requiring proof of physical presence
- Security-critical actions that must not fall back to knowledge-based authentication

**Using base64 input for WebAuthn/binary data:**
```javascript
import { signWithOptions, InputEncoding } from '@sbaiahmed1/react-native-biometrics';

// When your challenge is binary data (e.g., from WebAuthn)
const binaryChallenge = 'SGVsbG8gV29ybGQh'; // base64-encoded bytes

const result = await signWithOptions({
  keyAlias: 'webauthn_key',
  data: binaryChallenge,
  inputEncoding: InputEncoding.Base64,  // Decode as binary, not UTF-8
  promptTitle: 'Authenticate',
});
```

This avoids double-encoding issues when working with WebAuthn challenges or other binary data that's already base64-encoded.

#### `validateSignature(keyAlias, data, signature): Promise<SignatureValidationResult>`
Validates a signature against the original data using the public key.

```typescript
const validateSignature = (
  keyAlias: string = '',   // pass '' to use the default (configured) alias
  data: string,
  signature: string
): Promise<SignatureValidationResult> => {
};
```

#### `sha256(data: string, inputEncoding?: 'utf8' | 'base64'): Promise<Sha256Result>`

Computes a SHA-256 hash of the provided data using native platform cryptography.

```typescript
type Sha256Result = {
  hash: string;    // Base64-encoded SHA-256 hash
  error?: string;  // Error message if hashing failed
}
```

**Parameters:**
- `data`: The data to hash.
- `inputEncoding` (optional, default `'utf8'`): How to interpret the input data. Use `'base64'` if the data is already base64-encoded binary.

**Example:**
```javascript
import { sha256 } from '@sbaiahmed1/react-native-biometrics';

const result = await sha256('Hello, world!');
console.log('Hash:', result.hash); // Base64-encoded SHA-256 hash
```

#### `getKeyAttributes(keyAlias?: string): Promise<KeyAttributesResult>`
Retrieves detailed attributes and security properties of the specified key.

**Example:**
```javascript
import {
  validateKeyIntegrity,
  verifyKeySignature,
  validateSignature,
  getKeyAttributes
} from '@sbaiahmed1/react-native-biometrics';

// Validate key integrity
const integrityResult = await validateKeyIntegrity('my-key');
console.log('Key valid:', integrityResult.valid);
console.log('Hardware backed:', integrityResult.integrityChecks.hardwareBacked);
console.log('StrongBox backed:', integrityResult.integrityChecks.strongBoxBacked); // Android API 31+ only

// Generate and validate signature
const data = 'Hello, secure world!';
const signatureResult = await verifyKeySignature('my-key', data);
if (signatureResult.success && signatureResult.signature) {
  const validationResult = await validateSignature('my-key', data, signatureResult.signature);
  console.log('Signature valid:', validationResult.valid);
}

// Get key attributes
const attributes = await getKeyAttributes('my-key');
if (attributes.exists) {
  console.log('Algorithm:', attributes.attributes.algorithm);
  console.log('Key size:', attributes.attributes.keySize);
  console.log('Security level:', attributes.attributes.securityLevel);
}
```

### Biometric Change Detection

Monitor real-time changes to device biometric settings and enrollments.

#### `subscribeToBiometricChanges(callback: (event: BiometricChangeEvent) => void): EventSubscription`

Subscribes to biometric change events. Returns an event subscription that can be used to unsubscribe later.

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

#### `unsubscribeFromBiometricChanges(subscription: EventSubscription): void`

Unsubscribes from biometric change events to prevent memory leaks.

**Parameters:**
- `subscription`: The subscription object returned from `subscribeToBiometricChanges`

**Example:**
```javascript
import { unsubscribeFromBiometricChanges } from '@sbaiahmed1/react-native-biometrics';

unsubscribeFromBiometricChanges(subscription);
```

#### `startBiometricChangeDetection(): Promise<void>`

Starts monitoring for biometric changes. Must be called explicitly to begin detection after subscribing.

**Returns:** `Promise<void>` - Resolves when detection has started

**Example:**
```javascript
import { startBiometricChangeDetection } from '@sbaiahmed1/react-native-biometrics';

await startBiometricChangeDetection();
console.log('Monitoring biometric changes...');
```

#### `stopBiometricChangeDetection(): Promise<void>`

Stops monitoring for biometric changes. Useful for conserving battery and resources.

**Returns:** `Promise<void>` - Resolves when detection has stopped

**Example:**
```javascript
import { stopBiometricChangeDetection } from '@sbaiahmed1/react-native-biometrics';

await stopBiometricChangeDetection();
console.log('Stopped monitoring');
```

#### `BiometricChangeEvent` Type

```typescript
interface BiometricChangeEvent {
  timestamp: number;        // Unix epoch milliseconds when the change occurred
  changeType: string;       // Type of change (see below)
  biometryType: string;     // Current biometry type
  available: boolean;       // Whether biometrics are available
  enrolled: boolean;        // Whether biometrics are enrolled
}
```

**Change Types:**
- `BIOMETRIC_ENABLED`: Biometrics became available
- `BIOMETRIC_DISABLED`: Biometrics became unavailable
- `ENROLLMENT_CHANGED`: Biometric enrollments added/removed
- `HARDWARE_UNAVAILABLE`: Biometric hardware changed
- `STATE_CHANGED`: General state change

**Complete Example:**
```javascript
import React, { useEffect, useState } from 'react';
import {
  subscribeToBiometricChanges,
  unsubscribeFromBiometricChanges,
  startBiometricChangeDetection,
  stopBiometricChangeDetection
} from '@sbaiahmed1/react-native-biometrics';

const MyComponent = () => {
  const [subscription, setSubscription] = useState(null);

  useEffect(() => {
    // Subscribe to changes
    const sub = subscribeToBiometricChanges((event) => {
      console.log('Biometric change:', event.changeType);

      if (event.changeType === 'BIOMETRIC_DISABLED') {
        alert('Biometrics were disabled on this device');
      }
    });
    setSubscription(sub);

    // Start detection
    startBiometricChangeDetection();

    // Cleanup on unmount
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

**For comprehensive documentation including platform-specific behavior, implementation details, and best practices, see [BIOMETRIC_CHANGE_DETECTION.md](./BIOMETRIC_CHANGE_DETECTION.md).**

### Error Codes

Error codes are platform-specific. iOS and Android often use different names for the same condition (for example `USER_CANCEL` on iOS and `USER_CANCELED` on Android), so check for both when you branch on a code.

#### How codes are returned

- **Rejected promise, code in `error.code`:** `simplePrompt()`, `authenticateWithOptions()`, `createKeys()`, `createKeysWithOptions()`, `deleteKeys()`, `getPublicKey()`, `getAllKeys()` and `configureKeyAlias()`.
- **Resolved result, code in `result.errorCode`:** `isSensorAvailable()` (with `available: false`), `signWithOptions()`, `verifyKeySignature()` and `sign()` (with `success: false`), and `getKeyAttributes()` on iOS.

`validateKeyIntegrity()` and `validateSignature()` report failures only as an `error` message, without a code.

```typescript
try {
  await simplePrompt('Confirm your identity');
} catch (error: any) {
  if (error.code === 'USER_CANCEL' || error.code === 'USER_CANCELED') {
    // The user dismissed the prompt
  }
}

const result = await signWithOptions({ data: payload });
if (!result.success && result.errorCode === 'KEY_NOT_FOUND') {
  // Create the key first
}
```

#### Setup codes

Calls that need the native module reject with this code when it is missing — in Expo Go or when the app wasn't rebuilt after installing the library. This applies even to functions that otherwise resolve with an `errorCode`, such as `isSensorAvailable()`. APIs that run only in JavaScript keep working: `configure()` without a `keyAlias`, `getLogs()`, `clearLogs()`, and `subscribeToBiometricChanges()` (which never fires). Don't treat their success as a sign that biometrics are available.

| Code | Description | Platform |
|------|-------------|----------|
| `NATIVE_MODULE_UNAVAILABLE` | The native module isn't linked. Use a development build instead of Expo Go, or rebuild the app (and run `pod install` on iOS). | Both |

#### Same condition, different code

| Condition | iOS | Android |
|-----------|-----|---------|
| User canceled the prompt | `USER_CANCEL` | `USER_CANCELED` |
| System canceled the prompt | `SYSTEM_CANCEL` | `SYSTEM_CANCELED` |
| Too many failed attempts | `BIOMETRY_LOCKOUT` | `BIOMETRIC_LOCKOUT`, `BIOMETRIC_LOCKOUT_PERMANENT` |
| No biometrics enrolled | `BIOMETRY_NOT_ENROLLED` | `NO_BIOMETRICS_ENROLLED` (prompts), `BiometricErrorNoneEnrolled` (`isSensorAvailable`) |
| No biometric hardware | `BIOMETRY_NOT_AVAILABLE` | `NO_BIOMETRIC_HARDWARE` (prompts), `BiometricErrorNoHardware` (`isSensorAvailable`) |
| No passcode / device credential set | `PASSCODE_NOT_SET` | `NO_DEVICE_CREDENTIAL` |

#### Authentication codes

`simplePrompt()` and `authenticateWithOptions()` reject with these codes. `signWithOptions()` and `verifyKeySignature()` resolve with the Android codes in `errorCode` when the prompt fails. On iOS, `isSensorAvailable()` reports its `errorCode` from the same iOS set.

| Code | Description | Platform |
|------|-------------|----------|
| `USER_CANCEL` | The user canceled authentication. | iOS |
| `USER_FALLBACK` | The user tapped the fallback button (for example "Enter Password"). | iOS |
| `SYSTEM_CANCEL` | The system canceled authentication, for example because the app moved to the background. | iOS |
| `AUTHENTICATION_FAILED` | The user did not provide valid credentials. | iOS |
| `BIOMETRY_NOT_AVAILABLE` | Biometry can't be used. `simplePrompt()` and `authenticateWithOptions()` return this for any failed pre-check, including no enrollment; call `isSensorAvailable()` for the specific reason. | iOS |
| `BIOMETRY_NOT_ENROLLED` | No Face ID, Touch ID or Optic ID identity is enrolled. | iOS |
| `BIOMETRY_LOCKOUT` | Biometry is locked after too many failed attempts; the passcode is needed to unlock it. | iOS |
| `PASSCODE_NOT_SET` | No device passcode is set. | iOS |
| `INVALID_CONTEXT` | The authentication context was invalidated. | iOS |
| `NOT_INTERACTIVE` | Authentication needs UI, but showing UI is not allowed. | iOS |
| `UNKNOWN_ERROR` | Any other LocalAuthentication error (for example an app cancel); the message includes the native code. | iOS |
| `USER_CANCELED` | The user canceled authentication or tapped the cancel button. | Android |
| `SYSTEM_CANCELED` | The system canceled authentication, for example because the app moved to the background. | Android |
| `BIOMETRIC_UNAVAILABLE` | The biometric hardware is temporarily unavailable. | Android |
| `BIOMETRIC_TIMEOUT` | The prompt timed out. | Android |
| `BIOMETRIC_LOCKOUT` | Too many failed attempts; biometrics are locked for a while. | Android |
| `BIOMETRIC_LOCKOUT_PERMANENT` | Too many failed attempts; biometrics stay locked until the user unlocks the device with their PIN, pattern or password. | Android |
| `NO_BIOMETRICS_ENROLLED` | No biometric is enrolled. | Android |
| `NO_BIOMETRIC_HARDWARE` | The device has no biometric hardware. | Android |
| `NO_DEVICE_CREDENTIAL` | Device credentials were requested, but no PIN, pattern or password is set. | Android |
| `BIOMETRIC_ERROR` | Any other `BiometricPrompt` error (unable to process, no space, vendor error). `isSensorAvailable()` also rejects with it on an unexpected exception. | Android |
| `PROMPT_ERROR` | The biometric prompt could not be shown. | Android |
| `ACTIVITY_ERROR` | `simplePrompt()` only: there is no active activity to show the prompt in. | Android |
| `NO_ACTIVITY` | `authenticateWithOptions()` only: there is no active activity to show the prompt in. | Android |

#### Sensor availability codes (Android)

On Android, `isSensorAvailable()` resolves with `available: false` and one of these `errorCode` values. iOS uses the codes from [Authentication codes](#authentication-codes).

| Code | Description | Platform |
|------|-------------|----------|
| `BiometricErrorNoHardware` | The device has no biometric hardware. | Android |
| `BiometricErrorHwUnavailable` | The biometric hardware is temporarily unavailable. | Android |
| `BiometricErrorNoneEnrolled` | No biometric of the requested strength is enrolled. | Android |
| `BiometricErrorSecurityUpdateRequired` | A security update is required before biometrics can be used. | Android |
| `BiometricErrorUnsupported` | The requested authenticator type is not supported on this Android version. | Android |
| `BiometricStatusUnknown` | Android could not determine biometric availability. | Android |

#### Signing codes

`signWithOptions()`, `verifyKeySignature()` and `sign()` resolve with `success: false` and one of these codes in `errorCode`. On Android, prompt failures in `signWithOptions()` and `verifyKeySignature()` use the Android [authentication codes](#authentication-codes). On iOS, Keychain lookup failures use the [iOS Keychain status codes](#ios-keychain-status-codes).

| Code | Description | Platform |
|------|-------------|----------|
| `INVALID_INPUT` | `sign()` was called with empty `data`. | Both |
| `INVALID_INPUT_ENCODING` | `inputEncoding` is `'base64'`, but `data` is not valid base64. | Both |
| `KEY_NOT_FOUND` | No key exists for the alias. | Both |
| `KEY_REQUIRES_AUTHENTICATION` | `sign()` was called on a key that needs user authentication; use `signWithOptions()` for those keys. | Both |
| `INVALID_ALGORITHM` | `sign()`: the requested algorithm does not match the key type. | Both |
| `UNSUPPORTED_ALGORITHM` | `sign()`: the key does not support the requested algorithm (for example SHA-512 on an Android key created before SHA-512 support or inside StrongBox). | Both |
| `SIGNATURE_CREATION_FAILED` | Signing failed, including Keystore or Secure Enclave errors after a successful prompt; `error` contains the native message. | Both |
| `INVALID_KEY_TYPE` | The alias does not refer to a private key entry. | Android |
| `BIOMETRIC_NOT_AVAILABLE` | `signWithOptions()`: no authenticator the key accepts is available, or `disableDeviceFallback` is set for a key that only accepts device credentials. | Android |
| `ACTIVITY_NOT_AVAILABLE` | `signWithOptions()`: there is no active activity to show the prompt in. | Android |
| `PROMPT_ERROR` | `signWithOptions()`: the biometric prompt could not be shown. | Android |
| `KEY_USER_NOT_AUTHENTICATED` | Keystore rejected the signing operation despite successful authentication (OEM auth-token delivery bug; automatically retried before this is returned — prompt the user to try again) | Android |
| `SIGNATURE_OPERATION_EXPIRED` | Keystore discarded the signing operation after a successful prompt, usually because the prompt was open too long (seen with StrongBox keys). Returned only after an automatic second prompt failed the same way. Prompt the user to try again. | Android |
| `BIOMETRY_CURRENT_SET_CHANGED` | `signWithOptions()`: biometric enrollment changed since a key created with `biometricStrength: 'strong'` was made, so the key must be recreated. | iOS |
| `USER_CANCEL` | `signWithOptions()`: the user canceled authentication. | iOS |
| `AUTHENTICATION_FAILED` | `signWithOptions()`: authentication failed. | iOS |
| `KEY_ACCESS_FAILED` | `signWithOptions()`: the Secure Enclave reported corrupted key data. | iOS |

On iOS, `signWithOptions()`, `verifyKeySignature()` and `sign()` reject with `DATA_ENCODING_FAILED` if UTF-8 `data` can't be encoded.

#### Key management codes

`createKeys()`, `createKeysWithOptions()`, `deleteKeys()`, `getPublicKey()`, `getAllKeys()` and `configureKeyAlias()` reject with these codes.

| Code | Description | Platform |
|------|-------------|----------|
| `KEY_ALREADY_EXISTS` | `createKeys()` with `failIfExists: true` found an existing key with the alias. | Both |
| `KEY_NOT_FOUND` | `getPublicKey()`: no key exists for the alias. | Both |
| `CREATE_KEYS_ERROR` | Key creation failed: invalid key type or biometric strength, `allowDeviceCredentials` below API 30, no enrolled biometric, or a Keystore error. | Android |
| `DELETE_KEYS_ERROR` | Key deletion failed or could not be verified. | Android |
| `GET_PUBLIC_KEY_ERROR` | Reading the public key failed. | Android |
| `GET_ALL_KEYS_ERROR` | Listing keys failed. | Android |
| `INVALID_KEY_ALIAS` | `configureKeyAlias()` was called with an empty alias. | Android |
| `INVALID_PARAMETERS` | `createKeys()`: unsupported key type or biometric strength. | iOS |
| `DATA_ENCODING_FAILED` | The key alias could not be encoded. | iOS |
| `ACCESS_CONTROL_CREATION_FAILED` | The Keychain access control for the key could not be created. | iOS |
| `KEY_CREATION_FAILED` | The Secure Enclave or Keychain could not generate the key. | iOS |
| `PUBLIC_KEY_EXTRACTION_FAILED` | The public key could not be derived from the new or stored key. | iOS |
| `KEY_EXPORT_FAILED` | The public key could not be exported. | iOS |
| `KEY_DELETION_FAILED` | The key still exists after deletion. | iOS |
| `KEY_REQUIRES_AUTHENTICATION` | `getPublicKey()`: the Keychain refused a non-interactive lookup of a biometric-gated key; use the `publicKey` returned by `createKeys()`. | iOS |
| `KEYCHAIN_QUERY_FAILED` | `getAllKeys()`: the Keychain query returned an unexpected result. | iOS |
| `EMPTY_KEY_ALIAS` | `configureKeyAlias()` was called with an empty alias. | iOS |
| `INVALID_KEY_REFERENCE` | `getKeyAttributes()` (in `errorCode`): the Keychain returned an invalid key reference. | iOS |

#### iOS Keychain status codes

When a Keychain call fails, iOS maps the status to one of these codes. `deleteKeys()`, `getPublicKey()` and `getAllKeys()` reject with them; `signWithOptions()`, `verifyKeySignature()`, `sign()` and `getKeyAttributes()` return them in `errorCode`.

| Code | Description | Platform |
|------|-------------|----------|
| `KEY_NOT_FOUND` | No Keychain item was found (`errSecItemNotFound`). | iOS |
| `AUTHENTICATION_FAILED` | The Keychain reported an authentication failure (`errSecAuthFailed`). | iOS |
| `USER_CANCEL` | The user canceled a Keychain operation (`errSecUserCanceled`). | iOS |
| `SECURE_ENCLAVE_NOT_AVAILABLE` | The Keychain or Secure Enclave is not available (`errSecNotAvailable`). | iOS |
| `INVALID_PARAMETERS` | The Keychain rejected the query parameters (`errSecParam`). | iOS |
| `MEMORY_ALLOCATION_FAILED` | The Keychain could not allocate memory (`errSecAllocate`). | iOS |
| `KEY_ALREADY_EXISTS` | A Keychain item already exists (`errSecDuplicateItem`). | iOS |
| `INVALID_SIGNATURE_FORMAT` | The Keychain could not decode the data (`errSecDecode`). | iOS |
| `UNKNOWN_ERROR` | Any other status; the message includes the numeric status. | iOS |


## 📱 Example App

The library includes a comprehensive example app demonstrating all features and capabilities. The example app contains several demo components:

### Available Demo Components

#### 🔐 AuthExample
Demonstrates basic authentication flows:
- Simple biometric prompts
- Enhanced authentication with custom options
- Error handling and fallback scenarios

#### 🎨 ColorExample
Shows UI customization capabilities:
- Custom prompt styling
- Theme integration
- Visual feedback examples

#### 🔧 CombinedBiometricsDemo
Comprehensive demonstration of key management and security features:
- **Key Management**: Create, delete, and list biometric keys with custom aliases
- **Integrity Validation**: Comprehensive key integrity checks and validation
- **Signature Operations**: Generate and verify cryptographic signatures
- **Security Testing**: Automated test suite for all security features
- **Real-time Results**: Live display of test results and security status

This component combines the functionality of key management and integrity testing into a single, unified interface, making it easy to test and understand all security features.

#### 🐛 DebuggingExample
Debugging and diagnostic utilities:
- Device capability detection
- Comprehensive diagnostic information
- Debug logging controls
- Test result analysis

### Running the Example App

The example is an Expo app using [Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/) — the native projects are generated on first run, and Expo runs `pod install` for you on iOS. You still need [CocoaPods](https://cocoapods.org) installed (`pod` on your PATH) for the iOS build.

```bash
# from the repository root
yarn

# iOS
yarn example ios

# Android
yarn example android
```

The example app provides hands-on experience with all library features and serves as a reference implementation for integration patterns.

## 📊 Library Comparison

| Feature | @sbaiahmed1/react-native-biometrics | react-native-biometrics | react-native-touch-id |
|---------|-----------------------------------|------------------------|----------------------|
| **TypeScript Support** | ✅ Full support | ❌ Limited | ❌ No |
| **New Architecture** | ✅ TurboModules | ❌ No | ❌ No |
| **Expo Compatibility** | ✅ Yes | ❌ No | ❌ No |
| **Key Management** | ✅ Advanced | ✅ Basic | ❌ No |
| **Debug Tools** | ✅ Comprehensive | ❌ Limited | ❌ No |
| **Active Maintenance** | ✅ Yes | ❌ Outdated | ❌ Outdated |
| **Bundle Size** | 🟢 Small | 🟡 Medium | 🟢 Small |
| **Documentation** | ✅ Extensive | 🟡 Basic | 🟡 Basic |
| **Security Features** | ✅ Advanced | 🟡 Basic | 🟡 Basic |

## 🎯 Use Cases

### Mobile Banking & Finance
- Secure login for banking applications
- Transaction authentication
- Account access protection
- Compliance with financial security standards

### Healthcare Applications
- Patient data access control
- Medical record security
- HIPAA compliance support
- Secure prescription management

### Enterprise & Business
- Employee authentication
- Corporate app security
- Document access control
- Time tracking applications

### E-commerce & Retail
- Secure payment authentication
- Account protection
- Purchase confirmation
- Loyalty program access

### Social & Communication
- Private message protection
- Profile security
- Content access control
- Privacy-focused features

## 🔧 Troubleshooting

### Common Issues

#### iOS
- **"Biometry is not available"**: Ensure Face ID/Touch ID is set up in device settings
- **"Passcode not set"**: Device must have a passcode/password configured
- **Build errors**: Make sure iOS deployment target is 11.0 or higher

#### Android
- **"No biometric features available"**: Check if device has fingerprint sensor and it's enrolled
- **"BiometricPrompt not available"**: Ensure Android API level 24+ (the library's default `minSdkVersion`) and the androidx.biometric dependency
- **Permission denied**: Verify `USE_FINGERPRINT` and `USE_BIOMETRIC` permissions are added

#### Native crash on 32-bit Android (armeabi-v7a) release builds

If your app crashes on startup on 32-bit devices in release builds with a backtrace pointing at `JavaTurboModule::setEventEmitterCallback` / `NativeReactNativeBiometricsSpecJSI`, this is a React Native core bug ([facebook/react-native#51628](https://github.com/facebook/react-native/issues/51628)), not a bug in this library. RN used an unsafe variadic JNI call that misreads the stack on 32-bit ABIs; it is triggered by any TurboModule that declares an event emitter (this library's `onBiometricChange`). See [issue #89](https://github.com/sbaiahmed1/react-native-biometrics/issues/89) for the full analysis.

**Fix**: upgrade React Native to a version containing [the upstream fix](https://github.com/facebook/react-native/pull/51695):

| RN line | Affected | Fixed in |
|---|---|---|
| ≤ 0.78.x | all | never backported — upgrade to 0.79.6+ |
| 0.79.x | 0.79.0 – 0.79.5 | 0.79.6 |
| 0.80.x | 0.80.0 | 0.80.1 |
| 0.81.x and later | — | not affected |

### Debug Mode

Enable debug mode to get detailed logs:

```typescript
import ReactNativeBiometrics from '@sbaiahmed1/react-native-biometrics';

// Enable debug logging
await ReactNativeBiometrics.setDebugMode(true);

// Perform operations - check console for detailed logs
const result = await ReactNativeBiometrics.isSensorAvailable();

// Disable when done
await ReactNativeBiometrics.setDebugMode(false);
```

### Getting Help

1. Check the [troubleshooting section](#troubleshooting) above
2. Run diagnostic tests using `getDiagnosticInfo()` and `runBiometricTest()`
3. Enable debug mode for detailed logging
4. Search existing [GitHub issues](https://github.com/sbaiahmed1/react-native-biometrics/issues)
5. Create a new issue with:
   - Device information
   - OS version
   - Library version
   - Debug logs
   - Minimal reproduction code

## 🤝 Contributing

We welcome contributions! Here's how you can help:

### Development Setup

1. **Fork and clone the repository**
   ```bash
   git clone https://github.com/your-username/react-native-biometrics.git
   cd react-native-biometrics
   ```

2. **Install dependencies**
   ```bash
   npm install
   # or
   yarn install
   ```

### Guidelines

- 🐛 **Bug Reports**: Include device info, OS version, and reproduction steps
- ✨ **Feature Requests**: Describe the use case and expected behavior
- 🔧 **Pull Requests**:
  - Follow existing code style
  - Add tests for new features
  - Update documentation
  - Test on both iOS and Android

### Code Style

- Use TypeScript for type safety
- Follow existing naming conventions
- Add JSDoc comments for public APIs
- Ensure debug logging for new methods

## 🔒 Security

This library implements several security measures:

- **Hardware-backed keys**: Uses the device's secure hardware where the platform and key type support it (Android TEE/StrongBox for both key types, iOS Secure Enclave for EC keys; iOS RSA keys live in the regular Keychain)
- **Biometric validation**: Requires user authentication to use keys — biometric-only when device-credential fallback is disabled (`allowDeviceCredentials: false` / `disableDeviceFallback: true`)
- **Key isolation**: Keys are stored in the Android Keystore / iOS Keychain
- **No key export**: Private keys are non-exportable from the Keystore/Keychain on all paths; hardware residency depends on platform and key type
- **App-specific key aliases**: Each app uses unique key aliases to prevent cross-app key access

### Key Alias Security Enhancement

**Previous versions** used a hardcoded key alias (`"ReactNativeBiometricsKey"`) shared across all apps, which posed security risks:
- Multiple apps could potentially access each other's biometric keys
- Key collisions could occur between different applications

**Current version** implements secure, app-specific key aliases:
- **Default aliases** are automatically generated using bundle ID (iOS) or package name (Android)
- **Custom aliases** can be configured for different security contexts
- **Key isolation** ensures each app's biometric keys are properly separated

```javascript
// Without configuration, the default alias is auto-generated from the
// bundle ID (iOS) or package name (Android):
const alias = await getDefaultKeyAlias();
// e.g. "com.myapp.ReactNativeBiometrics"

// Configure an app-specific key alias — subsequent operations use it
await configureKeyAlias('com.myapp.biometric.main');
```

For detailed security information, see [KEY_ALIAS_SECURITY.md](./KEY_ALIAS_SECURITY.md).

## 📚 Documentation

- **[Cryptographic Keys Guide](./docs/CRYPTOGRAPHIC_KEYS.md)** - Comprehensive guide to key types, security considerations, and advanced usage patterns
- **[Logging Guide](./docs/LOGGING.md)** - Debugging and troubleshooting with centralized logging
- **[Key Alias Security](./KEY_ALIAS_SECURITY.md)** - Security considerations for key aliases

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

---

## 🚀 Roadmap

### ✅ Completed

- [x] **Code Quality Improvements**: Improved type safety, error handling, and code documentation
- [x] **Type Safety**: Fixed conditional casting warnings and type conversion issues
- [x] **Code Organization**: Added MARK comments and improved code structure
- [x] **Enhanced Testing**: Expand unit test coverage and add integration tests
- [x] **Centralized Logging**: Implemented comprehensive logging and error reporting system
- [x] **Advanced Security Features**: Enhanced security measures and validation
- [x] **Key Type Support**: Added support for EC256 and RSA2048 key types in createKeys function
- [x] **Biometrics Change Event Handling**: Implement event listeners for biometric changes (e.g., new enrollment, removal)
- [x] **StrongBox Support**: Automatic StrongBox hardware security on Android with TEE fallback
- [x] **AuthType Reporting**: `AuthType` enum and opt-in `authType` field in authentication and signing results
- [x] **Native SHA-256**: Exported `sha256()` function using platform-native cryptography
- [x] **Device Credential Keys**: `allowDeviceCredentials` parameter for `createKeys` to allow PIN/passcode-bound keys
- [x] **Duplicate Key Protection**: `failIfExists` parameter for `createKeys` to prevent accidental key overwrites
- [x] **Device Security Check**: `isDeviceSecure` field in `isSensorAvailable` result
- [x] **iOS Simulator Support**: Full biometric prompt support on iOS Simulator via LAContext workarounds
- [x] **Non-Biometric Signing**: Keystore/Keychain-backed, prompt-free RSA/EC signing (`createKeysWithOptions`, `keyExists`, `getPublicKey`, `sign`) with SHA-256/SHA-512, hardware-backed where supported — a modern `react-native-rsa-native` alternative (#90)

### 🔄 In Progress
- [ ] **Performance Optimization**: Optimize biometric operations and reduce latency

## 🙏 Acknowledgments

- Built with [create-react-native-library](https://github.com/callstack/react-native-builder-bob)
- Inspired by the React Native community's need for an up-to-date unified biometric authentication
- Inspired by existing libraries like <a href=https://github.com/SelfLender/react-native-biometrics>react-native-biometrics</a>

## 📊 Stats

<div align="center">
  <img src="https://img.shields.io/github/contributors/sbaiahmed1/react-native-biometrics?style=for-the-badge" alt="contributors" />
  <img src="https://img.shields.io/github/last-commit/sbaiahmed1/react-native-biometrics?style=for-the-badge" alt="last commit" />
  <img src="https://img.shields.io/github/issues/sbaiahmed1/react-native-biometrics?style=for-the-badge" alt="issues" />
  <img src="https://img.shields.io/github/issues-pr/sbaiahmed1/react-native-biometrics?style=for-the-badge" alt="pull requests" />
</div>

---

<div align="center">
  <p>Made with ❤️ by <a href="https://github.com/sbaiahmed1">@sbaiahmed1</a></p>
  <p>⭐ Star this repo if it helped you!</p>

  <p>
    <a href="https://github.com/sbaiahmed1/react-native-biometrics/issues">Report Bug</a> ·
    <a href="https://github.com/sbaiahmed1/react-native-biometrics/issues">Request Feature</a> ·
    <a href="https://github.com/sbaiahmed1/react-native-biometrics/discussions">Discussions</a>
  </p>
</div>
