---
title: API Reference
---

Complete reference for every function exported by `@sbaiahmed1/react-native-biometrics`, grouped by area.

## Configuration

| Function | Description |
|----------|-------------|
| [`configureKeyAlias()`](./configuration.md#configurekeyalias) | Configure a custom key alias for biometric key storage |
| [`getDefaultKeyAlias()`](./configuration.md#getdefaultkeyalias) | Get the current default key alias |
| [`configure()`](./configuration.md#configure) | Set the default key alias from a configuration object |

## Core Functions

| Function | Description |
|----------|-------------|
| [`isSensorAvailable()`](./core-functions.md#issensoravailable) | Check if biometric authentication is available |
| [`simplePrompt()`](./core-functions.md#simpleprompt) | Basic prompt with a custom message |
| [`authenticateWithOptions()`](./core-functions.md#authenticatewithoptions) | Enhanced authentication with customizable options |

## Key Management

| Function | Description |
|----------|-------------|
| [`getSupportedKeyTypes()`](./key-management.md#getsupportedkeytypes) | List the key types the device can create, and how each is protected |
| [`createKeys()`](./key-management.md#createkeys) | Generate cryptographic keys for biometric operations |
| [`createKeysWithOptions()`](./key-management.md#createkeyswithoptions) | Options-object variant, including prompt-free keys |
| [`keyExists()`](./key-management.md#keyexists) | Check whether a key exists without prompting |
| [`isKeyValid()`](./key-management.md#iskeyvalid) | Check whether a key can still sign, without prompting |
| [`getPublicKey()`](./key-management.md#getpublickey) | Retrieve the public key without prompting |
| [`sign()`](./key-management.md#sign) | Sign data without any authentication prompt |
| [`deleteKeys()`](./key-management.md#deletekeys) | Delete previously created keys |
| [`getAllKeys()`](./key-management.md#getallkeys) | Retrieve the key stored under one alias |

## Device Security

| Function | Description |
|----------|-------------|
| [`getDeviceIntegrityStatus()`](./device-security.md#getdeviceintegritystatus) | Detect rooted/jailbroken devices and runtime hooks |

## Debugging & Diagnostics

| Function | Description |
|----------|-------------|
| [`getDiagnosticInfo()`](./debugging.md#getdiagnosticinfo) | Diagnostic information about the device and its biometrics |
| [`runBiometricTest()`](./debugging.md#runbiometrictest) | Check whether biometric authentication can be used, without showing a prompt |
| [`setDebugMode()`](./debugging.md#setdebugmode) | Enable/disable debug logging |

## Logging & Monitoring

| Function | Description |
|----------|-------------|
| [`enableLogging()`](./logging.md#enablelogging) | Enable/disable the centralized logging system |
| [`setLogLevel()`](./logging.md#setloglevel) | Set the minimum log level |
| [`configureLogger()`](./logging.md#configurelogger) | Configure the logger with advanced options |
| [`getLogs()`](./logging.md#getlogs) | Retrieve stored log entries |
| [`clearLogs()`](./logging.md#clearlogs) | Clear stored log entries |

## Key Integrity Validation

| Function | Description |
|----------|-------------|
| [`validateKeyIntegrity()`](./key-integrity.md#validatekeyintegrity) | Test a key by making and verifying a signature with it |
| [`verifyKeySignature()`](./key-integrity.md#verifykeysignature) | Generate a signature with the specified key |
| [`signWithOptions()`](./key-integrity.md#signwithoptions) | Sign data, with options for the prompt and the input encoding |
| [`validateSignature()`](./key-integrity.md#validatesignature) | Check a signature against the original data, with the public key stored on the device |
| [`sha256()`](./key-integrity.md#sha256) | Native SHA-256 hashing |
| [`getKeyAttributes()`](./key-integrity.md#getkeyattributes) | Attributes of a key |

## Biometric Change Detection

| Function | Description |
|----------|-------------|
| [`subscribeToBiometricChanges()`](./biometric-change-detection.md#subscribetobiometricchanges) | Subscribe to biometric change events. Call `startBiometricChangeDetection()` too to receive them |
| [`unsubscribeFromBiometricChanges()`](./biometric-change-detection.md#unsubscribefrombiometricchanges) | Unsubscribe from change events |
| [`startBiometricChangeDetection()`](./biometric-change-detection.md#startbiometricchangedetection) | Start checking for biometric changes each time the app returns to the foreground |
| [`stopBiometricChangeDetection()`](./biometric-change-detection.md#stopbiometricchangedetection) | Stop checking for biometric changes |
| [`BiometricChangeEvent`](./biometric-change-detection.md#biometricchangeevent) | The change event type |

## Error Codes

See [Error Codes](./error-codes.md) for the error codes each method returns on iOS and Android.
