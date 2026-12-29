---
title: Security
---

This library implements several security measures:

- **Hardware-backed keys**: Uses the device's secure hardware where the device and key type support it. On Android, the library tries StrongBox first for both key types when the device has it. When that fails, or with `useStrongBox: false`, the key is kept where the device's Keystore puts it. On an iOS device, EC keys go into the Secure Enclave, and RSA keys live in the regular Keychain. `validateKeyIntegrity()` reports in `integrityChecks.hardwareBacked` whether a key is hardware-backed
- **Biometric validation**: By default, using a key requires biometric authentication. A key created with `allowDeviceCredentials: true` also accepts the device credential. A key created with `requireAuthentication: false` signs without authentication. When signing, `disableDeviceFallback: true` removes the device credential from the prompt on Android only. On iOS, whether the passcode can unlock a key is fixed when the key is created, by `allowDeviceCredentials`
- **Key isolation**: Keys are stored in the Android Keystore / iOS Keychain
- **No key export**: The library has no function that returns a private key. Android Keystore keys and iOS Secure Enclave keys cannot be exported from the hardware
- **Key aliases**: Each key has a name, its alias, inside the app's own Keystore or Keychain storage. The operating system keeps the keys of different apps apart, with or without a custom alias

## Key aliases

An alias is the name under which the library stores a key. Use different aliases to keep several keys in one app.

- **Default alias**: Key functions that are called without an alias use it, except `validateSignature()`, which needs the alias. On iOS it is `<bundle id>.ReactNativeBiometricsKey`. On Android, version 1.0.0 uses the fixed name `biometric_key`
- **Custom aliases** can be configured for different security contexts

```javascript
// Read the alias that key functions use when the caller passes none.
// The default differs between the platforms, so do not hardcode it.
const alias = await getDefaultKeyAlias();

// Configure an app-specific key alias — subsequent operations use it
await configureKeyAlias('com.myapp.biometric.main');
```

For detailed security information, see the [Key Alias Security Guide](./key-alias-security.md).
