<h1 align="center">React Native biometrics</h1>

<p align="center">
  Biometric authentication for React Native, with one API for Face ID, Touch ID, Optic ID and Android biometrics.<br />
  It also creates key pairs on the device and signs with them, after a prompt or without one.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@sbaiahmed1/react-native-biometrics"><img alt="npm version" src="https://img.shields.io/npm/v/@sbaiahmed1/react-native-biometrics?color=%233578e5" /></a>
  <a href="https://www.npmjs.com/package/@sbaiahmed1/react-native-biometrics"><img alt="npm downloads" src="https://img.shields.io/npm/d18m/@sbaiahmed1/react-native-biometrics?color=%233578e5" /></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-3578e5" /></a>
  <img alt="Platforms: iOS and Android" src="https://img.shields.io/badge/platforms-iOS%20%7C%20Android-3578e5" />
  <img alt="A TurboModule for the New Architecture" src="https://img.shields.io/badge/New%20Architecture-TurboModule-3578e5" />
  <img alt="Written in TypeScript" src="https://img.shields.io/badge/types-TypeScript-3578e5" />
</p>

<p align="center">
  <a href="docs/assets/demo-x.mp4">
    <img src="docs/assets/demo.gif" alt="A short film of the example app on iOS: a Face ID prompt, a key pair that signs a payload, biometric change detection and the self-test" width="100%" />
  </a>
</p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#sign-with-a-key">Sign with a key</a> ·
  <a href="https://sbaiahmed1.github.io/react-native-biometrics/">Documentation</a> ·
  <a href="https://sbaiahmed1.github.io/react-native-biometrics/docs/api">API reference</a> ·
  <a href="docs/assets/demo-x.mp4">Film with sound</a>
</p>

## Features

| Feature                | Description                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| **One API**            | Asks for Face ID, Touch ID or Optic ID on iOS, and for a fingerprint, a face or an iris on Android.     |
| **Device credentials** | Lets the user enter the passcode on iOS, or the PIN, pattern or password on Android, when you allow it. |
| **Key pairs**          | Creates an EC256 or RSA2048 key pair and returns the public key. No function returns the private key.   |
| **Signing**            | Signs a payload after a prompt, or without a prompt with a key created for that.                        |
| **Change detection**   | Sends an event when the biometrics of the device change. Android doesn't report a second fingerprint.   |
| **Device integrity**   | Reports the signs of a rooted or jailbroken device, and of a hooking tool such as Frida.                |
| **Diagnostics**        | Runs a self-test without a prompt, and keeps logs that you can read from JavaScript.                    |
| **Expo**               | Ships a config plugin that sets the text iOS shows when it asks for Face ID.                            |
| **TypeScript**         | Ships its own types for every option and every result.                                                  |

## Installation

```sh
npm install @sbaiahmed1/react-native-biometrics
```

Requirements:

- React Native 0.81 or later, with the New Architecture. An app on the old
  architecture can stay on version 0.17.x.
- iOS 15.1 or later.
- Android 7.0 (API level 24) or later.

### Expo

Add the config plugin to your app config. It sets the text that iOS shows the
first time your app asks for Face ID:

```json
{
  "expo": {
    "plugins": [
      [
        "@sbaiahmed1/react-native-biometrics",
        {
          "faceIDPermission": "Allow $(PRODUCT_NAME) to use Face ID"
        }
      ]
    ]
  }
}
```

