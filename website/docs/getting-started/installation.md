---
title: Installation
---

## Requirements

| Platform     | Minimum Version |
|--------------|-----------------|
| React Native | 0.81+           |

The library is a TurboModule and requires React Native's [new architecture](https://reactnative.dev/architecture/landing-page). Since version 1.0 the old architecture is not supported; apps still on it can stay on version 0.17.x.

### Supported Biometric Types

- **iOS**: Face ID, Touch ID, Optic ID
- **Android**: Fingerprint, Face Recognition, Iris Scanner
- **Fallback**: Device PIN, Password, Pattern

## Install the package

```bash
npm install @sbaiahmed1/react-native-biometrics
# or
yarn add @sbaiahmed1/react-native-biometrics
```

## Expo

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
| `faceIDPermission` | `string \| false` | The value already in `Info.plist`, or a generic Face ID message when there is none | The iOS `NSFaceIDUsageDescription` text. A non-empty string replaces a value that is already there (for example, from `ios.infoPlist`). Pass `false` to leave `Info.plist` untouched. |

:::tip
With the plugin in place, the manual **iOS Setup** permission step below is handled for you (Expo projects only). With `faceIDPermission: false`, the plugin doesn't add a Face ID text, so set it yourself in `ios.infoPlist`. The Android permissions don't need a manual step in any project.
:::

## iOS Setup

1. **Add permissions to `Info.plist`:**

```xml
<key>NSFaceIDUsageDescription</key>
<string>This app uses Face ID for secure authentication</string>
```

2. **Install iOS dependencies:**

```bash
cd ios && pod install
```

### Swift Package Manager

React Native 0.88 and newer can build iOS dependencies with Swift Package Manager instead of CocoaPods. The library ships a `Package.swift`, so React Native's SwiftPM autolinking picks it up without extra configuration.

If the app already builds with SwiftPM, sync the new dependency in place of step 2:

```bash
npx react-native spm
```

Moving an app from CocoaPods to SwiftPM is an app-wide migration that this library does not change. Follow the [React Native SwiftPM guide](https://github.com/facebook/react-native/blob/v0.88.1/packages/react-native/scripts/spm/__docs__/spm-scripts.md), which also covers apps that keep other CocoaPods dependencies and apps that use Expo's autolinking.

The `NSFaceIDUsageDescription` key from step 1 is still required. Projects that stay on CocoaPods need no change.

## Android Setup

1. **Permissions need no change.** The `androidx.biometric` dependency adds `USE_BIOMETRIC` and `USE_FINGERPRINT` to the app's merged manifest. Declaring them in `android/app/src/main/AndroidManifest.xml` as well is harmless:

```xml
<uses-permission android:name="android.permission.USE_FINGERPRINT" />
<uses-permission android:name="android.permission.USE_BIOMETRIC" />
```

2. **Check the SDK versions in the root `android/build.gradle`:**

| Setting | Minimum |
|---|---|
| `minSdkVersion` | 24 |
| `compileSdkVersion` | 36 with Android Gradle Plugin 8, 36.1 with Android Gradle Plugin 9 |
| Android Gradle Plugin | 8.9.1 |

React Native 0.81 to 0.86 set `compileSdkVersion` 36 and use Android Gradle Plugin 8. React Native 0.87 and later set 37. An app that keeps these defaults needs no change.

The compile SDK minimum comes from `androidx.biometric` 1.4.0, which declares 36.1. Android Gradle Plugin 8 compares only the major number, so 36 builds. Android Gradle Plugin 9 (tested with 9.2.1) also compares the minor number. With `compileSdkVersion` 36 it stops the build with this message:

```text
Dependency 'androidx.biometric:biometric:1.4.0' requires libraries and applications that
depend on it to compile against version 36.1 or later of the Android APIs.
```

To fix it, set `compileSdkVersion` to 37 in the `ext` block of the root `android/build.gradle`. The library module reads the root value, so a `compileSdk` change in `android/app/build.gradle` alone leaves the library at 36, and `./gradlew assembleDebug` still fails. In an Expo project, set `android.compileSdkVersion` with the [`expo-build-properties`](https://docs.expo.dev/versions/latest/sdk/build-properties/) plugin.

3. **Add ProGuard rules (if using ProGuard) in `android/app/proguard-rules.pro`:**

```text
-keep class androidx.biometric.** { *; }
-keep class com.sbaiahmed1.reactnativebiometrics.** { *; }
```

## Importing Types on Non-Native Platforms

The `AuthType` and `BiometricStrength` enums can be safely imported from `@sbaiahmed1/react-native-biometrics/types` on non-mobile platforms (e.g. web), as this entry point does not load native modules.

```typescript
import { AuthType, BiometricStrength } from '@sbaiahmed1/react-native-biometrics/types';
```

## Upgrading to 1.0

Version 1.0 removes support for the old architecture. When upgrading from 0.17 or earlier:

- **React Native 0.81 or newer** (Expo SDK 54 or newer) with the new architecture enabled is required. In Expo, remove any `"newArchEnabled": false` from your app config.
- **Rebuild the native app** after upgrading (`pod install` on iOS, or `npx expo prebuild --clean`).
- **Biometric change detection no longer starts on its own on iOS.** Subscribing with `subscribeToBiometricChanges()` used to start detection on iOS. Call `startBiometricChangeDetection()` after subscribing, as Android already required.
