# Keys and signing

## Contents

- Which function to use
- Creating a key
- What the device needs at creation
- Aliases
- Signing with a prompt
- What is signed, and the format on the wire
- Verifying on a server
- The challenge
- When a key stops working
- Prompt-free keys
- Helpers that do less than their names say

## Which function to use

| Task | Function | Prompts? |
|---|---|---|
| Which key types can this device create, and are they hardware-backed | `getSupportedKeyTypes()` (releases after 1.0.1) | No |
| Create a key | `createKeysWithOptions(options)` | No |
| Is there a key under this alias | `keyExists(alias)` | No |
| Can the key still sign | `isKeyValid(alias)` (releases after 1.0.0) | No |
| Sign with a biometric-protected key | `signWithOptions(options)` | Yes |
| Sign with a prompt-free key | `sign(options)` | Never |
| Read the public key again | `getPublicKey(alias)` | No |
| Remove the key | `deleteKeys(alias)` | No |

`createKeys(alias, keyType, strength, allowDeviceCredentials, failIfExists)` and `verifyKeySignature(alias, data, ...)` are the positional forms of the first and fourth. Prefer the options forms: five positional arguments are easy to misorder.

## Creating a key

```ts
const { publicKey } = await createKeysWithOptions({
  keyAlias: 'com.acme.wallet.approvals',
  keyType: 'ec256',
  biometricStrength: BiometricStrength.Strong,
});
```

| Option | Default | Effect |
|---|---|---|
| `keyAlias` | The configured or platform default | Name of the key. Always pass it. |
| `keyType` | **`'ec256'` on iOS, `'rsa2048'` on Android** | Always pass it. `'ec256'` is the better default: on an iOS device only EC keys live in the Secure Enclave, and RSA keys sit in the ordinary Keychain. `'mldsa65'` (releases after 1.0.1) is post-quantum ML-DSA-65. Use it only when the user asks for post-quantum signatures, and check `getSupportedKeyTypes()` first: it needs iOS 26 with Xcode 26, or an Android 17 device whose Keystore supports it. Elsewhere creation rejects with `KEY_TYPE_NOT_SUPPORTED` and keeps the old key. |
| `requireAuthentication` | `true` | `false` makes a prompt-free key; see below. |
| `biometricStrength` | Unset | **iOS:** `Strong` binds the key to the biometrics enrolled now, so a later enrollment invalidates it. Unset or `Weak` lets any biometric enrolled later use the key. **Android:** no effect; a protected key always needs Class 3. |
| `allowDeviceCredentials` | `false` | `true` lets the device passcode unlock the key as well. Android needs API 30 or later, otherwise creation rejects. Such a key is not invalidated by an enrollment change on either platform, and on iOS `biometricStrength` is ignored for it. |
| `failIfExists` | `false` | `true` rejects with `KEY_ALREADY_EXISTS` in place of replacing the key. |
| `useStrongBox` | `true` | Android only. `false` skips StrongBox. The device's Keystore then decides where the key is kept, usually the TEE. Use it in two cases: on devices where signing fails with `KEY_USER_NOT_AUTHENTICATED` right after a successful prompt, and for a prompt-free key (`requireAuthentication: false`) that has to sign with SHA-512 through `sign()`, which a StrongBox key cannot do. It gives a protected key nothing for SHA-512: `signWithOptions` has no `algorithm` option, and `sign()` refuses such a key. |

Facts to design around:

- **Creation replaces, and replacing destroys.** Without `failIfExists`, a new `ec256` or `rsa2048` key deletes the old key under the alias before it is generated, so a failure can leave the app with no key at all. For `mldsa65` the old key survives a refusal: iOS creates and stores the new key first, and Android tries a temporary key with the same settings first. On Android, a Keystore error right after that trial can still leave no key. Create a key only after the steps that fail for ordinary reasons have passed, the password check above all. For "create once" flows, check `keyExists()` or pass `failIfExists: true`. Neither is a guarantee. `keyExists()` answers `false` when its lookup fails, and `failIfExists` rejects with `KEY_ALREADY_EXISTS` only when the library's own lookup finds the key.
- **Creation is silent.** No prompt appears. Authentication is required when the key is used.
- **The settings are fixed at creation.** To change the key type, the strength or the fallback, delete and recreate the key, and register the new public key.
- **`publicKey` is base64 X.509 SubjectPublicKeyInfo DER** on both platforms and for every key type. Send it to the server as it is.
- **Keep the public key from creation.** On iOS, `getPublicKey()` can reject with `KEY_REQUIRES_AUTHENTICATION` for a protected key.
- **Android may put the key in StrongBox.** The library asks for StrongBox when the device has it, and creates the key again without StrongBox when that fails. It asks for no other hardware. A StrongBox key signs with SHA-256 only. To learn whether a key is hardware-backed, read `integrityChecks.hardwareBacked` from `validateKeyIntegrity()`.

