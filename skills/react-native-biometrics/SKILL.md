---
name: react-native-biometrics
description: Use for any work with @sbaiahmed1/react-native-biometrics in a React Native or Expo app, such as Face ID, Touch ID, fingerprint or device-passcode prompts, biometric login or app lock, approving a payment or request with a biometric-protected signing key that a server verifies, prompt-free device-bound request signing, biometric enrollment change detection, or device integrity checks. Use it before writing the code, and when debugging it, for example NATIVE_MODULE_UNAVAILABLE, a cancelled prompt that throws, USER_CANCEL versus USER_CANCELED, KEY_REQUIRES_AUTHENTICATION, face unlock missing from the signing prompt, a signature the server rejects, or a key that stops working after a new fingerprint. The package behaves differently on iOS and Android, and differently from the older react-native-biometrics package it is often mistaken for, so load this skill whenever the import appears in a task, even for a small change.
license: MIT
compatibility: Written for @sbaiahmed1/react-native-biometrics 1.0.0 and later, on React Native 0.81 or later with the new architecture. isKeyValid needs a release after 1.0.0.
metadata:
  package: "@sbaiahmed1/react-native-biometrics"
---

# @sbaiahmed1/react-native-biometrics

Biometric prompts (Face ID, Touch ID, Optic ID, Android fingerprint and face) and Keychain/Keystore signing keys for React Native, as named functions from a TurboModule.

The types give you the signatures. This guide covers what they cannot: which calls throw and which return a failure, where iOS and Android differ, and which options are security decisions. Exact signatures are in the installed source, `node_modules/@sbaiahmed1/react-native-biometrics/src/index.tsx`. It is one readable file. When its signatures or its code disagree with this guide, they win. Its comments do not win in version 1.0.0, because some are wrong there: the comment on `biometricStrength` for key creation says "Android only", and that option has an effect on iOS only.

## Three checks before writing code

**It is not `react-native-biometrics`.** The unscoped package (SelfLender) has a different API, and most examples online are written for it. This one has no default export and no class, so there is no `new ReactNativeBiometrics()`, no `createSignature` and no `biometricKeysExist`. Import named functions:

```ts
import {
  authenticateWithOptions,
  isSensorAvailable,
} from '@sbaiahmed1/react-native-biometrics';
```

**The native module has to be in the build.** The library needs React Native 0.81 or later with the new architecture, and it does not run in Expo Go. When the module is missing from an iOS or Android build, the import still works and every native call rejects with `code: 'NATIVE_MODULE_UNAVAILABLE'`, so an import that succeeds proves nothing. Installing the package or changing its config means a native rebuild. Web is different: with react-native-web, importing the package root throws at import, before a `Platform.OS` check around a call can run. Keep that import out of the web bundle, in a `.native.ts` file next to a web stub or in a `require` behind `Platform.OS !== 'web'`. [references/setup.md](references/setup.md) has the Expo plugin, the bare setup, web and the Jest mock.

**Match the tool to the promise being made.**

| Need | Use | What it proves |
|---|---|---|
| Hide a screen, unlock the app, confirm someone is there | A prompt: `authenticateWithOptions` | The OS said yes on this device. A server cannot check it. |
| Approve something a server must trust: a payment, a login, a sensitive change | A key: `createKeysWithOptions`, then `signWithOptions` over a challenge from the server | Possession of the private key whose public key the server registered. The server verifies the signature. That the key stays on the device and that only a biometric unlocks it follows from how the app created the key. The signature does not show it. |
| Tie requests to this device with no user interaction | A prompt-free key: `createKeysWithOptions({ requireAuthentication: false })`, then `sign` | Possession of the registered private key. Nothing about who holds the phone. |

A prompt result is a value in JavaScript, and code in a compromised app can skip it. Don't release a secret or call a privileged endpoint on a prompt alone.

The library signs; it does not store secrets. To keep a token behind biometrics, exchange a signed challenge for a session on the server, or use a keychain storage library with access control.

## What goes wrong most

### 1. Prompts reject, signing resolves

