import type { AnyJSON } from 'nitro-core';
import { Biometrics } from './Biometrics.nitro';
import { DeviceEventEmitter, type EventSubscription } from './host';
import type {
  BiometricAuthResult,
  BiometricSensorInfo,
  BiometricTestResult,
  DeviceIntegrityResult,
  DiagnosticInfo,
  GetAllKeysResult,
  KeyAttributesResult,
  KeyCreationResult,
  KeyDeletionResult,
  KeyIntegrityResult,
  PublicKeyResult,
  Sha256Result,
  SignatureResult,
  SignatureValidationResult,
  SupportedKeyType,
} from './index';
import type { NativeReply } from './NativeReply';

export type BiometricChangeEvent = {
  timestamp: number;
  changeType:
    | 'BIOMETRIC_ENABLED'
    | 'BIOMETRIC_DISABLED'
    | 'ENROLLMENT_CHANGED'
    | 'HARDWARE_UNAVAILABLE'
    | 'STATE_CHANGED';
  biometryType: string;
  available: boolean;
  enrolled: boolean;
};

export const NATIVE_MODULE_UNAVAILABLE = 'NATIVE_MODULE_UNAVAILABLE';

function errorWithCode(
  code: string,
  message: string,
  cause?: unknown
): Error & { code: string } {
  return Object.assign(new Error(message, { cause }), { code });
}

let biometrics: Biometrics | undefined;

// Created on the first call, so importing the library never throws in an app that was not rebuilt after installing it.
function native(): Biometrics {
  if (biometrics === undefined) {
    try {
      biometrics = new Biometrics();
    } catch (cause) {
      const message =
        'nitro-biometrics: the native module is not in this build. Rebuild the app with `nitro-ui ios` or `nitro-ui android`.';
      throw errorWithCode(NATIVE_MODULE_UNAVAILABLE, message, cause);
    }
  }
  return biometrics;
}

async function call<Result>(
  run: (module: Biometrics) => Promise<NativeReply>
): Promise<Result> {
  const { value, error } = await run(native());
  if (error !== undefined) throw errorWithCode(error.code, error.message);
  return value as Result;
}

// An object with optional fields is not an AnyJSON to TypeScript. Nitro sends it with JSON.stringify, which leaves out undefined fields.
const json = (options: object) => options as AnyJSON;

type Optional<Value> = Value | null | undefined;

const signWithPrompt = (
  keyAlias: Optional<string>,
  data: string,
  promptTitle?: Optional<string>,
  promptSubtitle?: Optional<string>,
  cancelButtonText?: Optional<string>,
  biometricStrength?: Optional<string>,
  disableDeviceFallback?: boolean,
  inputEncoding?: Optional<string>
) =>
  call<SignatureResult>((module) =>
    module.signWithPrompt(
      keyAlias ?? undefined,
      data,
      promptTitle ?? undefined,
      promptSubtitle ?? undefined,
      cancelButtonText ?? undefined,
      biometricStrength ?? undefined,
      disableDeviceFallback ?? false,
      inputEncoding ?? 'utf8'
    )
  );

/** The methods `index.tsx` calls. React Native's TurboModule has the same ones. */
export default {
  isSensorAvailable: (biometricStrength?: string) =>
    call<BiometricSensorInfo>((module) =>
      module.isSensorAvailable(biometricStrength)
    ),
  simplePrompt: (promptMessage: string, biometricStrength?: string) =>
    call<BiometricAuthResult>((module) =>
      module.simplePrompt(promptMessage, biometricStrength)
    ),
  authenticateWithOptions: (options: object) =>
    call<BiometricAuthResult>((module) =>
      module.authenticateWithOptions(json(options))
    ),

  createKeys: (
    keyAlias?: string,
    keyType?: string,
    biometricStrength?: string,
    allowDeviceCredentials?: boolean,
    failIfExists?: boolean
  ) =>
    call<KeyCreationResult>((module) =>
      module.createKeysWithOptions(
        json({
          keyAlias,
          keyType,
          biometricStrength,
          allowDeviceCredentials,
          failIfExists,
        })
      )
    ),
  getSupportedKeyTypes: () =>
    call<SupportedKeyType[]>((module) => module.getSupportedKeyTypes()),
  createKeysWithOptions: (options: object) =>
    call<KeyCreationResult>((module) =>
      module.createKeysWithOptions(json(options))
    ),
  getPublicKey: (keyAlias?: string) =>
    call<PublicKeyResult>((module) => module.getPublicKey(keyAlias)),
  deleteKeys: (keyAlias?: string) =>
    call<KeyDeletionResult>((module) => module.deleteKeys(keyAlias)),
  getAllKeys: (customAlias?: string) =>
    call<GetAllKeysResult>((module) => module.getAllKeys(customAlias)),
  isKeyValid: (keyAlias?: string) =>
    call<boolean>((module) => module.isKeyValid(keyAlias)),
  getKeyAttributes: (keyAlias?: string) =>
    call<KeyAttributesResult>((module) => module.getKeyAttributes(keyAlias)),
  validateKeyIntegrity: (keyAlias?: string) =>
    call<KeyIntegrityResult>((module) => module.validateKeyIntegrity(keyAlias)),
  configureKeyAlias: (keyAlias: string) =>
    call<void>((module) => module.configureKeyAlias(keyAlias)),
  getDefaultKeyAlias: () =>
    call<string>((module) => module.getDefaultKeyAlias()),

  signData: (options: object) =>
    call<SignatureResult>((module) => module.signData(json(options))),
  verifyKeySignature: signWithPrompt,
  verifyKeySignatureWithOptions: signWithPrompt,
  verifyKeySignatureWithEncoding: (
    keyAlias: Optional<string>,
    data: string,
    promptTitle?: string,
    promptSubtitle?: string,
    cancelButtonText?: string,
    inputEncoding?: string
  ) =>
    signWithPrompt(
      keyAlias,
      data,
      promptTitle,
      promptSubtitle,
      cancelButtonText,
      undefined,
      false,
      inputEncoding
    ),
  validateSignature: (keyAlias: string, data: string, signature: string) =>
    call<SignatureValidationResult>((module) =>
      module.validateSignature(keyAlias, data, signature)
    ),
  sha256: (data: string, inputEncoding: string) =>
    call<Sha256Result>((module) => module.sha256(data, inputEncoding)),

  getDiagnosticInfo: () =>
    call<DiagnosticInfo>((module) => module.getDiagnosticInfo()),
  runBiometricTest: () =>
    call<BiometricTestResult>((module) => module.runBiometricTest()),
  setDebugMode: (enabled: boolean) =>
    call<void>((module) => module.setDebugMode(enabled)),
  getDeviceIntegrityStatus: () =>
    call<DeviceIntegrityResult>((module) => module.getDeviceIntegrityStatus()),

  startBiometricChangeDetection: () =>
    call<void>((module) => module.startBiometricChangeDetection()),
  stopBiometricChangeDetection: () =>
    call<void>((module) => module.stopBiometricChangeDetection()),
  onBiometricChange: (
    listener: (event: BiometricChangeEvent) => void
  ): EventSubscription => {
    let module: Biometrics;
    try {
      module = native();
    } catch {
      // Without the native module nothing will emit, but the caller still gets a subscription it can remove.
      return DeviceEventEmitter.addListener('onBiometricChange', listener);
    }
    return module.addOnBiometricChangeListener((event) =>
      listener(event as BiometricChangeEvent)
    );
  },
};