## What the device needs at creation

| Key | iOS | Android |
|---|---|---|
| Protected, biometric only | A device passcode and an enrolled biometric | An enrolled Class 3 biometric. Otherwise `CREATE_KEYS_ERROR`, "At least one biometric must be enrolled". |
| Protected, `allowDeviceCredentials: true` | A device passcode | A screen lock, and API 30 or later |
| `requireAuthentication: false` | Nothing | Nothing |

The iOS column is what Apple documents for these key settings. The library does not check it: creation rejects with `KEY_CREATION_FAILED` when the Keychain refuses the key. Call `isSensorAvailable()` before creating a biometric-only key.

`isSensorAvailable()` does not settle this on Android by `available` alone: it can say `available: true` for weak biometrics. Check `biometricStrength` from the call without options, because a call that asks for `BiometricStrength.Weak` answers `'weak'` on a Class 3 device too. See [prompts.md](prompts.md).

## Aliases

- Pass the alias explicitly to every key function, from one constant.
- Never pass `''`. `createKeysWithOptions`, `signWithOptions`, `sign`, `verifyKeySignature`, `keyExists`, `isKeyValid` and `getPublicKey` read it as "the default alias". `createKeys`, `deleteKeys`, `validateSignature`, `validateKeyIntegrity`, `getKeyAttributes` and `getAllKeys` read it as a literal empty name.
- The default alias is `biometric_key` on Android and `<bundle id>.ReactNativeBiometricsKey` on iOS. Read it with `getDefaultKeyAlias()`; don't hardcode it.
- `configureKeyAlias(alias)` changes the default and persists across launches. It is one slot, not a registry, and it moves no keys: a key made under the old alias stays there.
- `getAllKeys(alias?)` returns the key under that alias or the default. It does not list the app's keys.
- For several keys, use several aliases, for example `com.acme.wallet.login` and `com.acme.wallet.payments`.
- When several accounts can sign in on one device, put the account in the alias. With one shared alias, the second account's setup replaces the first account's key.

## Signing with a prompt

```ts
const result = await signWithOptions({
  keyAlias: KEY_ALIAS,
  data: challenge,
  promptTitle: 'Approve payment',
  promptSubtitle: '€25.00 to Dana',
  cancelButtonText: 'Cancel',
});
if (result.success && result.signature) {
  // send result.signature to the server
}
```

| Option | iOS | Android |
|---|---|---|
| `promptTitle` | The reason text. Pass it: without it, the cancel text is not applied either. | Dialog title |
| `promptSubtitle` | Ignored | Dialog subtitle |
| `cancelButtonText` | Cancel button | Cancel button. Ignored when the prompt offers the device credential: the key allows it and `disableDeviceFallback` is not `true`. |
| `inputEncoding` | `InputEncoding.UTF8` (default) or `InputEncoding.Base64` | Same |
| `disableDeviceFallback` | Ignored. The key's own setting decides. | `true` removes the device credential for this one signature, and the cancel button is shown again |
| `biometricStrength` | Ignored | No effect. The prompt offers what the key accepts. |
| `returnAuthType` | Adds `authType` | Adds `authType` |

- Failures resolve with `success: false`; see [errors.md](errors.md). On Android, signing checks before it prompts whether the biometrics it needs can be used. When they cannot, it resolves `errorCode: 'BIOMETRIC_NOT_AVAILABLE'`, whatever the reason. Nothing enrolled is one reason, for example with `disableDeviceFallback: true` on a key that allows the device credential.
- **Android may prompt twice.** Some devices drop the signing operation when the prompt stays open too long. The library shows the prompt once more by itself. This is expected.
- **Weak face unlock is never offered on Android**, because it cannot unlock a key.
- A prompt-free key signs through `signWithOptions` too, with no prompt on Android or on an iOS device. On the Simulator `signWithOptions` asks for authentication for every key, and resolves `success: false` when the Simulator cannot authenticate. `sign()` never prompts, so use it for these keys. Don't count on the prompt appearing unless the key was created to require it.

## What is signed, and the format on the wire

