---
title: Non-Biometric Signing (No Prompts)
sidebar_label: Non-Biometric Signing
---

Create Keychain/Keystore-backed RSA or EC keys that sign **without any biometric prompt** — the modern replacement for the `react-native-rsa-native` use case. The library has no function that returns the private key. Whether the key is hardware-backed depends on the device and the key type. On Android, the library tries StrongBox first for both key types when the device has it. When that fails, or with `useStrongBox: false`, the key is kept where the device's Keystore puts it. On an iOS device, EC keys go into the Secure Enclave, and RSA keys reside in the regular Keychain. Only the user-authentication requirement is removed.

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
  // Create an RSA-2048 key that never prompts (hardware-backed on Android, regular Keychain on iOS)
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
    algorithm: SignatureAlgorithm.SHA256withRSA, // optional; this is the default for an RSA key
  });

  if (result.success) {
    console.log('✍️ Signature:', result.signature);
  }
};
```

On Android, a key in StrongBox signs with SHA-256 only. To sign with a SHA-512 algorithm on every Android device, create the key with `useStrongBox: false`. That key is kept outside StrongBox, where the device's Keystore puts it. That is usually the TEE, which isolates the key less strongly than StrongBox.

`sign()` never prompts: called on a normal biometric-gated key it resolves with `{ success: false, errorCode: 'KEY_REQUIRES_AUTHENTICATION' }` — use `signWithOptions()` for those. Conversely, `signWithOptions()` on a no-auth key signs without a prompt on a device. On the iOS Simulator, `signWithOptions()` asks for authentication for every key, and resolves with `success: false` when the Simulator cannot authenticate, for example when no biometric is enrolled. With `returnAuthType: true`, `authType` is `0` on Android. On iOS, it reports the biometric type of the device, not the method used.

> 📖 **See the [Cryptographic Keys Guide](../guides/cryptographic-keys.md) for algorithm constraints (SHA-512 availability on Android/StrongBox), key accessibility, and public key format details.**
