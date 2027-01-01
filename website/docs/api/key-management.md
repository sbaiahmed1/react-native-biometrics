---
title: Key Management
---

**Important note:** On iOS, RSA keys are stored in the regular Keychain, not in the Secure Enclave, so use an EC256 key for a hardware-backed key on iOS. On Android, every key type is stored in the Android Keystore, and the key type does not decide whether a key is hardware-backed. To check a key, read `integrityChecks.hardwareBacked` from [`validateKeyIntegrity()`](./key-integrity.md#validatekeyintegrity).

## `getSupportedKeyTypes()`

Lists the key types that `createKeys()` can create on the device, and how each key would be protected. It never shows a prompt.

Available in releases after 1.0.1.

```typescript
const getSupportedKeyTypes = (): Promise<SupportedKeyType[]> => {
};

type KeyType = 'ec256' | 'rsa2048' | 'mldsa65';

type SupportedKeyType = {
  keyType: KeyType;
  securityLevel: 'SecureEnclave' | 'StrongBox' | 'TEE' | 'Hardware' | 'Software';
  hardwareBacked: boolean;   // false only for 'Software'
};
```

| `securityLevel` | Meaning |
|-----------------|---------|
| `SecureEnclave` | iOS keeps the key in the Secure Enclave. |
| `StrongBox` | Android keeps the key in a separate security chip. |
| `TEE` | Android keeps the key in the secure area of the main processor. |
| `Hardware` | Android 11 or earlier keeps the key in secure hardware, but doesn't say which kind. |
| `Software` | The key has no hardware protection. RSA keys on iOS and every key on the iOS Simulator are in this group. |

The list doesn't depend on enrollment, so call [`isSensorAvailable()`](./core-functions.md#issensoravailable) to check that the user can authenticate.

On Android phones without StrongBox, the first call creates a temporary key of each type to read its level, then deletes it. That makes the first call slower than the next ones.

`mldsa65` is in the list only when the device can create that key. StrongBox doesn't support it, so its level on Android is `TEE` or `Software`. If the check fails for a temporary reason, `mldsa65` is missing from that answer, and the next call checks again.

On Android, the level is the one a key gets with the default `useStrongBox: true`. If StrongBox can't create a key, the library creates it outside StrongBox, so a key listed as `StrongBox` can end up in the `TEE`. To check a key that exists, read `integrityChecks.hardwareBacked` and `integrityChecks.strongBoxBacked` from [`validateKeyIntegrity()`](./key-integrity.md#validatekeyintegrity). That call shows a prompt when the key requires authentication.

**Example:**

```javascript
import {
  createKeysWithOptions,
  getSupportedKeyTypes,
} from '@sbaiahmed1/react-native-biometrics';

async function createHardwareKey() {
  const types = await getSupportedKeyTypes();
  const ec = types.find((type) => type.keyType === 'ec256');

  if (!ec?.hardwareBacked) {
    throw new Error('This device has no secure hardware for the key');
  }
  return createKeysWithOptions({ keyType: 'ec256' });
}
```

## `createKeys()`

Generates cryptographic keys for secure biometric operations. Optionally accepts a custom key alias, key type, and additional options.

```typescript
const createKeys = (
  keyAlias?: string,
  keyType?: 'ec256' | 'rsa2048' | 'mldsa65',
  biometricStrength?: BiometricStrength,
  allowDeviceCredentials?: boolean,
  failIfExists?: boolean
): Promise<KeyCreationResult> => {
};

type KeyCreationResult = {
  publicKey: string;         // Base64 X.509 SPKI DER
}
```

**Parameters:**

- `keyAlias` (optional): Custom key identifier. If not provided, uses the configured default alias.
- `keyType` (optional): Type of cryptographic key to generate. Defaults to `'ec256'` on iOS and `'rsa2048'` on Android. `'mldsa65'` is available in releases after 1.0.1 and only on some devices. Elsewhere the call rejects with `KEY_TYPE_NOT_SUPPORTED` and the existing key under the alias is kept. See [ML-DSA-65](../guides/cryptographic-keys.md#ml-dsa-65).
- `biometricStrength` (optional): Uses `BiometricStrength.Strong` or `BiometricStrength.Weak`. On iOS, `Strong` binds new keys to `.biometryCurrentSet`; `Weak`/unset uses `.biometryAny` for backward compatibility. On Android, the value has no effect on the key.
- `allowDeviceCredentials` (optional, default `false`): When `true`, the key can be unlocked by biometrics OR device credentials (PIN/passcode). On iOS this uses `.userPresence` to allow passcode fallback; on Android this requires API 30+.
- `failIfExists` (optional, default `false`): When `true`, rejects with `KEY_ALREADY_EXISTS` if a key with the alias already exists instead of overwriting it.

**iOS migration guidance**

- Existing keys keep the access-control policy they were created with; this setting only affects newly created keys.
- If you switch iOS key creation to `BiometricStrength.Strong`, recreate keys (`deleteKeys` + `createKeys`) to migrate.
- Keys created with `.biometryCurrentSet` are invalidated when biometric enrollment changes.

> 📖 **For detailed key type information, security considerations, and advanced usage patterns, see the [Cryptographic Keys Guide](../guides/cryptographic-keys.md)**

**Platform Behavior Notes:**

| Behavior | iOS | Android |
|----------|-----|---------|
| **Biometric prompt during `createKeys()`** | Silent - no prompt shown | Silent - no prompt shown |
| **Key storage** | EC256 uses the Secure Enclave on a device. RSA uses the regular Keychain | Android Keystore. The library tries StrongBox first when the device has it. A key outside StrongBox is kept where the device's Keystore puts it |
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
// Each call replaces the key already stored under the same alias, so use one alias per key.
const rsaKeys = await createKeys('com.myapp.rsa', 'rsa2048');
const ecKeys = await createKeys('com.myapp.ec', 'ec256');
```

## `createKeysWithOptions()`

Options-object variant of `createKeys` with two additional options. `requireAuthentication: false` creates a Keystore/Keychain-backed key that can sign **without any biometric prompt** (see [`sign()`](#sign)). `useStrongBox: false` keeps an Android key out of StrongBox.

```typescript
const createKeysWithOptions = (options?: {
  keyAlias?: string;
  keyType?: 'ec256' | 'rsa2048' | 'mldsa65';
  requireAuthentication?: boolean;   // default true (same behavior as createKeys)
  biometricStrength?: BiometricStrength;   // ignored when requireAuthentication is false
  allowDeviceCredentials?: boolean;        // ignored when requireAuthentication is false
  failIfExists?: boolean;
  useStrongBox?: boolean;                  // Android only, default true
}): Promise<KeyCreationResult> => {
};
```

With `requireAuthentication: false`:

- The key is stored in the Android Keystore / iOS Keychain, and using it never requires user authentication. The library has no function that returns a private key. Android Keystore keys and iOS Secure Enclave keys cannot be exported from the hardware. Hardware residency depends on platform and key type — on Android the library tries StrongBox first when the device has it, and a key outside StrongBox is kept where the device's Keystore puts it, iOS EC keys use the Secure Enclave on device, while iOS RSA keys live in the regular Keychain without hardware protection.
- No biometric enrollment or passcode is required at creation time on either platform (iOS uses `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`, so the key is only usable while the device is unlocked).

**Example:**

```javascript
const result = await createKeysWithOptions({
  keyAlias: 'server-auth-key',
  keyType: 'rsa2048',
  requireAuthentication: false,
});
```

**Opting out of StrongBox (Android):** by default, keys go into StrongBox when the device has one. If StrongBox generation fails, the library creates the key again without StrongBox. On some devices StrongBox rejects valid auth tokens, so `signWithOptions()` and `verifyKeySignature()` fail with `KEY_USER_NOT_AUTHENTICATED` right after a successful prompt ([#112](https://github.com/sbaiahmed1/react-native-biometrics/issues/112)). Pass `useStrongBox: false` to create the key outside StrongBox. That key is kept where the device's Keystore puts it, usually the TEE. It is still non-exportable, but StrongBox isolates a key more strongly, so opt out only where StrongBox misbehaves or where a SHA-512 signature is required. The option takes effect at creation; recreate the key to change it. iOS ignores it.

```javascript
const result = await createKeysWithOptions({
  keyType: 'ec256',
  useStrongBox: false,
});
```

## `keyExists()`

Checks whether a key exists for the alias without triggering any biometric prompt.

```typescript
const keyExists = (keyAlias?: string): Promise<boolean> => {
};
```

A key that exists isn't always usable. On Android, `keyExists()` keeps returning `true` for a key that the system has invalidated. Use [`isKeyValid()`](#iskeyvalid) to detect that.

## `isKeyValid()`

Checks whether the key for the alias can still sign, without triggering any biometric prompt. It signs nothing, and it doesn't create, replace or delete a key.

Available in releases after 1.0.0.

```typescript
const isKeyValid = (keyAlias?: string): Promise<boolean> => {
};
```

**Parameters:**

- `keyAlias` (optional): Custom key identifier. If not provided, uses the configured default alias.

**Result:**

- Resolves `true` when the key can sign. A key that needs authentication for every signature counts as usable before the user authenticates.
- Resolves `false` when no key exists for the alias.
- Resolves `false` when the system has permanently invalidated the key. Such a key never works again, so create it again with `createKeys()`.
- Resolves `true` on iOS for an invalidated key when the library has no enrollment record for that key. The section on the enrollment record lists when that happens.
- Rejects when the library can't read the state of the key, so that a temporary failure isn't reported as an invalid key. The code is `IS_KEY_VALID_ERROR` on Android and one of the [iOS Keychain status codes](./error-codes.md#ios-keychain-status-codes) on iOS. On iOS, a key that an enrollment change can invalidate also rejects while iOS can't report the enrolled biometrics, for example with `BIOMETRY_LOCKOUT` after too many failed attempts.

The result describes the key at the time of the call. The key can change before the next call, so `signWithOptions()` can still fail afterward.

**The enrollment record on iOS:**

iOS doesn't report an invalidated key without a prompt. When the library creates a key that an enrollment change can invalidate, it records the enrolled biometric set, and `isKeyValid()` compares that record with the current set.

The library keeps the record with the app's data, which an uninstall deletes. It also tries to save a copy in the Keychain, where the copy remains with the key when the user reinstalls the app. `isKeyValid()` saves the copy again whenever it's missing and the app's data still has the record.

Without a record, `isKeyValid()` can't detect the invalidated key and resolves `true`. Signing with that key still fails, so handle the error from `signWithOptions()` as well. A key has no record in these cases:

- iOS couldn't report the enrolled biometrics when the library created the key. That key has no record from the start, so a reinstall isn't needed for this case.
- The user reinstalled the app, and the library couldn't save the copy to the Keychain before the uninstall.
- The user reinstalled the app, and an earlier version of the library created the key. `isKeyValid()` never checked that key before the uninstall.

**What invalidates a key:**

- Android invalidates a biometric-only key, which is the default, when the user enrolls a new biometric, such as another fingerprint, or removes every enrolled biometric.
- Android invalidates a key created with `allowDeviceCredentials: true` only when the user removes the screen lock. Removing the screen lock also invalidates a biometric-only key.
- iOS invalidates a key created with `biometricStrength: BiometricStrength.Strong` and without `allowDeviceCredentials` when the set of enrolled biometrics (Face ID, Touch ID or Optic ID) changes. Other keys on iOS keep working when enrollment changes, so `isKeyValid()` returns the same result as `keyExists()` for them.
- Biometric and screen lock changes don't invalidate a key created with `requireAuthentication: false`.

**Example:**

```javascript
import { isKeyValid } from '@sbaiahmed1/react-native-biometrics';

async function getSignInOption() {
  try {
    const usable = await isKeyValid('example-sign-in');
    return usable ? 'offer-biometrics' : 'offer-setup';
  } catch {
    return 'retry-later';
  }
}
```

## `getPublicKey()`

Retrieves the public key without triggering any biometric prompt. Like the `publicKey` returned by `createKeys`, the result is base64-encoded **X.509 SubjectPublicKeyInfo DER on both platforms and for every key type**, so, once base64-decoded, it can be consumed directly by standard tooling (`openssl pkey -pubin -inform DER`). Rejects with `KEY_NOT_FOUND` if no key exists. On iOS, a biometric-gated key may reject with `KEY_REQUIRES_AUTHENTICATION` — the Keychain can refuse even a non-interactive lookup of an auth-bound key — so for those keys capture the `publicKey` returned by `createKeys` at creation time instead (Android is unaffected).

```typescript
const getPublicKey = (keyAlias?: string): Promise<{
  publicKey: string;   // Base64 X.509 SPKI DER
  keyType?: string;    // 'rsa2048' | 'ec256' | 'mldsa65'
}> => {
};
```

## `sign()`

Signs data **without any user authentication prompt**. Only works with keys created via `createKeysWithOptions({ requireAuthentication: false })`; on a biometric-gated key it never prompts — it resolves with `{ success: false, errorCode: 'KEY_REQUIRES_AUTHENTICATION' }` (use `signWithOptions()` for those keys).

```typescript
const sign = (options: {
  keyAlias?: string;
  data: string;
  inputEncoding?: InputEncoding;      // 'utf8' (default) | 'base64'
  algorithm?: SignatureAlgorithm;     // defaults to the algorithm for the key type, with SHA-256 for RSA and EC
}): Promise<SignatureResult> => {
};

enum SignatureAlgorithm {
  SHA256withRSA = 'SHA256withRSA',
  SHA512withRSA = 'SHA512withRSA',
  SHA256withECDSA = 'SHA256withECDSA',
  SHA512withECDSA = 'SHA512withECDSA',
  MLDSA65 = 'ML-DSA-65',
}
```

**Error codes:** `KEY_NOT_FOUND`, `KEY_REQUIRES_AUTHENTICATION`, `INVALID_ALGORITHM` (algorithm/key-type mismatch), `UNSUPPORTED_ALGORITHM` (e.g. SHA-512 on an Android key minted before SHA-512 support or inside StrongBox), `INVALID_INPUT_ENCODING`. `sign()` can also return `SIGNATURE_CREATION_FAILED`. See [Signing codes](./error-codes.md#signing-codes) for the full list.

**Example:**

```javascript
const result = await sign({
  keyAlias: 'server-auth-key',
  data: payload,
  algorithm: SignatureAlgorithm.SHA256withRSA, // optional; this is the default for an RSA key
});
if (result.success) {
  console.log('Signature:', result.signature);
}
```

On Android, a key in StrongBox signs with SHA-256 only. To sign with a SHA-512 algorithm on every Android device, create the key with `useStrongBox: false`. That key is kept outside StrongBox, where the device's Keystore puts it. That is usually the TEE, which isolates the key less strongly than StrongBox.

## `deleteKeys()`

Deletes previously created cryptographic keys. Optionally accepts a custom key alias.

```typescript
const deleteKeys = (keyAlias?: string): Promise<KeyDeletionResult> => {
};

type KeyDeletionResult = {
  success: boolean;          // Always true: a failed deletion rejects the promise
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

## `getAllKeys()`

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