| | Value |
|---|---|
| Bytes signed | `data` as UTF-8, or the decoded bytes when `inputEncoding` is `Base64` |
| Digest | SHA-256. `sign()` can also use SHA-512 through `algorithm`. An `mldsa65` key signs the data without a separate hash: verify with `crypto.verify(null, ...)` in Node.js 24.6 or later. |
| RSA keys | RSASSA-PKCS1-v1_5 (`SHA256withRSA`). No PSS. |
| EC keys | ECDSA on P-256, signature as ASN.1 DER, not raw `r‖s` |
| Signature string | Standard base64 with padding, one line. Not base64url. |
| Public key string | Standard base64 of SPKI DER, no PEM header |

Base64 input has to be standard base64. For input that is not, such as base64url, iOS resolves `errorCode: 'INVALID_INPUT_ENCODING'`. Android skips characters outside the alphabet, such as `-` and `_`, signs the bytes that are left and reports success. It gives that code only for some malformed input, such as bad padding. Convert WebAuthn-style base64url challenges first:

```ts
const standard = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
```

## Verifying on a server

Node.js, for every key type, for `data` that was signed as UTF-8 text (the default):

```ts
import { createPublicKey, verify } from 'node:crypto';

/**
 * publicKeyBase64: the `publicKey` from createKeys (base64 X.509 SPKI DER).
 * signatureBase64: the `signature` from signWithOptions or sign.
 */
export function verifyDeviceSignature(
  publicKeyBase64: string,
  challenge: string,
  signatureBase64: string
): boolean {
  const key = createPublicKey({
    key: Buffer.from(publicKeyBase64, 'base64'),
    format: 'der',
    type: 'spki',
  });
  // ML-DSA signs the data without a separate hash, and needs Node.js 24.6 or later.
  // For RSA (PKCS#1 v1.5) and EC (DER), Node's defaults match the library's signatures.
  const digest = key.asymmetricKeyType === 'ml-dsa-65' ? null : 'sha256';
  return verify(
    digest,
    Buffer.from(challenge, 'utf8'),
    key,
    Buffer.from(signatureBase64, 'base64')
  );
}
```

Other stacks:

- **Java or Kotlin:** `Signature.getInstance("SHA256withECDSA")` or `"SHA256withRSA"`, with the key from `X509EncodedKeySpec`.
- **Python `cryptography`:** `load_der_public_key`, then `ec.ECDSA(hashes.SHA256())` or `padding.PKCS1v15()`.
- **OpenSSL:** `openssl pkey -pubin -inform DER` reads the decoded key.
- **WebCrypto and JOSE (ES256):** they expect the raw 64-byte `r‖s` form. Convert the DER signature first, or verification fails with a correct signature.
- **SHA-512:** when the app signs with `SignatureAlgorithm.SHA512with…`, verify with SHA-512.
- **Base64 input:** when the app signs with `inputEncoding: InputEncoding.Base64`, the decoded bytes are signed. In the Node sample, verify `Buffer.from(challenge, 'base64')`, not the UTF-8 bytes of the base64 string.

## The challenge

The signature proves only that the key signed those bytes. The protocol around it does the rest:

- The server creates the challenge, makes it random and single-use, and expires it quickly. A value the client makes up can be replayed.
- Bind it to the action: include the amount and the recipient, or a hash of the request, so an approval for one thing cannot be spent on another.
- Send the server the exact string that was signed. Re-serializing JSON on either side changes the bytes.
- Register the public key over an authenticated session, at a moment when the user has just proven who they are.
- At enrollment, have the new key sign a challenge before the server stores its public key. That proves the app holds the key it registers. For a biometric-only key it also shows, before the first approval, that the user's biometrics can use the key, at the cost of one prompt. It shows less for the other keys: one that allows the device credential can be signed with the passcode, and a prompt-free key signs with no prompt.
- Before prompting, check in the app that the challenge names the amount and recipient the user was shown. Then the user approves what they saw, not whatever the response contained.

## When a key stops working

| Event | Android | iOS |
|---|---|---|
| A fingerprint or face is added | Biometric-only keys are invalidated | Only keys created with `BiometricStrength.Strong` and without `allowDeviceCredentials` |
| All biometrics are removed | Biometric-only keys are invalidated | Only those `Strong` keys |
| The screen lock or passcode is removed | Every protected key is invalidated | Every protected key is deleted |
| The app is uninstalled | Keys are deleted | **Keys can survive in the Keychain** while the app's own storage is wiped |

A key created with `allowDeviceCredentials: true` survives enrollment changes on both platforms; only removing the screen lock ends it. So "a new fingerprint must set approval up again" and "the PIN may approve" cannot both hold for one key. Prompt-free keys are not affected by biometric changes either.