| Call | A failure arrives as |
|---|---|
| `simplePrompt`, `authenticateWithOptions` | A **rejection**; read `error.code`. They resolve only on success, with `success: true`. `authenticateWithOptions` can add `authType`, and on Android `fallbackUsed` and `biometricStrength`. |
| `signWithOptions`, `verifyKeySignature`, `sign` | A **resolved** `{ success: false, errorCode, error }`, also when the user cancels. |
| `isSensorAvailable` | A **resolved** `{ available: false, errorCode, error }`. On Android it rejects with `BIOMETRIC_ERROR` when the check itself throws. |
| `isKeyValid` | A **resolved** boolean. `false` means the key is missing or invalidated. A **rejection** means the check could not tell: keep the key and try again later. |
| `createKeys`, `createKeysWithOptions`, `deleteKeys`, `getPublicKey`, `configureKeyAlias` | A **rejection** with `error.code`. |

After a prompt, `if (!result.success)` is dead code, and a cancel that is not caught becomes an unhandled rejection. Every prompt needs `try`/`catch`, and every signing call needs its `success` checked. Wrap signing and `isSensorAvailable` in `try`/`catch` too, because any call rejects when the native module is missing.

### 2. Error codes are spelled differently on each platform

A cancel is `USER_CANCEL` on iOS and `USER_CANCELED` on Android. A lockout is `BIOMETRY_LOCKOUT` or `BIOMETRIC_LOCKOUT`. Android `isSensorAvailable` uses a third style, such as `BiometricErrorNoneEnrolled`. Branch on the meaning, not on one spelling: [references/errors.md](references/errors.md) has the tables and a `biometricFailure()` helper to copy into the app.

A cancel is not an error. Leave the user where they were and show nothing.

### 3. Key defaults differ on each platform

- **Key type:** `ec256` on iOS and `rsa2048` on Android when you don't say. Pass `keyType` every time, or the server gets two kinds of key.
- **New fingerprint or face:** Android invalidates a biometric-only key when one is enrolled. iOS does that only for a key created with `biometricStrength: BiometricStrength.Strong`; without it, a face added later can use the key. Pass `Strong` when a newly enrolled biometric must not inherit access.
- **Same alias:** creating a key silently replaces the one under that alias, and the public key your server holds goes stale. Check `keyExists()` first or pass `failIfExists: true`, unless replacing is the intent.
- **Public key:** keep the `publicKey` that creation returns. On iOS, `getPublicKey()` can reject with `KEY_REQUIRES_AUTHENTICATION` for a biometric-protected key.

### 4. On Android, weak biometrics cannot unlock a key

Android lets only Class 3 ("strong") biometrics or the device credential unlock a Keystore key. Camera face unlock is Class 2 on most phones. So:

- `isSensorAvailable()` can answer `available: true` with `biometricStrength: 'weak'`. Creating a biometric-only key then rejects with `CREATE_KEYS_ERROR`. Check the strength before offering a feature that needs such a key. A prompt-free key can still be created, and so can a key that allows the device credential on Android 11 and later, so don't hide those features behind this check. Make the check with no options: asked for `BiometricStrength.Weak`, it answers `'weak'` on a device with strong biometrics too.
- `signWithOptions` never offers weak face unlock, whatever `biometricStrength` you pass it.
- For those users, either create the key with `allowDeviceCredentials: true` (Android 11 and later) so the PIN can unlock it, or prompt with `authenticateWithOptions` and then `sign()` with a prompt-free key. Both cost something. A key that accepts the device credential is no longer invalidated when a fingerprint or face is added, on either platform, and anyone who knows the PIN can use it. With the second, only your code links the prompt to the signature.

### 5. Passcode fallback is decided in different places

- **Prompts:** `authenticateWithOptions` is biometric-only unless you pass `allowDeviceCredentials: true`. `simplePrompt` has no such option. On iOS it is biometric-only. On Android it checks one biometric class, strong unless its second argument is `{ biometricStrength: BiometricStrength.Weak }`, and when that class cannot be used the prompt takes the device credential instead (before Android 11, a weak biometric as well). So on Android 11 and later `simplePrompt(message)` shows the device-credential prompt on a phone with only weak face unlock. The result is `{ success: true }` either way and does not say which was used. Prefer `authenticateWithOptions` whenever the difference matters.
- **Keys:** decided when the key is created (`allowDeviceCredentials`). Signing cannot add the device credential. On Android, `disableDeviceFallback: true` in `signWithOptions` removes it from that one prompt. iOS ignores that option.

