---
title: Example App
---

The repository includes an example app that calls the main functions of the library on a real device and shows what each call returns.

## Sections

The app has four sections. Swipe sideways, or tap a title, to move between them. The bar at the bottom of the screen shows the latest result: press it to read the fields that came back. It shows the result of every action you run in a section, the first read of the sensor when the app opens, and each biometric change while change detection is on. What the Keys and Debug sections read by themselves shows in the section, and the showreel shows its results on its own screen.

### Authenticate

Source: `example/src/screens/AuthScreen.tsx`

- Checks the sensor with `isSensorAvailable()`. On Android it can also check for weak biometrics.
- Shows the simple prompt with `simplePrompt()`.
- Shows the prompt of `authenticateWithOptions()` in three forms: a fallback to the passcode or the screen lock, strong biometrics, weak biometrics.

### Keys

Source: `example/src/screens/KeysScreen.tsx`

- Creates, replaces and deletes EC256 and RSA2048 key pairs under an alias, and lists the keys under it.
- Signs a payload after a biometric check and validates the signature.
- Checks key integrity, reads key attributes, and checks whether a key is still usable with `isKeyValid()`.
- Creates a key with `requireAuthentication: false` and signs with `sign()` without a prompt.

### Changes

Source: `example/src/screens/ChangesScreen.tsx`

- Starts and stops biometric change detection.
- Lists the events that arrive. See [Biometric Change Detection](./guides/biometric-change-detection.md).

### Debug

Source: `example/src/screens/DebugScreen.tsx`

- Runs the self-test with `runBiometricTest()`.
- Reads diagnostics and the device integrity status.
- Turns debug mode on and off, and writes one log line for each level.

## Running the Example App

The example is an Expo app using [Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/) — the native projects are generated on first run, and Expo runs `pod install` for you on iOS. You still need [CocoaPods](https://cocoapods.org) installed (`pod` on your PATH) for the iOS build.

```bash
# from the repository root
yarn

# iOS
yarn example ios

# Android
yarn example android
```

The example app provides hands-on experience with the main library features and serves as a reference implementation for integration patterns.
