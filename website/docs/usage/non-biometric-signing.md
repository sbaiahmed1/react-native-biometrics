---
title: Non-Biometric Signing (No Prompts)
sidebar_label: Non-Biometric Signing
---

Create Keychain/Keystore-backed RSA or EC keys that sign **without any biometric prompt** — the modern replacement for the `react-native-rsa-native` use case. The library has no function that returns the private key, and the key is hardware-backed where the platform supports it (Android TEE/StrongBox for both key types, iOS Secure Enclave for EC keys; iOS RSA keys reside in the regular Keychain). Only the user-authentication requirement is removed.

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

On Android, a key in StrongBox signs with SHA-256 only. To sign with a SHA-512 algorithm on every Android device, create the key with `useStrongBox: false`. That key is kept in the TEE, which isolates it less strongly than StrongBox.

`sign()` never prompts: called on a normal biometric-gated key it resolves with `{ success: false, errorCode: 'KEY_REQUIRES_AUTHENTICATION' }` — use `signWithOptions()` for those. Conversely, `signWithOptions()` on a no-auth key signs without a prompt on a device. On the iOS Simulator, `signWithOptions()` asks for authentication for every key, and resolves with `success: false` when the Simulator has no enrolled biometric. With `returnAuthType: true`, `authType` is `0` on Android. On iOS, it reports the biometric type of the device, not the method used.

> 📖 **See the [Cryptographic Keys Guide](../guides/cryptographic-keys.md) for algorithm constraints (SHA-512 availability on Android/StrongBox), key accessibility, and public key format details.**