Whether a passcode may stand in for a biometric is a product and security decision. If the task doesn't say, ask or state the choice you made.

### 6. Name the key alias, every time

Put the alias in a constant and pass it to every key call. Some functions read `''` as "the default alias" and others as a literal empty alias, and `validateSignature` has no usable default at all. The default alias itself differs per platform (`getDefaultKeyAlias()` returns it). `getAllKeys()` returns the key under one alias; it does not list the keys the app has made, so the app has to remember its aliases.

### 7. One prompt at a time, in the foreground, with real text

- The library does not queue prompts. Disable the trigger while a call is pending; on Android an overlapped prompt can leave the earlier promise pending forever.
- Call only while the app is active. A prompt requested from the background on Android may never settle.
- Never pass an empty string as a title, message or cancel label. What follows depends on the call. On Android an empty title or message makes a prompt reject with an error that carries no library code, and an empty `promptTitle` makes signing resolve `SIGNATURE_CREATION_FAILED`. iOS refuses an empty prompt text too.
- On a Face ID device the system sheet shows little or none of your text. Show what is being approved in your own screen first.

### 8. Names that mislead

| Function | What it does |
|---|---|
| `verifyKeySignature` | Creates a signature, with positional arguments. Use `signWithOptions`. |
| `validateSignature` | Checks a signature on the device, for SHA-256 and UTF-8 input only. It does not replace verification on the server. |
| `validateKeyIntegrity` | Runs a test signature, so it shows a biometric prompt for a protected key, and on the iOS Simulator it asks for authentication for every key. For "is there a key" use `keyExists`. For "does it still work" use `isKeyValid`. |
| `subscribeToBiometricChanges` | Delivers nothing until `startBiometricChangeDetection()` is called, and then only when the app returns to the foreground. |
| `getKeyAttributes`, `getDiagnosticInfo`, `runBiometricTest` | Information for a debug screen. Several fields are constants on both platforms, so don't enforce policy from them. To learn whether a key is hardware-backed, read `integrityChecks.hardwareBacked` from `validateKeyIntegrity()`. |

`isKeyValid` is in releases after 1.0.0. On iOS it can resolve `true` for an invalidated key when the library has no record of the enrolled biometrics for that key, for example a key left over from an earlier install. So on every version, treat a signing failure that repeats as a key to recreate.

## Recipe: unlock with biometrics

```ts
import {
  authenticateWithOptions,
  isSensorAvailable,
} from '@sbaiahmed1/react-native-biometrics';
import { biometricFailure } from './biometricErrors'; // from references/errors.md

export type UnlockResult = 'unlocked' | 'cancelled' | 'use-password';

export async function unlockWithBiometrics(): Promise<UnlockResult> {
  try {
    // Resolves when biometrics cannot be used, with the reason in errorCode.
    // A rare rejection (Android, when the check throws) goes to the catch.
    const sensor = await isSensorAvailable();
    if (!sensor.available) {
      return 'use-password';
    }
    // Resolves only on success. Cancel, lockout and every other failure reject.
    await authenticateWithOptions({
      title: 'Unlock Acme',
      subtitle: 'Confirm it is you',
      cancelLabel: 'Cancel', // a press rejects with the cancel code, like a dismissal
      allowDeviceCredentials: false, // true adds the device passcode as a fallback
    });
    return 'unlocked';
  } catch (error) {
    const failure = biometricFailure(error);
    if (__DEV__ && failure === 'not-linked') {
      console.warn('The biometrics native module is missing. Rebuild the app.');
    }
    // A cancel leaves the user on your lock screen: put the password button there.
    return failure === 'cancelled' ? 'cancelled' : 'use-password';
  }
}
```

Options, result fields and the differences between the platforms are in [references/prompts.md](references/prompts.md).

