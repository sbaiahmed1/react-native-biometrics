import type { BiometricChangeEvent } from './NativeReactNativeBiometrics';
import ReactNativeBiometrics from './nativeModule';
import { type LogEntry, logger, LogLevel } from './logger';
// Biometric Change Detection API
import {
  DeviceEventEmitter,
  type EventSubscription,
  Platform,
} from 'react-native';
import { AuthType, BiometricStrength, type BiometryType } from './types';

/**
 * True in development builds. Bundlers and test setups that don't define
 * `__DEV__` count as release builds instead of throwing a ReferenceError.
 */
function isDev(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

/**
 * Runs a native call with the library's standard logging. Logging only
 * happens in development builds. In a release build this is just `call()`.
 */
function logged<T>(
  context: string,
  data: object | undefined,
  call: () => Promise<T>
): Promise<T> {
  if (!isDev()) {
    return call();
  }
  logger.debug(`${context} started`, context, data);
  return call()
    .then((result) => {
      logger.info(`${context} completed`, context, result);
      return result;
    })
    .catch((error) => {
      logger.error(`${context} failed`, context, error, data);
      throw error;
    });
}

function stripAuthType<T extends { authType?: unknown }>(
  result: T,
  returnAuthType?: boolean
): T {
  if (returnAuthType) {
    return result;
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { authType: _, ...cleanResult } = result;
  return cleanResult as T;
}

export function isSensorAvailable(options?: {
  biometricStrength?: BiometricStrength;
}): Promise<BiometricSensorInfo> {
  return logged('isSensorAvailable', options, () =>
    // iOS ignores biometricStrength, but every argument in the spec must still
    // be passed: a TurboModule locates the promise callbacks after the
    // arguments it actually received.
    ReactNativeBiometrics.isSensorAvailable(
      options?.biometricStrength || BiometricStrength.Strong
    )
  );
}

/**
 * Shows the authentication prompt with `promptMessage`.
 *
 * The promise resolves with `success: true`. It rejects when authentication
 * fails or the user cancels, and `error.code` holds the reason.
 */
export function simplePrompt(
  promptMessage: string,
  options?: { biometricStrength?: BiometricStrength }
): Promise<BiometricAuthResult> {
  const biometricStrength = options?.biometricStrength;
  return logged('simplePrompt', { promptMessage, biometricStrength }, () =>
    // iOS ignores biometricStrength; it is passed anyway (see isSensorAvailable).
    ReactNativeBiometrics.simplePrompt(promptMessage, biometricStrength)
  );
}

export { AuthType, BiometricStrength, BiometryTypes } from './types';
export type { BiometryType } from './types';

/**
 * Shows the authentication prompt with the given options.
 *
 * The promise resolves with `success: true`. It rejects when authentication
 * fails or the user cancels, and `error.code` holds the reason.
 */
export function authenticateWithOptions(
  options: BiometricAuthOptions
): Promise<BiometricAuthResult> {
  const { returnAuthType, ...nativeOptions } = options;

  return logged('authenticateWithOptions', undefined, () => {
    if (Platform.OS === 'android' && nativeOptions.biometricStrength) {
      return ReactNativeBiometrics.authenticateWithOptions(nativeOptions).then(
        (result) => stripAuthType(result, returnAuthType)
      );
    }

    // For iOS or Android without biometricStrength, remove biometricStrength from options
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { biometricStrength: _, ...cleanOptions } = nativeOptions;
    return ReactNativeBiometrics.authenticateWithOptions(cleanOptions).then(
      (result) => stripAuthType(result, returnAuthType)
    );
  });
}

export function createKeys(
  keyAlias?: string,
  keyType?: KeyType,
  biometricStrength?: BiometricStrength,
  allowDeviceCredentials?: boolean,
  failIfExists?: boolean
): Promise<KeyCreationResult> {
  return logged(
    'createKeys',
    {
      keyAlias,
      keyType,
      biometricStrength,
      allowDeviceCredentials,
      failIfExists,
    },
    () =>
      ReactNativeBiometrics.createKeys(
        keyAlias,
        keyType,
        biometricStrength,
        allowDeviceCredentials ?? false,
        failIfExists ?? false
      )
  );
}

/**
 * Lists the key types that {@link createKeys} can create on this device, and
 * how each key would be protected. It never prompts, and it does not check
 * that biometrics are enrolled: use {@link isSensorAvailable} for that.
 *
 * @example
 * const types = await getSupportedKeyTypes();
 * const ec = types.find((type) => type.keyType === 'ec256');
 * if (ec?.hardwareBacked) {
 *   await createKeysWithOptions({ keyType: 'ec256' });
 * }
 */
export function getSupportedKeyTypes(): Promise<SupportedKeyType[]> {
  return logged(
    'getSupportedKeyTypes',
    undefined,
    () =>
      ReactNativeBiometrics.getSupportedKeyTypes() as Promise<
        SupportedKeyType[]
      >
  );
}

/**
 * Creates a key pair using an options object, with control over whether the
 * key requires user authentication.
 *
 * With `requireAuthentication: false` the key can sign without any biometric
 * or device-credential prompt (see {@link sign}). The library has no function
 * that returns a private key. Android Keystore keys and iOS Secure Enclave
 * keys (EC keys on a device) cannot be exported from the hardware. Defaults
 * preserve the behavior of {@link createKeys}: keys are biometric-gated.
 *
 * @example
 * // Key usable without a biometric prompt
 * const { publicKey } = await createKeysWithOptions({
 *   keyAlias: 'server-auth-key',
 *   keyType: 'rsa2048',
 *   requireAuthentication: false,
 * });
 */
export function createKeysWithOptions(
  options: CreateKeysOptions = {}
): Promise<KeyCreationResult> {
  const {
    keyAlias,
    keyType,
    requireAuthentication = true,
    biometricStrength,
    allowDeviceCredentials = false,
    failIfExists = false,
    useStrongBox = true,
  } = options;

  if (
    isDev() &&
    !requireAuthentication &&
    (biometricStrength !== undefined || allowDeviceCredentials)
  ) {
    logger.debug(
      'biometricStrength and allowDeviceCredentials are ignored when requireAuthentication is false',
      'createKeysWithOptions'
    );
  }

  return logged(
    'createKeysWithOptions',
    {
      keyAlias,
      keyType,
      requireAuthentication,
      biometricStrength,
      allowDeviceCredentials,
      failIfExists,
      useStrongBox,
    },
    () =>
      ReactNativeBiometrics.createKeysWithOptions({
        keyAlias: keyAlias || undefined,
        keyType,
        requireAuthentication,
        biometricStrength: requireAuthentication
          ? biometricStrength
          : undefined,
        allowDeviceCredentials: requireAuthentication
          ? allowDeviceCredentials
          : false,
        failIfExists,
        useStrongBox,
      })
  );
}

export function deleteKeys(keyAlias?: string): Promise<KeyDeletionResult> {
  return logged('deleteKeys', { keyAlias }, () =>
    ReactNativeBiometrics.deleteKeys(keyAlias)
  );
}

/**
 * Tests the key under the alias: it makes a test signature and verifies it,
 * so a key that requires authentication shows a prompt. For a check without
 * a prompt, use {@link keyExists} or {@link isKeyValid}. The promise also
 * resolves when the test fails: the key passed only when `valid === true`.
 */
export function validateKeyIntegrity(
  keyAlias?: string
): Promise<KeyIntegrityResult> {
  return logged('validateKeyIntegrity', { keyAlias }, () =>
    ReactNativeBiometrics.validateKeyIntegrity(keyAlias)
  );
}

/**
 * Signs `data` with the key under the alias. Despite its name, it creates a
 * signature and does not verify one: {@link validateSignature} checks one. A
 * key that requires authentication shows a prompt, and a failure resolves
 * with `success: false` and an `errorCode`.
 */
export function verifyKeySignature(
  keyAlias: string = '',
  data: string,
  promptTitle?: string,
  promptSubtitle?: string,
  cancelButtonText?: string,
  returnAuthType?: boolean
): Promise<SignatureResult> {
  return logged(
    'verifyKeySignature',
    { keyAlias, dataLength: data.length },
    () =>
      ReactNativeBiometrics.verifyKeySignature(
        keyAlias || null,
        data,
        promptTitle,
        promptSubtitle,
        cancelButtonText
      ).then((result) => stripAuthType(result, returnAuthType))
  );
}

/**
 * Signs data with biometric authentication using advanced options.
 * This method provides more control over the authentication process,
 * including the ability to disable device credential fallback on Android.
 *
 * @param options - Signature options including keyAlias, data, prompt settings, and security options
 * @returns Promise with signature result. A failure, including a cancelled
 * prompt, resolves with `success: false` and an `errorCode`.
 *
 * @example
 * // Android: the prompt does not offer the PIN, pattern or password.
 * // iOS ignores disableDeviceFallback: allowDeviceCredentials, set when the
 * // key is created, decides whether the passcode can unlock the key.
 * const result = await signWithOptions({
 *   keyAlias: 'my_key',
 *   data: 'data to sign',
 *   promptTitle: 'Sign Transaction',
 *   disableDeviceFallback: true,
 * });
 */
export function signWithOptions(
  options: SignatureOptions
): Promise<SignatureResult> {
  const {
    keyAlias = '',
    data,
    inputEncoding = 'utf8',
    promptTitle,
    promptSubtitle,
    cancelButtonText,
    biometricStrength,
    disableDeviceFallback = false,
    returnAuthType,
  } = options;

  const resolvedKeyAlias = keyAlias || null;

  if (
    isDev() &&
    Platform.OS === 'android' &&
    biometricStrength === BiometricStrength.Weak
  ) {
    logger.warn(
      'biometricStrength "weak" has no effect when signing on Android: Keystore keys can only be unlocked by Class 3 (strong) biometrics or device credentials, so the prompt offers whatever the key was created with',
      'signWithOptions'
    );
  }

  return logged(
    'signWithOptions',
    {
      keyAlias,
      dataLength: data.length,
      inputEncoding,
      biometricStrength,
      disableDeviceFallback,
    },
    () => {
      const request: Promise<SignatureResult> =
        Platform.OS === 'android'
          ? // On Android, use the new method with options
            ReactNativeBiometrics.verifyKeySignatureWithOptions(
              resolvedKeyAlias,
              data,
              promptTitle,
              promptSubtitle,
              cancelButtonText,
              biometricStrength,
              disableDeviceFallback,
              inputEncoding
            )
          : // On iOS, use the standard method with inputEncoding
            ReactNativeBiometrics.verifyKeySignatureWithEncoding(
              resolvedKeyAlias,
              data,
              promptTitle,
              promptSubtitle,
              cancelButtonText,
              inputEncoding
            );
      return request.then((result) => stripAuthType(result, returnAuthType));
    }
  );
}

/**
 * Signs data without any biometric or device-credential prompt.
 *
 * Only works with keys created via
 * `createKeysWithOptions({ requireAuthentication: false })`. Calling it on a
 * biometric-gated key never shows a prompt — it resolves with
 * `{ success: false, errorCode: 'KEY_REQUIRES_AUTHENTICATION' }`; use
 * {@link signWithOptions} for those keys instead.
 *
 * @example
 * const result = await sign({
 *   keyAlias: 'server-auth-key',
 *   data: payload,
 *   // Optional; this is the default for an RSA key.
 *   algorithm: SignatureAlgorithm.SHA256withRSA,
 * });
 */
export function sign(options: SignOptions): Promise<SignatureResult> {
  const { keyAlias, data, inputEncoding = 'utf8', algorithm } = options;

  return logged(
    'sign',
    { keyAlias, dataLength: data.length, inputEncoding, algorithm },
    () =>
      ReactNativeBiometrics.signData({
        keyAlias: keyAlias || undefined,
        data,
        inputEncoding,
        algorithm,
      })
  );
}

/**
 * Checks `signature` against `data` on the device, with the public key of the
 * key stored under `keyAlias`. Pass the alias of the key. The check reads
 * `data` as UTF-8 text and uses SHA-256.
 */
export function validateSignature(
  keyAlias: string = '',
  data: string,
  signature: string
): Promise<SignatureValidationResult> {
  return logged(
    'validateSignature',
    {
      keyAlias,
      dataLength: data.length,
      signatureLength: signature.length,
    },
    () => ReactNativeBiometrics.validateSignature(keyAlias, data, signature)
  );
}

export function sha256(
  data: string,
  inputEncoding: 'utf8' | 'base64' = 'utf8'
): Promise<Sha256Result> {
  return logged('sha256', { dataLength: data.length, inputEncoding }, () =>
    ReactNativeBiometrics.sha256(data, inputEncoding)
  );
}

export function getKeyAttributes(
  keyAlias?: string
): Promise<KeyAttributesResult> {
  return logged('getKeyAttributes', { keyAlias }, () =>
    ReactNativeBiometrics.getKeyAttributes(keyAlias)
  );
}

/**
 * Checks whether a key exists for the given alias without triggering any
 * biometric prompt.
 */
export function keyExists(keyAlias?: string): Promise<boolean> {
  return logged('keyExists', { keyAlias }, () =>
    ReactNativeBiometrics.getKeyAttributes(keyAlias || undefined).then(
      (result) => result.exists
    )
  );
}

/**
 * Checks whether the key for the given alias can still be used for signing,
 * without triggering any biometric prompt.
 *
 * Resolves `true` for a usable key, including one that requires
 * authentication for every signature and has not been unlocked yet. Resolves
 * `false` when no key exists for the alias, or when the platform has
 * permanently invalidated it, for example after a biometric enrollment change.
 * Unlike {@link keyExists}, this detects a key whose alias survived the
 * invalidation, so the app can stop offering biometric sign-in and ask the
 * user to set it up again.
 *
 * Rejects when the state cannot be determined. The code is
 * `IS_KEY_VALID_ERROR` on Android. On iOS it is one of the codes that the
 * library gives a failed Keychain call, such as `UNKNOWN_ERROR`. The error
 * codes reference lists them under "iOS Keychain status codes". On iOS it
 * also rejects, for example with `BIOMETRY_LOCKOUT`, while the enrolled
 * biometrics cannot be read for a key bound to them. Retry later and do not
 * treat the key as invalid.
 *
 * The result only tells which UI to show: the key state can change before the
 * next call, so the signing call still has to handle errors. On iOS, a key
 * bound to the enrolled biometrics resolves `true` even after an enrollment
 * change when the library has no enrollment record for it. That can happen
 * for a key created while iOS could not report the enrolled biometrics, and
 * for a key left over from a previous install of the app: one created by an
 * earlier version of the library, or one whose record could not be saved to
 * the Keychain.
 *
 * @example
 * const usable = await isKeyValid('example-sign-in');
 * setSignInOption(usable ? 'offer-biometrics' : 'offer-setup');
 */
export function isKeyValid(keyAlias?: string): Promise<boolean> {
  return logged('isKeyValid', { keyAlias }, () =>
    ReactNativeBiometrics.isKeyValid(keyAlias || undefined)
  );
}

/**
 * Retrieves the public key for the given alias without triggering any
 * biometric prompt.
 *
 * Like the `publicKey` returned by {@link createKeys}, the result is
 * base64-encoded X.509 SubjectPublicKeyInfo DER on both platforms and for
 * both key types, so once base64-decoded it can be consumed directly by
 * standard tooling (e.g. `openssl pkey -pubin -inform DER`).
 *
 * Rejects with code `KEY_NOT_FOUND` if no key exists for the alias. On iOS,
 * a biometric-gated key may reject with `KEY_REQUIRES_AUTHENTICATION`
 * because the Keychain can refuse even a non-interactive lookup of an
 * auth-bound key — capture the `publicKey` from {@link createKeys} at
 * creation time for those keys (Android is unaffected).
 */
export function getPublicKey(keyAlias?: string): Promise<PublicKeyResult> {
  return logged('getPublicKey', { keyAlias }, () =>
    ReactNativeBiometrics.getPublicKey(keyAlias || undefined)
  );
}

// Key management configuration
export function configureKeyAlias(keyAlias: string): Promise<void> {
  return logged('configureKeyAlias', { keyAlias }, () =>
    ReactNativeBiometrics.configureKeyAlias(keyAlias)
  );
}

export function getDefaultKeyAlias(): Promise<string> {
  return logged('getDefaultKeyAlias', undefined, () =>
    ReactNativeBiometrics.getDefaultKeyAlias()
  );
}

/**
 * Returns the key stored under one alias: `customAlias`, or the default alias
 * when it is omitted. It does not list every key the app has.
 */
export function getAllKeys(customAlias?: string): Promise<GetAllKeysResult> {
  return logged('getAllKeys', { customAlias }, () =>
    ReactNativeBiometrics.getAllKeys(customAlias)
  );
}

// Debugging utilities
export function getDiagnosticInfo(): Promise<DiagnosticInfo> {
  return logged('getDiagnosticInfo', undefined, () =>
    ReactNativeBiometrics.getDiagnosticInfo()
  );
}

export function runBiometricTest(): Promise<BiometricTestResult> {
  return logged('runBiometricTest', undefined, () =>
    ReactNativeBiometrics.runBiometricTest()
  );
}

export function setDebugMode(enabled: boolean): Promise<void> {
  // Enable/disable centralized logging based on debug mode
  logger.setEnabled(enabled);
  logger.setLevel(enabled ? LogLevel.DEBUG : LogLevel.INFO);

  return logged('setDebugMode', { enabled }, () =>
    ReactNativeBiometrics.setDebugMode(enabled)
  );
}

export function getDeviceIntegrityStatus(): Promise<DeviceIntegrityResult> {
  return logged('getDeviceIntegrityStatus', undefined, () =>
    ReactNativeBiometrics.getDeviceIntegrityStatus()
  );
}

// Configuration types
export type BiometricConfig = {
  keyAlias?: string;
  keyPrefix?: string;
};

/**
 * Sets the default key alias when `config.keyAlias` is given, like
 * {@link configureKeyAlias}. It reads `keyAlias` only.
 */
export function configure(config: BiometricConfig): Promise<void> {
  const { keyAlias } = config;
  if (keyAlias) {
    return logged('configure', config, () => configureKeyAlias(keyAlias));
  }

  if (isDev()) {
    logger.info('configure completed (no key alias)', 'configure', config);
  }
  return Promise.resolve();
}

// Export types for TypeScript users
export type BiometricSensorInfo = {
  available: boolean;
  biometryType?: BiometryType;
  error?: string;
  errorCode?: string;
  /**
   * Android only, from isSensorAvailable(). Present when strong biometrics
   * could not be used and weak ones could. At run time the value is the string
   * 'weak', not `true`, so test it for truthiness.
   */
  fallbackUsed?: boolean;
  biometricStrength?: BiometricStrength;
  isDeviceSecure: boolean;
};

export type BiometricAuthOptions = {
  title?: string;
  subtitle?: string;
  description?: string;
  fallbackLabel?: string;
  cancelLabel?: string;
  disableDeviceFallback?: boolean;
  allowDeviceCredentials?: boolean;
  biometricStrength?: BiometricStrength;
  returnAuthType?: boolean;
};

/**
 * Result of {@link simplePrompt} and {@link authenticateWithOptions}.
 *
 * The promise resolves with `success: true`. It rejects when authentication
 * fails or the user cancels, and `error.code` holds the reason.
 */
export type BiometricAuthResult = {
  success: boolean;
  /** Not set: a failure rejects the promise. */
  error?: string;
  /** Not set: a failure rejects the promise, and `error.code` has the code. */
  errorCode?: string;
  /**
   * Android only, from authenticateWithOptions(). Present when strong
   * biometrics could not be used and weak ones could. At run time the value is
   * the string 'weak', not `true`, so test it for truthiness. simplePrompt()
   * never sets it, so its absence there says nothing about the biometric.
   */
  fallbackUsed?: boolean;
  /**
   * Android only, from authenticateWithOptions(): the biometric class that
   * could be used when the prompt was built. When no biometric could be used,
   * it is the string 'unavailable' at run time, which this type does not list.
   */
  biometricStrength?: BiometricStrength;
  authType?: AuthType;
};

export type KeyCreationResult = {
  /** Base64-encoded X.509 SubjectPublicKeyInfo DER. */
  publicKey: string;
};

/**
 * A key type that {@link createKeys} accepts.
 *
 * 'mldsa65' is ML-DSA-65 (FIPS 204), a post-quantum signature. It needs iOS 26
 * in an app built with Xcode 26 or later, or Android 17 on a device whose
 * Keystore supports it. Elsewhere createKeys rejects with
 * KEY_TYPE_NOT_SUPPORTED and keeps the existing key, so check
 * {@link getSupportedKeyTypes} first.
 */
export type KeyType = 'rsa2048' | 'ec256' | 'mldsa65';

/** One entry of {@link getSupportedKeyTypes}. */
export type SupportedKeyType = {
  keyType: KeyType;
  /**
   * Where a new key of this type is kept. iOS reports 'SecureEnclave', or
   * 'Software' for a key in the regular Keychain. Android reports 'StrongBox',
   * 'TEE' or 'Software', or 'Hardware' when Android 11 or earlier does not say
   * which hardware it is.
   *
   * On Android this is the level with the default `useStrongBox: true`.
   * StrongBox does not support 'mldsa65', so that type reports 'TEE' at best. A key
   * that StrongBox fails to create is kept outside it, so check an existing
   * key with {@link validateKeyIntegrity}.
   */
  securityLevel:
    | 'SecureEnclave'
    | 'StrongBox'
    | 'TEE'
    | 'Hardware'
    | 'Software';
  /** False only when `securityLevel` is 'Software'. */
  hardwareBacked: boolean;
};

/**
 * Options for {@link createKeysWithOptions}.
 */
export type CreateKeysOptions = {
  /** The key alias. Defaults to the configured alias. */
  keyAlias?: string;
  /** Defaults to 'ec256' on iOS and 'rsa2048' on Android. */
  keyType?: KeyType;
  /**
   * When true (default), using the private key requires user authentication —
   * the existing biometric-gated behavior. When false, the key is created
   * without any user-authentication requirement so {@link sign} works without
   * a prompt. The library has no function that returns a private key. Whether
   * the key is hardware-backed depends on the device and the key type, as for
   * a key that requires authentication. validateKeyIntegrity() reports it in
   * integrityChecks.hardwareBacked.
   */
  requireAuthentication?: boolean;
  /**
   * Has an effect on iOS only: with `BiometricStrength.Strong`, a later change
   * to the enrolled biometrics invalidates the key. Android does not use it
   * for keys. Ignored when requireAuthentication is false or
   * allowDeviceCredentials is true.
   */
  biometricStrength?: BiometricStrength;
  /** Ignored when requireAuthentication is false. */
  allowDeviceCredentials?: boolean;
  /** When true, rejects with KEY_ALREADY_EXISTS instead of replacing the key. */
  failIfExists?: boolean;
  /**
   * Android only; ignored on iOS. When true (default), the key is created in
   * StrongBox if the device has one. If StrongBox generation fails, the key is
   * created again without StrongBox. When false, StrongBox is skipped. Outside
   * StrongBox, the key is kept where the device's Keystore puts it, usually
   * the TEE.
   *
   * Leave this at the default unless StrongBox is known to misbehave on the
   * device, e.g. signing fails with KEY_USER_NOT_AUTHENTICATED right after a
   * successful prompt. A key outside StrongBox is still non-exportable, but
   * StrongBox offers stronger isolation, so opting out lowers the key's
   * protection. The setting applies at creation: recreate the key to change it.
   */
  useStrongBox?: boolean;
};

export type PublicKeyResult = {
  /** Base64-encoded X.509 SubjectPublicKeyInfo DER. */
  publicKey: string;
  /** 'rsa2048', 'ec256' or 'mldsa65' when the platform can determine it. */
  keyType?: string;
};

/** Result of {@link deleteKeys}, which resolves only with `success: true`. */
export type KeyDeletionResult = {
  success: boolean;
};

export type KeyIntegrityResult = {
  valid: boolean;
  keyExists: boolean;
  keyAttributes?: {
    algorithm: string;
    /** In bits. 0 for an ML-DSA-65 key, which has no size to choose. */
    keySize: number;
    creationDate?: string;
    securityLevel: string;
  };
  integrityChecks: {
    keyFormatValid: boolean;
    keyAccessible: boolean;
    signatureTestPassed: boolean;
    hardwareBacked: boolean;
    strongBoxBacked?: boolean;
  };
  error?: string;
};

export type SignatureResult = {
  success: boolean;
  signature?: string;
  error?: string;
  errorCode?: string;
  authType?: AuthType;
};

/**
 * Input encoding for signature data.
 * Use this enum to specify how the input data should be interpreted.
 */
export enum InputEncoding {
  /** Data is a UTF-8 string (default) */
  UTF8 = 'utf8',
  /** Data is binary, encoded as standard base64 */
  Base64 = 'base64',
}

/**
 * Signature algorithm for prompt-free signing via {@link sign}.
 *
 * Note: on Android, keys created before SHA-512 support was added (and keys
 * generated inside StrongBox) only permit SHA-256 — requesting a SHA-512
 * variant on such a key fails with UNSUPPORTED_ALGORITHM. On iOS the
 * algorithm is chosen per call and works with existing keys.
 */
export enum SignatureAlgorithm {
  SHA256withRSA = 'SHA256withRSA',
  SHA512withRSA = 'SHA512withRSA',
  SHA256withECDSA = 'SHA256withECDSA',
  SHA512withECDSA = 'SHA512withECDSA',
  /** The only algorithm of an 'mldsa65' key. It signs the data without a separate hash. */
  MLDSA65 = 'ML-DSA-65',
}

/**
 * Options for {@link sign} (prompt-free signing).
 */
export type SignOptions = {
  /** The key alias to use for signing. Defaults to the configured alias. */
  keyAlias?: string;
  /** The data to sign */
  data: string;
  /** Encoding of the input data. Defaults to InputEncoding.UTF8. */
  inputEncoding?: InputEncoding;
  /**
   * Signature algorithm. Defaults to the SHA-256 variant matching the key
   * type (SHA256withRSA for RSA keys, SHA256withECDSA for EC keys), and
   * ML-DSA-65 for 'mldsa65' keys. Must match the key type: requesting an RSA algorithm on an EC key (or vice
   * versa) fails with INVALID_ALGORITHM.
   */
  algorithm?: SignatureAlgorithm;
};

/**
 * Options for signing data with advanced security controls.
 */
export type SignatureOptions = {
  /** The key alias to use for signing. Defaults to the configured alias. */
  keyAlias?: string;
  /** The data to sign */
  data: string;
  /**
   * Encoding of the input data. Use InputEncoding enum.
   * - InputEncoding.UTF8 (default): Data is treated as a UTF-8 string
   * - InputEncoding.Base64: Data is decoded from standard base64 before signing
   *
   * Use InputEncoding.Base64 for binary data.
   * This avoids double-encoding when your challenge is already bytes.
   *
   * @example
   * // For a binary challenge held as standard base64
   * signWithOptions({
   *   data: base64Challenge,
   *   inputEncoding: InputEncoding.Base64
   * })
   */
  inputEncoding?: InputEncoding;
  /**
   * Title for the biometric prompt. On iOS it is the reason text of the
   * system prompt.
   */
  promptTitle?: string;
  /** Subtitle for the biometric prompt. Android only: iOS ignores it. */
  promptSubtitle?: string;
  /**
   * Text for the cancel button. Android ignores it when the prompt offers the
   * device credentials. An iOS device uses it only when promptTitle is set.
   */
  cancelButtonText?: string;
  /**
   * Biometric strength requirement (Android only).
   *
   * Has no effect on the signing prompt: Android Keystore keys can only be
   * unlocked by Class 3 (strong) biometrics or device credentials, and a
   * CryptoObject-bound prompt rejects Class 2 (weak) biometrics, so the
   * prompt offers the authenticators the key was created with. Camera-based
   * face unlock is Class 2 on most phones. To accept it, authenticate with
   * `authenticateWithOptions({ biometricStrength: BiometricStrength.Weak })`
   * first and sign with a key from
   * `createKeysWithOptions({ requireAuthentication: false })`.
   */
  biometricStrength?: BiometricStrength;
  /**
   * Android only. When true, the prompt for this signature does not offer the
   * device credentials (PIN/pattern/password). If biometrics are not available
   * and this is true, the call resolves with `success: false`.
   *
   * iOS ignores this option. On iOS, whether the passcode can unlock a key is
   * fixed when the key is created, by `allowDeviceCredentials`.
   */
  disableDeviceFallback?: boolean;
  /**
   * When true, includes authType in the result. On Android it reports the
   * method the user used. On iOS it reports the biometric type of the device,
   * not the method used.
   * See AuthType enum for possible values.
   */
  returnAuthType?: boolean;
};

export type SignatureValidationResult = {
  valid: boolean;
  error?: string;
};

export type Sha256Result = {
  hash: string;
  error?: string;
};

export type KeyAttributesResult = {
  exists: boolean;
  attributes?: {
    algorithm: string;
    /** In bits. 0 for an ML-DSA-65 key, which has no size to choose. */
    keySize: number;
    purposes: string[];
    digests: string[];
    padding: string[];
    creationDate?: string;
    securityLevel: string;
    hardwareBacked: boolean;
    userAuthenticationRequired: boolean;
  };
  error?: string;
};

export type GetAllKeysResult = {
  keys: Array<{
    alias: string;
    /** Base64-encoded X.509 SubjectPublicKeyInfo DER. */
    publicKey: string;
  }>;
};

export type DiagnosticInfo = {
  platform: string;
  osVersion: string;
  deviceModel: string;
  biometricCapabilities: string[];
  securityLevel: string;
  keyguardSecure: boolean;
  enrolledBiometrics: string[];
  lastError?: string;
};

export type BiometricTestResult = {
  success: boolean;
  results: {
    sensorAvailable: boolean;
    canAuthenticate: boolean;
    hardwareDetected: boolean;
    hasEnrolledBiometrics: boolean;
    secureHardware: boolean;
  };
  errors: string[];
  warnings: string[];
};

export type DeviceIntegrityResult = {
  isRooted?: boolean;
  isJailbroken?: boolean;
  isKeyguardSecure?: boolean;
  hasSecureHardware?: boolean;
  hasRuntimeHooks?: boolean;
  isDebuggerAttached?: boolean;
  runtimeHookDetails?: {
    fridaDetected: boolean;
    xposedDetected?: boolean;
  };
  isCompromised: boolean;
  riskLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
  error?: string;
};

// Export logging utilities
export {
  logger,
  LogLevel,
  type LogEntry,
  type LoggerConfig,
  enableLogging,
  setLogLevel,
  configureLogger,
} from './logger';

// Convenience function to get logs for debugging
export function getLogs(): LogEntry[] {
  return logger.getLogs();
}

// Convenience function to clear logs
export function clearLogs(): void {
  logger.clearLogs();
}

export type { BiometricChangeEvent };

/**
 * Subscribes to biometric change events.
 *
 * Subscribing alone delivers nothing. Call
 * {@link startBiometricChangeDetection} too.
 *
 * @param callback - Function to be called when biometric changes are detected
 * @returns EventSubscription that can be used to unsubscribe
 */
export function subscribeToBiometricChanges(
  callback: (event: BiometricChangeEvent) => void
): EventSubscription {
  if (isDev()) {
    logger.debug(
      'Subscribing to biometric changes',
      'subscribeToBiometricChanges'
    );
  }

  if (typeof ReactNativeBiometrics.onBiometricChange === 'function') {
    return ReactNativeBiometrics.onBiometricChange(callback);
  }

  // The native module is not linked (Expo Go, a stale build): nothing will
  // emit, but callers still get a subscription they can remove.
  return DeviceEventEmitter.addListener('onBiometricChange', callback);
}

/**
 * Unsubscribes from biometric change events.
 *
 * @param subscription - The EventSubscription returned from subscribeToBiometricChanges
 */
export function unsubscribeFromBiometricChanges(
  subscription: EventSubscription
): void {
  if (isDev()) {
    logger.debug(
      'Unsubscribing from biometric changes',
      'unsubscribeFromBiometricChanges'
    );
  }
  subscription.remove();
}

/**
 * Starts biometric change detection.
 * The library compares the current state with a state it holds in memory,
 * each time the app returns to the foreground. A change made while the app
 * was not running is not reported.
 *
 * @returns Promise that resolves when detection is started
 */
export function startBiometricChangeDetection(): Promise<void> {
  return logged('startBiometricChangeDetection', undefined, () =>
    ReactNativeBiometrics.startBiometricChangeDetection()
  );
}

/**
 * Stops biometric change detection.
 * This will stop monitoring for changes in biometric enrollment.
 *
 * @returns Promise that resolves when detection is stopped
 */
export function stopBiometricChangeDetection(): Promise<void> {
  return logged('stopBiometricChangeDetection', undefined, () =>
    ReactNativeBiometrics.stopBiometricChangeDetection()
  );
}
