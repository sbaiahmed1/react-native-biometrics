# Nitro Biometrics

Face ID, Touch ID, fingerprint and hardware-backed signing keys for [NitroUI](https://nitro-ui.com).

It has the same functions and types as [`@sbaiahmed1/react-native-biometrics`](https://github.com/sbaiahmed1/react-native-biometrics) and runs the same native code. For a React Native app, use that package.

NitroUI and Nitro 1.0 are pre-releases, so this package is too.

## Install

```sh
bun add nitro-biometrics
```

Then rebuild the app with `bun run ios` or `bun run android`. It needs iOS 16 or Android 8 (API 26), like NitroUI.

On iOS, add the reason for using Face ID to `ios/NitroUI/Info.plist`. iOS ends an app that asks for Face ID without it.

```xml
<key>NSFaceIDUsageDescription</key>
<string>Sign in with Face ID</string>
```

Android needs no setup.

## Use

```ts
import {
  createKeysWithOptions,
  isSensorAvailable,
  signWithOptions,
} from 'nitro-biometrics';

const { available } = await isSensorAvailable();

if (available) {
  // Send the public key to your server once.
  const { publicKey } = await createKeysWithOptions({
    keyAlias: 'sign-in',
    keyType: 'ec256',
  });

  // Then sign a challenge from the server. This shows the prompt.
  const { success, signature, errorCode } = await signWithOptions({
    keyAlias: 'sign-in',
    data: challenge,
    promptTitle: 'Sign in',
  });
}
```

The [API reference](https://sbaiahmed1.github.io/react-native-biometrics/docs/api) covers every function. Skip its Expo and React Native setup.

## License

MIT