## Recipe: approval that a server verifies

Enroll once, after the server has accepted the user's credential. Creating a key replaces the one under the alias, so creating it before the password is checked lets a failed sign-in destroy a working setup. Enrollment signs a challenge from the server, and each approval signs a fresh one.

```ts
import {
  BiometricStrength,
  createKeysWithOptions,
  deleteKeys,
  isSensorAvailable,
  signWithOptions,
} from '@sbaiahmed1/react-native-biometrics';
import { type BiometricFailure, biometricFailure } from './biometricErrors';

/**
 * Sends the key and the signature to the server. It resolves when the server
 * answered: 'stored' or 'refused'. It rejects when no answer arrived, and then
 * the server may or may not have stored the key.
 */
type Register = (spkiBase64: string, signature: string) => Promise<'stored' | 'refused'>;

/**
 * What the app remembers about its key, in its own storage such as
 * AsyncStorage. It holds no secret, and it survives a restart. A write that
 * rejects may or may not have been saved: the code below relies on neither.
 */
export type Enrollment =
  | { state: 'pending'; publicKey: string; signature: string } // sent, no answer yet
  | { state: 'stored' }; // the server has the key
type Pending = Extract<Enrollment, { state: 'pending' }>;

export type EnrollmentStore = {
  read(): Promise<Enrollment | null>;
  write(enrollment: Enrollment | null): Promise<void>;
};

/**
 * One key: its alias, and the store that holds the record of that alias only.
 * With several accounts on a device, each has its own, for example
 * { alias: `com.acme.wallet.approvals.${accountId}`, store: storeFor(accountId) }.
 */
export type ApprovalKey = { alias: string; store: EnrollmentStore };

/** Asks the server for a fresh, single-use challenge. */
type GetChallenge = () => Promise<string>;

// One step on a key at a time, for every alias: each waits for the one before
// it. An enrollment replaces a key, so an approval that ran across it could
// sign with a key the server does not have. And two prompts must never be open
// together: on Android the second can leave the promise of the first pending.
// Put the other prompts of the app in this queue as well.
let last: Promise<unknown> = Promise.resolve();
export function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = last.then(task);
  last = run.catch(() => undefined);
  return run;
}

/** How long a request to the server may take. */
const REQUEST_LIMIT_MS = 20_000;

// Rejects when the server has not answered in time, so a request that hangs
// holds up neither the queue nor an enrollment. It is for requests only, never
// for a prompt. The request itself goes on: when a registration is answered
// late, the 'pending' record makes the next call send the same pair again.
function within<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error('The server did not answer in time'), { code: 'REQUEST_TIMEOUT' })),
      REQUEST_LIMIT_MS
    );
  });
  return Promise.race([request, late]).finally(() => clearTimeout(timer));
}

// The enrollment of each alias that waits or runs. A second call for the same
// alias joins it: one of its own would replace the key the server has just stored.
const enrollments = new Map<string, Promise<void>>();

/**
 * Enrolls this device, or finishes an enrollment whose registration got no
 * answer. Call it at first setup, after 'enroll-again' and 'finish-enrollment',
 * and at launch while the record is 'pending'.
 * `getChallenge` is called only when a new key is made.
 */
export function enrollDevice(
  key: ApprovalKey,
  getChallenge: GetChallenge,
  register: Register
): Promise<void> {
  let enrollment = enrollments.get(key.alias);
  if (!enrollment) {
    enrollment = enroll(key, getChallenge, register).finally(() => {
      enrollments.delete(key.alias);
    });
    enrollments.set(key.alias, enrollment);
  }
  return enrollment;
}

async function enroll(key: ApprovalKey, getChallenge: GetChallenge, register: Register): Promise<void> {
  // In the queue: the steps that touch the key or show a prompt. A registration
  // without an answer comes first. The server may hold that key, so no new key
  // replaces it before the server has answered.
  const pending = await oneAtATime(async () => {
    const saved = await key.store.read();
    return saved?.state === 'pending' ? saved : createAndSign(key, getChallenge);
  });
  // Outside the queue: the request to the server, so that nothing else waits
  // for the network. The server verifies the signature with this key before it
  // stores the key. When this rejects, no answer arrived in time: the record
  // and the key stay, and the next call sends the same pair again.
  const answer = await within(register(pending.publicKey, pending.signature));
  // In the queue again: the answer changes the record, and a refusal the key.
  await oneAtATime(async () => {
    if (answer === 'refused') {
      // A deletion that fails rejects here. The record then stays 'pending',
      // so the next call asks the server again and deletes again.
      await deleteKeys(key.alias);
      await key.store.write(null);
      throw new Error('The server refused the key');
    }
    await key.store.write({ state: 'stored' });
  });
}

async function createAndSign(key: ApprovalKey, getChallenge: GetChallenge): Promise<Pending> {
  const sensor = await isSensorAvailable();
  // Android answers available:true for weak (Class 2) biometrics too, and
  // those cannot unlock a key. iOS leaves biometricStrength undefined.
  if (!sensor.available || sensor.biometricStrength === BiometricStrength.Weak) {
    throw new Error('Strong biometrics are not set up on this device');
  }
  // Asked for only now, so a device that cannot enroll uses no challenge, and
  // before the key is replaced, so a request that fails changes nothing.
  const challenge = await within(getChallenge());

  // The key under the alias is about to be replaced, so the record of the old
  // one goes first. approve() signs only while the record says 'stored'.
  await key.store.write(null);
  // No prompt is shown. Keep the public key: reading it back later can fail on iOS.
  const { publicKey } = await createKeysWithOptions({
    keyAlias: key.alias,
    keyType: 'ec256', // the default differs per platform, so name it
    biometricStrength: BiometricStrength.Strong, // iOS: a new face or finger invalidates the key, as on Android
  });

  try {
    // Prove that the app holds the key: sign the server's challenge.
    // This shows the biometric prompt once.
    const proof = await signWithOptions({
      keyAlias: key.alias,
      data: challenge,
      promptTitle: 'Confirm setup',
    });
    if (!proof.success || !proof.signature) {
      throw Object.assign(new Error('The new key was not confirmed'), { code: proof.errorCode });
    }
    const pending: Pending = { state: 'pending', publicKey, signature: proof.signature };
    // Saved before the request, so that a restart can send the same pair again.
    await key.store.write(pending);
    return pending;
  } catch (error) {
    // Nothing was sent, so the server does not know this key. The record goes
    // before the key, because a 'pending' record must not outlive its key, and
    // the write above may have been saved although it rejected. When the record
    // cannot be cleared, the key stays for the pair that may be saved.
    await key.store
      .write(null)
      .then(() => deleteKeys(key.alias))
      .catch(() => undefined);
    throw error;
  }
}

export type Approval =
  | { status: 'signed'; signature: string; challenge: string } // send both to the server
  | { status: 'cancelled' }
  | { status: 'enroll-again' } // no key the server stored, or the key is invalidated
  | { status: 'finish-enrollment' } // a registration has no answer yet
  | { status: 'failed'; reason: BiometricFailure };

/** `getChallenge` is called after the wait in the queue, right before the prompt. */
export function approve(
  key: ApprovalKey,
  getChallenge: GetChallenge,
  title: string
): Promise<Approval> {
  return oneAtATime(async () => {
    try {
      // Sign only with a key the server has answered 'stored' for.
      const enrollment = await key.store.read();
      if (enrollment?.state === 'pending') {
        return { status: 'finish-enrollment' };
      }
      if (!enrollment) {
        return { status: 'enroll-again' };
      }
      // Asked for after the wait, so the challenge has not expired in the queue.
      const challenge = await within(getChallenge());
      // Resolves with success:false on failure, including a cancelled prompt.
      const result = await signWithOptions({
        keyAlias: key.alias,
        data: challenge, // signed as UTF-8; the server verifies these exact bytes
        promptTitle: title, // never an empty string
      });
      if (result.success && result.signature) {
        return { status: 'signed', signature: result.signature, challenge };
      }
      const reason = biometricFailure(result.errorCode);
      if (reason === 'cancelled') {
        return { status: 'cancelled' };
      }
      if (
        result.errorCode === 'KEY_NOT_FOUND' ||
        result.errorCode === 'BIOMETRY_CURRENT_SET_CHANGED' // iOS: enrollment changed
      ) {
        return { status: 'enroll-again' };
      }
      // An invalidated key can also arrive here. Android reports it as
      // SIGNATURE_CREATION_FAILED, the code it uses for other signing failures
      // too. iOS sends BIOMETRY_CURRENT_SET_CHANGED only when the library has an
      // enrollment record for the key. See "When a key stops working".
      return { status: 'failed', reason };
    } catch (error) {
      return { status: 'failed', reason: biometricFailure(error) };
    }
  });
}
```

