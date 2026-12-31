---
title: Key Integrity Validation
sidebar_label: Key Integrity
---

## `validateKeyIntegrity()`

```typescript
const validateKeyIntegrity = (keyAlias?: string): Promise<KeyIntegrityResult> => {
};
```

Looks up the key, reports in `integrityChecks.hardwareBacked` whether it is hardware-backed, makes a test signature with it and verifies that signature with the public key. `signatureTestPassed` and `valid` are `true` only when the test signature verifies, so treat the key as valid only when `valid` is `true`. On Android, the result also reports `strongBoxBacked` in `integrityChecks` when the backing type can be distinguished, which is always the case on API 31 and later. iOS does not return `strongBoxBacked`.

If the key requires authentication, the signature test shows a prompt first. On Android, it can show a second prompt when Keystore discards the signing operation, as described under `signWithOptions()` below. If that attempt fails too, `signatureTestPassed` is `false`.

## `verifyKeySignature()`

```typescript
const verifyKeySignature = (
  keyAlias: string = '',   // pass '' to use the default (configured) alias
  data: string,
  promptTitle?: string,
  promptSubtitle?: string,
  cancelButtonText?: string,
  returnAuthType?: boolean
): Promise<SignatureResult> => {
};
```

Generates a cryptographic signature for the provided data using the specified key.

- `keyAlias`: The alias of the key to use for signing. It is the first argument. Pass `''` to use the default alias.
- `data`: The data to be signed. It is the second argument.
- `promptTitle` (optional): Title text displayed in the signature prompt dialog.
- `promptSubtitle` (optional): Subtitle text providing additional context in the prompt dialog (Android only).
- `cancelButtonText` (optional): Text for the cancel button in the prompt dialog. On iOS, it is applied only when `promptTitle` is also passed. On Android, it is ignored when the prompt offers the device credential.
- `returnAuthType` (optional): When `true`, includes `authType` in the result. On Android, `authType` reports the method the user used. On iOS, it reports the biometric type of the device, not the method used.
- Returns a `SignatureResult` with `success`, `signature`, `error`, `errorCode`, and optionally `authType` (when `returnAuthType` is `true`).

## `signWithOptions()`

Signs data with advanced security controls, including the ability to disable device credential fallback on Android.

```typescript
import { InputEncoding, BiometricStrength } from '@sbaiahmed1/react-native-biometrics';

type SignatureOptions = {
  keyAlias?: string;                      // Key alias to use for signing
  data: string;                           // Data to sign
  inputEncoding?: InputEncoding;          // Input encoding: InputEncoding.UTF8 (default) or InputEncoding.Base64
  promptTitle?: string;                   // Prompt title
  promptSubtitle?: string;                // Prompt subtitle (Android only)
  cancelButtonText?: string;              // Cancel button text (iOS: only with promptTitle)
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

**Example - Requiring biometrics only on Android (no PIN fallback):**

```javascript
import { signWithOptions } from '@sbaiahmed1/react-native-biometrics';

// On Android, this signature accepts biometrics only, with no PIN fallback.
// iOS ignores disableDeviceFallback. There, the key decides (see below).
const result = await signWithOptions({
  keyAlias: 'transaction_key',
  data: JSON.stringify({ amount: 1000, recipient: 'user123' }),
  promptTitle: 'Authorize Transaction',
  promptSubtitle: 'Use biometrics to sign this transaction',
  disableDeviceFallback: true,  // Fail if biometrics unavailable
});

if (result.success) {
  console.log('Signature:', result.signature);
} else if (result.errorCode === 'BIOMETRIC_NOT_AVAILABLE') {
  // Only Android returns this code.
  console.log('Biometrics required but not available');
}
```

**When to use `disableDeviceFallback: true`:**

- High-value financial transactions
- Multi-factor authentication where biometric is the second factor
- Operations requiring proof of physical presence
- Security-critical actions that must not fall back to knowledge-based authentication

`disableDeviceFallback` has an effect on Android only. On iOS, whether the passcode can unlock a key is fixed when the key is created, by `allowDeviceCredentials`. To require biometrics on both platforms, create the key without `allowDeviceCredentials`.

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

This avoids double-encoding issues when working with binary data that's already base64-encoded. `data` must be standard base64 with padding. A WebAuthn challenge usually arrives as base64url, so convert it to standard base64 first.

## `validateSignature()`

```typescript
const validateSignature = (
  keyAlias: string,        // pass the alias the key was created with
  data: string,
  signature: string
): Promise<SignatureValidationResult> => {
};
```

Checks a signature on the device with the public key stored under the alias. For an RSA or EC key, it hashes the UTF-8 bytes of `data` with SHA-256, so it reports `valid: false` for a signature made with a SHA-512 algorithm. For an `mldsa65` key, it checks the UTF-8 bytes directly, without a separate hash. For a signature made with `inputEncoding: InputEncoding.Base64`, pass the text whose UTF-8 bytes were signed, not the base64 string. Bytes that are not UTF-8 text cannot be checked. A failure resolves with `valid: false`. An `error` message comes with it when the key is not found or the check cannot run. On Android, a signature that does not match has no `error`.

Pass the alias explicitly. To check a key under the default alias, pass the value that `getDefaultKeyAlias()` returns.

## `sha256()`

Computes a SHA-256 hash of the provided data using native platform cryptography.

```typescript
const sha256 = (
  data: string,
  inputEncoding?: 'utf8' | 'base64'
): Promise<Sha256Result> => {
};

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

## `getKeyAttributes()`

```typescript
const getKeyAttributes = (keyAlias?: string): Promise<KeyAttributesResult> => {
};
```

Reads the attributes of the key under the alias, such as its algorithm and whether it requires user authentication. It never shows a prompt. For an `mldsa65` key, `keySize` is `0` and `digests` and `padding` are empty. To learn whether a key is hardware-backed, read `integrityChecks.hardwareBacked` from `validateKeyIntegrity()`.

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
console.log('Key valid:', integrityResult.valid === true);
console.log('Hardware backed:', integrityResult.integrityChecks.hardwareBacked);
console.log('StrongBox backed:', integrityResult.integrityChecks.strongBoxBacked); // Android only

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
  console.log('Algorithm:', attributes.attributes?.algorithm ?? 'unknown');
  console.log('Requires authentication:', attributes.attributes?.userAuthenticationRequired ?? 'unknown');
}
```
