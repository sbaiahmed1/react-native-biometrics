# Cryptographic Key Management Guide

> 📖 This guide is also published at https://sbaiahmed1.github.io/react-native-biometrics/docs/guides/cryptographic-keys

This guide provides comprehensive information about cryptographic key management in React Native Biometrics, including detailed comparisons, platform-specific behaviors, and advanced usage patterns.

## Overview

React Native Biometrics supports three types of cryptographic keys for secure biometric operations:

- **EC256** (Elliptic Curve P-256): Modern, efficient, and secure
- **RSA2048** (RSA 2048-bit): Legacy-compatible and widely supported
- **ML-DSA-65**: Designed to resist quantum computers, on the newest devices only

## Key Types Comparison

### EC256 (Elliptic Curve P-256)

**Advantages:**
- **Smaller key size**: More efficient storage and transmission
- **Better performance**: Faster key generation and cryptographic operations
- **Modern security**: Based on elliptic curve cryptography standards
- **Hardware acceleration**: Optimized support on modern devices
- **Secure Enclave support**: On an iOS device, EC256 keys are stored in the hardware-protected Secure Enclave

**Use Cases:**
- New applications without legacy constraints
- High-performance requirements
- Mobile-first applications
- When hardware security is prioritized

**Platform Behavior:**
- **iOS**: Default key type, stored in the Secure Enclave on a device
- **Android**: Supported, stored in Android Keystore

### RSA2048 (RSA 2048-bit)

**Advantages:**
- **Wide compatibility**: Supported by virtually all systems and libraries
- **Legacy support**: Compatible with older infrastructure
- **Industry standard**: Well-established in enterprise environments
- **Proven security**: Long track record of secure implementations

**Use Cases:**
- Integration with legacy systems
- Enterprise environments with RSA requirements
- Compliance with specific security standards
- Backward compatibility needs

**Platform Behavior:**
- **iOS**: Stored in regular keychain (not Secure Enclave)
- **Android**: Default key type, stored in Android Keystore

### ML-DSA-65

ML-DSA-65 is a signature algorithm designed to resist an attack by a large quantum computer. NIST standardized it as FIPS 204. Its key type is `mldsa65`, in releases after 1.0.1.

**When to use it:**
- Your security rules ask for post-quantum signatures.
- A signature must still be trustworthy many years from now.

For other apps, EC256 remains the better choice, because more devices support it and its keys and signatures are much smaller.

**What a device needs:**
- **iOS**: iOS 26 or later, in an app built with Xcode 26 or later. The key is stored in the Secure Enclave.
- **Android**: Android 17 or later, on a device whose Keystore supports ML-DSA. Not every Android 17 device does. The key is never in StrongBox.

The library never replaces `mldsa65` with another key type. On a device without support, `createKeys()` rejects with `KEY_TYPE_NOT_SUPPORTED`, so check first and choose the other key type yourself. This example uses ML-DSA-65 only when the device keeps the key in secure hardware. Remove the `hardwareBacked` check to accept a software key too:

```javascript
import {
  createKeysWithOptions,
  getSupportedKeyTypes,
} from '@sbaiahmed1/react-native-biometrics';

async function createSigningKey() {
  const types = await getSupportedKeyTypes();
  const postQuantum = types.some(
    (type) => type.keyType === 'mldsa65' && type.hardwareBacked
  );
  const keyType = postQuantum ? 'mldsa65' : 'ec256';

  const { publicKey } = await createKeysWithOptions({
    keyAlias: 'com.myapp.signing',
    keyType,
  });
  // Send keyType with the public key, because the server verifies each type differently.
  return { keyType, publicKey };
}
```

An ML-DSA-65 public key is 1,974 bytes and a signature is 3,309 bytes, before base64. Check that your database columns and request limits can hold them.

The signature covers the data itself, without a separate hash. Verify it on a server with Node.js 24.6 or later, or with OpenSSL 3.5 or later:

```javascript
import { createPublicKey, verify } from 'node:crypto';

function verifyMLDSA(publicKey, data, signature) {
  const key = createPublicKey({
    key: Buffer.from(publicKey, 'base64'),
    format: 'der',
    type: 'spki',
  });
  return verify(null, Buffer.from(data), key, Buffer.from(signature, 'base64'));
}
```