On `enroll-again`, make the user sign in with their primary credential before a new key is registered. Otherwise whoever just added a fingerprint gets the approval right back. On `finish-enrollment`, call `enrollDevice`: it sends the saved pair again and makes no new key.

The steps that touch a key or show a prompt run one after another, for every alias: each waits for the one before it. So an approval never signs while its key is being replaced, and two prompts are never open together. Put the other prompts of the app in the same queue, with `oneAtATime`. Requests to the server do not hold that queue up: the registration runs outside it, and every request has 20 seconds to answer. A call of `enrollDevice` while an enrollment of the same alias waits or runs joins that one, so a double tap makes one key and shows one prompt. Each alias has its own record, and each call asks the server for its challenge only when it is about to use it.

The sample keeps one record for each key in the app's own storage. Before the request it saves the public key and the signature as `pending`, and when the server answers `stored` it saves that. `approve` signs only while the record says `stored`: with a `pending` record it returns `finish-enrollment`, and with no record `enroll-again`. So a key that the server refused, or that a failed cleanup left behind, is never used.

When `register` rejects, or takes longer than those 20 seconds, the server's answer did not arrive, and the server may have stored the key. The key and the `pending` record stay. The next call of `enrollDevice`, in this run or after a restart, sends the same pair again and makes no new key until the server has answered. For that to work the registration has to be idempotent on the server: a pair it has already stored answers `stored`, and does not fail because the challenge was used. A pair that arrives after its challenge expired answers `refused`. The sample then deletes the key and the record, and setup can start again.