Then run `npx expo prebuild` to apply it to the native projects. The library
has native code, so it needs a
[development build](https://docs.expo.dev/develop/development-builds/introduction/)
and doesn't run in Expo Go.

### React Native without Expo

1. Add the Face ID text to the `Info.plist` of your iOS app:

   ```xml
   <key>NSFaceIDUsageDescription</key>
   <string>Allow this app to use Face ID</string>
   ```

2. Install the iOS dependencies:

   ```sh
   cd ios && pod install
   ```

An app that keeps the default SDK versions of React Native doesn't need a
change on Android. The
[installation guide](https://sbaiahmed1.github.io/react-native-biometrics/docs/getting-started/installation)
covers Swift Package Manager, Android Gradle Plugin 9 and ProGuard.

## Quick start

Check that biometrics can be used, then show the prompt:

```tsx
import {
  isSensorAvailable,
  simplePrompt,
} from '@sbaiahmed1/react-native-biometrics';

export async function authenticate(): Promise<boolean> {
  const sensor = await isSensorAvailable();
  if (!sensor.available) {
    console.log('Biometrics are not available:', sensor.errorCode);
    return false;
  }

  try {
    await simplePrompt('Confirm it is you');
    return true;
  } catch (error) {
    // The promise rejects when authentication fails or the user cancels.
    console.log('Not authenticated:', (error as { code?: string }).code);
    return false;
  }
}
```

On iOS, `simplePrompt()` accepts only a biometric. On Android, it asks for the
PIN, pattern or password when no biometric of the requested strength can be
used. To decide this yourself on both platforms, call
`authenticateWithOptions()`:

```tsx
import { authenticateWithOptions } from '@sbaiahmed1/react-native-biometrics';

export async function authenticateWithPasscode(): Promise<void> {
  await authenticateWithOptions({
    title: 'Confirm it is you',
    // With true, the user can enter the passcode, PIN, pattern or password.
    // With false, only a biometric passes.
    allowDeviceCredentials: true,
  });
}
```

## Sign with a key

Create a key pair once, and send the public key to your server. Later, sign
what the server sends, and let the server check the signature:

```tsx
import {
  createKeys,
  signWithOptions,
} from '@sbaiahmed1/react-native-biometrics';

// Once, for example when the user turns on biometric sign-in.
export async function createSigningKey(): Promise<string> {
  const { publicKey } = await createKeys(undefined, 'ec256');
  return publicKey;
}

// Later. The prompt appears, then the challenge is signed.
export async function signChallenge(
  challenge: string
): Promise<string | undefined> {
  const result = await signWithOptions({
    data: challenge,
    promptTitle: 'Sign in',
  });
  // A canceled prompt resolves with success: false and an errorCode.
  return result.success ? result.signature : undefined;
}
```

Without a key type, `createKeys()` makes an EC256 key on iOS and an RSA2048
key on Android, so name the type when your server expects one of them.

To sign without a prompt, create the key with
`createKeysWithOptions({ requireAuthentication: false })` and call `sign()`.
[Non-biometric signing](https://sbaiahmed1.github.io/react-native-biometrics/docs/usage/non-biometric-signing)
has the details.

## Agent skill

The package includes an [agent skill](https://agentskills.io): instructions that a coding agent, such as Claude Code, Cursor or Codex, loads when it works with this library. The skill covers which calls reject and which resolve, where iOS and Android behave differently, and how a server verifies a signature.

### Install the skill

Run one of these commands in your app's folder. The first installs the skill from this repository:

```bash
npx skills add sbaiahmed1/react-native-biometrics
```

The second links the copy inside the installed package, so the skill updates when you upgrade the package:

```bash
npx skills sync
```

Each command finds the coding agents you use, or asks which ones to install for. To name one, add `-a`, for example `-a claude-code`. After `skills add`, run `npx skills update` to get a newer version of the skill. With `--copy`, `skills sync` copies the skill and does not link it, so run it again after each upgrade of the package.

### Use the skill

There is no further step. The agent reads the description of every installed skill, and loads this one when a task involves `@sbaiahmed1/react-native-biometrics`. To make sure that it is used, name it in your request:

```text
Use the react-native-biometrics skill to add a biometric unlock to the settings screen.
```

In Claude Code, `/react-native-biometrics` loads the skill directly.

## Documentation

The [documentation site](https://sbaiahmed1.github.io/react-native-biometrics/)
has the guides and the reference. These pages are the ones to start with:

| Page                                                                                                                              | What it covers                                                            |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [Installation](https://sbaiahmed1.github.io/react-native-biometrics/docs/getting-started/installation)                            | Lists the setup for Expo, iOS and Android, and what changes with 1.0.     |
| [Authentication](https://sbaiahmed1.github.io/react-native-biometrics/docs/usage/authentication)                                  | Shows how to check the sensor and how to use both prompts.                |
| [Key management](https://sbaiahmed1.github.io/react-native-biometrics/docs/usage/key-management)                                  | Shows how to create, list and delete keys.                                |
| [Non-biometric signing](https://sbaiahmed1.github.io/react-native-biometrics/docs/usage/non-biometric-signing)                    | Shows how to sign without a prompt.                                       |
| [Biometric change detection](https://sbaiahmed1.github.io/react-native-biometrics/docs/guides/biometric-change-detection)         | Explains what each platform reports as a change, and when.                |
| [Security](https://sbaiahmed1.github.io/react-native-biometrics/docs/guides/security)                                             | Lists the protections that the library applies to keys.                   |
| [API reference](https://sbaiahmed1.github.io/react-native-biometrics/docs/api)                                                    | Lists every function with its types.                                      |
| [Error codes](https://sbaiahmed1.github.io/react-native-biometrics/docs/api/error-codes)                                          | Lists the codes each function returns on iOS and on Android.              |
| [Migrating from react-native-biometrics](https://sbaiahmed1.github.io/react-native-biometrics/docs/getting-started/migration)     | Shows what to change when you come from that library.                     |
| [Troubleshooting](https://sbaiahmed1.github.io/react-native-biometrics/docs/troubleshooting)                                      | Lists common problems, and how to turn on debug mode.                     |

## Example app

The [example app](example) calls the library on a device and shows what each
call returns. Its four sections are named Authenticate, Keys, Changes and
Debug. Run it from the root of the repository:

```sh
yarn
yarn example ios
yarn example android
```

## Contributing

- [Development workflow](CONTRIBUTING.md#development-workflow)
- [Sending a pull request](CONTRIBUTING.md#sending-a-pull-request)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [Report a bug or request a feature](https://github.com/sbaiahmed1/react-native-biometrics/issues)

## Credits

- The library is built with
  [`create-react-native-library`](https://github.com/callstack/react-native-builder-bob).
- The idea comes from
  [`react-native-biometrics`](https://github.com/SelfLender/react-native-biometrics)
  by SelfLender. This is an independent package, and it isn't affiliated with
  that project.

## License

MIT