## Platform-Specific Defaults

### Why Different Defaults?

Each platform uses the key type that best leverages its security capabilities:

- **iOS defaults to EC256**: Takes advantage of Secure Enclave hardware security
- **Android defaults to RSA2048**: Maintains backward compatibility with existing Android implementations

### Security Implications

| Platform | Key type | Storage Location | Hardware Protection |
|----------|---------|------------------|-------------------|
| iOS | EC256 (default) | Secure Enclave on a device, regular Keychain on the Simulator | ✅ Yes on a device, no on the Simulator |
| iOS | RSA2048 | Keychain | ❌ No |
| Android | RSA2048 (default) | Android Keystore | Depends on the device. Read `integrityChecks.hardwareBacked` from `validateKeyIntegrity()` |
| Android | EC256 | Android Keystore | Depends on the device. Read `integrityChecks.hardwareBacked` from `validateKeyIntegrity()` |

In releases after 1.0.1, [`getSupportedKeyTypes()`](https://sbaiahmed1.github.io/react-native-biometrics/docs/api/key-management#getsupportedkeytypes) returns this information for the device the app runs on.

### Platform Limits on Key Types

Phones limit which keys their secure hardware can hold:

- **iOS**: The Secure Enclave supports P-256 and no other elliptic curve. It doesn't support RSA.
- **Android**: StrongBox supports RSA 2048 and P-256. It rejects larger elliptic curves such as P-384.

A P-384 key would lose the Secure Enclave on iOS and StrongBox on Android, so the library doesn't offer one.

Neither EC256 nor RSA2048 resists an attack by a large quantum computer. iOS 26 and Android 17 add ML-DSA, a signature algorithm designed to resist one. To use it, create an [`mldsa65` key](#ml-dsa-65).

## Advanced Usage Patterns

### Explicit Key Type Selection

```javascript
import { createKeys } from '@sbaiahmed1/react-native-biometrics';

// Force EC256 on both platforms (recommended for new apps)
const ecResult = await createKeys(undefined, 'ec256');

// Force RSA2048 on both platforms (for legacy compatibility)
// Each call replaces the key already stored under the same alias.
const rsaResult = await createKeys(undefined, 'rsa2048');
```

### Platform-Specific Key Selection

```javascript
import { Platform } from 'react-native';
import { createKeys } from '@sbaiahmed1/react-native-biometrics';

// Use optimal key type for each platform
const keyType = Platform.OS === 'ios' ? 'ec256' : 'rsa2048';
const result = await createKeys(undefined, keyType);
```

### Custom Key Aliases with Types

```javascript
// Different key types for different purposes
const primaryKeys = await createKeys('primary.biometric', 'ec256');
const backupKeys = await createKeys('backup.biometric', 'rsa2048');
```

### Migration Strategy

When migrating from RSA to EC keys:

```javascript
import { deleteKeys, createKeys, keyExists } from '@sbaiahmed1/react-native-biometrics';

async function migrateToEC256() {
  try {
    // Check if old RSA keys exist
    const hasOldKeys = await keyExists('legacy.rsa.key');
    
    if (hasOldKeys) {
      // Create new EC256 keys
      await createKeys('modern.ec.key', 'ec256');
      
      // Verify new keys work, then delete old ones
      await deleteKeys('legacy.rsa.key');
      
      console.log('Successfully migrated to EC256 keys');
    }
  } catch (error) {
    console.error('Migration failed:', error);
  }
}
```

## Non-Biometric Signing (Keystore/Keychain Keys Without Prompts)

For device-bound signing without any user interaction — server authentication,
request signing, attestation — keys can be created with no user-authentication
requirement. The library still has no function that returns the private
key. Only the prompt is removed. Hardware backing follows the same
platform matrix as biometric keys (see the table above): on Android the
library tries StrongBox first when the device has it, and a key outside
StrongBox is kept where the device's Keystore puts it, iOS EC keys use the
Secure Enclave on device, and iOS
RSA keys reside in the regular Keychain without hardware protection —
non-exportable via the API, but not hardware-resident. This covers the use
cases previously served by `react-native-rsa-native`.

```javascript
import {
  createKeysWithOptions,
  keyExists,
  getPublicKey,
  sign,
  deleteKeys,
  SignatureAlgorithm,
} from '@sbaiahmed1/react-native-biometrics';

// 1. Create a key that never prompts (an RSA key is hardware-backed on Android only)
const { publicKey } = await createKeysWithOptions({
  keyAlias: 'server-auth-key',
  keyType: 'rsa2048',
  requireAuthentication: false,
});

// 2. Prompt-free existence check
const exists = await keyExists('server-auth-key');

// 3. Public key as base64 X.509 SubjectPublicKeyInfo DER (both platforms)
const { publicKey: spki } = await getPublicKey('server-auth-key');

// 4. Sign without any prompt
const result = await sign({
  keyAlias: 'server-auth-key',
  data: payload,
  algorithm: SignatureAlgorithm.SHA256withRSA, // optional; this is the default for an RSA key
});

// 5. Cleanup
await deleteKeys('server-auth-key');
```

### Behavior Notes

- `createKeysWithOptions` defaults to `requireAuthentication: true`, which is
  identical to `createKeys` — the non-biometric mode is strictly opt-in.
- `sign()` never shows a prompt. Called on a biometric-gated key it resolves
  with `{ success: false, errorCode: 'KEY_REQUIRES_AUTHENTICATION' }` — use
  `signWithOptions()` for those keys.
- The reverse works on a device: `signWithOptions()` on a no-auth key signs
  without a prompt. On the iOS Simulator, it asks for authentication for
  every key, and resolves with `success: false` when the Simulator cannot
  authenticate, for example when no biometric is enrolled. With
  `returnAuthType: true`, `authType` is `0` on Android. On iOS, it reports
  the biometric type of the device, not the method used.
- On iOS, no-auth keys use `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`:
  they don't depend on a passcode being set, but are unusable while the
  device is locked and never migrate to another device.

### Signature Algorithms

`sign()` accepts `SHA256withRSA`, `SHA512withRSA`, `SHA256withECDSA`,
`SHA512withECDSA`, and `ML-DSA-65` (the algorithm must match the key type). Constraints:

- **Android**: keys created before SHA-512 support was added, and keys
  generated inside **StrongBox**, only permit SHA-256. Requesting SHA-512 on
  such a key fails with `UNSUPPORTED_ALGORITHM`; recreate the key to enable
  SHA-512 (StrongBox keys stay SHA-256 only).
- **iOS**: the algorithm is chosen per call, so SHA-512 works with existing
  keys too.

### Public Key Formats

`createKeys`, `createKeysWithOptions`, `getAllKeys` and `getPublicKey` all
return the public key as base64-encoded X.509 SubjectPublicKeyInfo (SPKI)
DER, on both platforms and for every key type. Once base64-decoded, the
value can be fed straight to standard tooling
(`openssl pkey -pubin -inform DER`).

Releases up to 0.16.x returned iOS RSA keys from `createKeys`,
`createKeysWithOptions` and `getAllKeys` as raw PKCS#1 `RSAPublicKey` DER
(the output of `SecKeyCopyExternalRepresentation`), while `getPublicKey`
and Android already used SPKI. If your app prepends an SPKI header to the
result of any of those three calls on iOS, remove that workaround when
upgrading, or the key will be wrapped twice. EC keys and Android are not
affected.

## Performance Considerations

### Key Generation Speed

| Key Type | iOS | Android | Notes |
|----------|-----|---------|-------|
| EC256 | ~50-100ms | ~100-200ms | Faster on iOS with Secure Enclave |
| RSA2048 | ~200-500ms | ~300-600ms | Slower due to larger key size |

### Memory Usage

- **EC256**: ~32 bytes private key, ~65 bytes public key
- **RSA2048**: ~256 bytes private key, ~256 bytes public key

### Cryptographic Operations

EC256 operations are generally 2-4x faster than RSA2048 for:
- Signature generation
- Signature verification
- Key derivation

## Security Best Practices

### Key Storage Security

1. **iOS EC256**: Uses the Secure Enclave on a device
2. **Android**: Both key types benefit from Android Keystore hardware backing
3. **Key Aliases**: Use descriptive, unique aliases to avoid conflicts

### Key Lifecycle Management

```javascript
// Good: Explicit key management
async function setupBiometrics() {
  try {
    // Check if keys already exist
    const exists = await keyExists();
    
    if (!exists) {
      // Create keys with appropriate type
      await createKeys(undefined, 'ec256');
    }
    
    return true;
  } catch (error) {
    console.error('Biometric setup failed:', error);
    return false;
  }
}

// Good: Cleanup on logout
async function cleanupBiometrics() {
  try {
    await deleteKeys();
    console.log('Biometric keys cleaned up');
  } catch (error) {
    console.error('Cleanup failed:', error);
  }
}
```

### Error Handling

```javascript
import { createKeys } from '@sbaiahmed1/react-native-biometrics';

async function createKeysWithFallback() {
  try {
    // Try EC256 first (recommended)
    return await createKeys(undefined, 'ec256');
  } catch (error) {
    // Key generation rejects with KEY_CREATION_FAILED on iOS and with CREATE_KEYS_ERROR on Android.
    if (error.code === 'KEY_CREATION_FAILED' || error.code === 'CREATE_KEYS_ERROR') {
      console.warn('EC256 failed, falling back to RSA2048');
      // Fallback to RSA2048
      return await createKeys(undefined, 'rsa2048');
    }
    throw error;
  }
}
```

## Troubleshooting

### Common Issues

1. **Key generation fails on older devices**: Use RSA2048 as fallback
2. **Secure Enclave unavailable**: On an iOS device, the library does not fall back to the regular Keychain for an EC256 key. `createKeys()` rejects with `KEY_CREATION_FAILED` instead. The iOS Simulator has no Secure Enclave, so an EC256 key is a regular Keychain key there.
3. **Key alias conflicts**: Use unique, descriptive aliases
4. **Performance issues**: Consider key type and device capabilities

### Debugging Key Types

```javascript
import { createKeys } from '@sbaiahmed1/react-native-biometrics';

async function debugKeyCreation() {
  const startTime = Date.now();
  
  try {
    const result = await createKeys('debug.key', 'ec256');
    const duration = Date.now() - startTime;
    
    console.log(`EC256 key created in ${duration}ms`);
    console.log('Public key length:', result.publicKey.length);
    
    return result;
  } catch (error) {
    console.error('Key creation debug info:', {
      error: error.message,
      code: error.code,
      duration: Date.now() - startTime
    });
    throw error;
  }
}
```

## Migration Guide

### iOS Access-Control Migration (`.biometryAny` vs `.biometryCurrentSet`)

On iOS, key access-control policy is fixed at key creation time:

- Existing keys remain bound to the policy they were created with.
- New keys can use:
  - `.biometryAny` (default/backward-compatible)
  - `.biometryCurrentSet` (pass `BiometricStrength.Strong` as the third argument of `createKeys`, or as `biometricStrength` in `createKeysWithOptions`)
  - `.userPresence` (when `allowDeviceCredentials` is `true`)

Migration recommendations:

1. Keep existing aliases on `.biometryAny` for compatibility unless stricter behavior is required.
2. To adopt `.biometryCurrentSet`, roll keys by alias (`deleteKeys`, then `createKeys(alias, keyType, BiometricStrength.Strong)`).
3. Communicate to users that `.biometryCurrentSet` keys are invalidated after biometric enrollment changes and require key re-enrollment.

### From Legacy Implementations

If you're upgrading from an older version that only supported RSA:

1. **Assess current usage**: Determine if you need backward compatibility
2. **Choose strategy**: Gradual migration vs. clean slate
3. **Test thoroughly**: Verify key operations on target devices
4. **Plan rollback**: Keep RSA2048 as fallback option

## Related Documentation

- [Main README](../README.md) - Overview and links to the full documentation
- [Key Alias Security](../KEY_ALIAS_SECURITY.md) - Security considerations for key aliases
- [Logging Guide](./LOGGING.md) - Debugging and troubleshooting