The signed challenge at enrollment proves that the app holds the private key it registers. It does not show where the key is kept or what unlocks it, because the library has no key attestation. Accept a key only in a session that the primary credential opened.

When several accounts can sign in on one device, put the account in the alias, and give each alias its own store. With one shared alias, the second account's setup replaces the first account's key.

Releases after 1.0.0 export `isKeyValid(alias)`, which tells an invalidated key from another signing failure without a prompt. Where it exists, call it before returning `failed`, and return `enroll-again` when it resolves `false`. A rejection from it means the state is unknown: keep the key and return `failed`. On every version, offer setup again when the failure repeats, because on iOS `isKeyValid` can resolve `true` for an invalidated key.

The signature format, a Node verifier, key options and what invalidates a key are in [references/keys-and-signing.md](references/keys-and-signing.md).

## Keep to the task

This guide names many risks, and most apps have a few of them. In a bug fix or a small change, fix what was asked and report the other risks you see. Who has to sign in again, and whether a passcode is accepted, are the user's decisions: propose them, don't slip them into the change.

## Where to read next

| Task | File |
|---|---|
| Install, Expo config plugin, bare setup, build errors, web, Jest mock, simulators, moving from `react-native-biometrics` | [references/setup.md](references/setup.md) |
| Handling a failure, the code tables, the `biometricFailure()` helper | [references/errors.md](references/errors.md) |
| `isSensorAvailable`, `simplePrompt`, `authenticateWithOptions`: options and results per platform | [references/prompts.md](references/prompts.md) |
| Creating keys, signing, verifying on a server, invalidated keys, prompt-free keys, aliases | [references/keys-and-signing.md](references/keys-and-signing.md) |
| Enrollment change events, device integrity, diagnostics, logging | [references/monitoring.md](references/monitoring.md) |

Human documentation: https://sbaiahmed1.github.io/react-native-biometrics/