How it shows up:

- iOS: `signWithOptions` resolves `errorCode: 'BIOMETRY_CURRENT_SET_CHANGED'`. That code depends on a record of the enrolled biometrics, which the library saved when it created the key. Without the record, after a reinstall for example, another code arrives.
- Android: `signWithOptions` resolves `errorCode: 'SIGNATURE_CREATION_FAILED'`, the same code as other signing failures. `keyExists()` still answers `true`.
- Either, in releases after 1.0.0: `isKeyValid(alias)` resolves `false`, without a prompt. `false` means the key is missing or invalidated, so offer setup again. Call it when the app becomes active to decide whether to offer approval or setup, and after a failed signature to tell an invalidated key from another failure. A rejection means the state could not be read; try again later and keep the key. On iOS it can resolve `true` for an invalidated key when the library has no record of the enrolled biometrics for that key, for example a key left over from an earlier install.

```ts
// Releases after 1.0.0. Never prompts.
const usable = await isKeyValid(KEY_ALIAS).catch(() => true); // unknown: keep the key
if (!usable) {
  // offer setup again
}
```

On 1.0.0 there is no silent check. Offer setup again when a signature fails repeatedly: with `SIGNATURE_CREATION_FAILED` on Android, and on iOS with any code that is not a cancel. Keep this rule where `isKeyValid` exists too: on iOS `true` from it does not prove that the key still signs.

Recovery: have the user sign in again with their primary credential first. Then create a new key, which replaces the old one, and register the new public key. Don't re-register silently: the person who just added a fingerprint would get access straight back.

Because iOS keys can outlive an uninstall, don't treat "the app has no saved flag" as "there is no key". Ask `keyExists()`, and replace the key when the server no longer knows it.

## Prompt-free keys

```ts
const { publicKey } = await createKeysWithOptions({
  keyAlias: 'com.acme.wallet.device',
  keyType: 'ec256',
  requireAuthentication: false,
  failIfExists: true,
});

const result = await sign({
  keyAlias: 'com.acme.wallet.device',
  data: canonicalRequest, // your own string, for example the method, path and body hash
  algorithm: SignatureAlgorithm.SHA256withECDSA, // optional; must match the key type
});
```

- The library has no function that returns a private key. Whether the key is hardware-backed depends on the device and the key type, as for a protected key. On iOS only an EC key on a device is in the Secure Enclave. `validateKeyIntegrity()` reports it in `integrityChecks.hardwareBacked`.
- A signature proves possession of the registered private key, not the person: anyone holding the unlocked phone can use it. The server cannot check from the signature that the key is in this device's hardware, because the library has no key attestation.
- `sign()` on a protected key never prompts. It resolves `KEY_REQUIRES_AUTHENTICATION`.
- `algorithm` must match the key type, or the result is `INVALID_ALGORITHM`. SHA-512 on a StrongBox key gives `UNSUPPORTED_ALGORITHM`. To sign with SHA-512 on every Android device, create the key with `useStrongBox: false`.
- On iOS the key works only while the device is unlocked, so signing from a background task on a locked phone fails.
- `biometricStrength` and `allowDeviceCredentials` are ignored for these keys.

## Helpers that do less than their names say

| Function | Limits |
|---|---|
| `validateSignature(alias, data, signature)` | A check on the device with the stored public key. It assumes UTF-8 input and SHA-256, so it cannot check base64-input or SHA-512 signatures. The alias has to be passed. It is useful in a demo, not as the verification. |
| `validateKeyIntegrity(alias)` | Makes a test signature. A protected key shows a prompt whose text the app cannot set. On Android that text is fixed and English. On the Simulator it asks for authentication for every key, and resolves `valid: false` when the Simulator cannot authenticate. Treat anything but `valid === true` as failure. |
| `getKeyAttributes(alias)` | `exists` and `userAuthenticationRequired` are read from the key. `purposes`, `digests` and `padding` are constants on both platforms, and on Android so are `hardwareBacked` and `securityLevel`. On iOS a protected key can come back with `userAuthenticationRequired` as its only attribute. For hardware backing, read `integrityChecks.hardwareBacked` from `validateKeyIntegrity()`. |
| `sha256(data)` | Returns base64, not hex. |
| `configure({ keyAlias })` | The same as `configureKeyAlias` for a non-empty alias. With `''` or no alias it resolves and changes nothing, where `configureKeyAlias('')` rejects (`INVALID_KEY_ALIAS` on Android, `EMPTY_KEY_ALIAS` on iOS). `keyPrefix` is ignored. |
