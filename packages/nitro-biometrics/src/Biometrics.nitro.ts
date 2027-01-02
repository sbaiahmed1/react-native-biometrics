import { type AnyJSON, Android, type HybridObject, iOS } from 'nitro-core';
import type { NativeReply } from './NativeReply';
import type { Subscription } from './Subscription';

export * from '#nitro/Biometrics';

/** Internal, called by `nativeModule.ts`. Options, results and events cross as JSON, like the core's untyped maps. */
@iOS({ language: 'swift', implementation: { className: 'HybridBiometrics' } })
@Android({
  language: 'kotlin',
  implementation: { className: 'HybridBiometrics' },
})
export declare class Biometrics extends HybridObject {
  public constructor();

  isSensorAvailable(biometricStrength?: string): Promise<NativeReply>;
  simplePrompt(
    promptMessage: string,
    biometricStrength?: string
  ): Promise<NativeReply>;
  authenticateWithOptions(options: AnyJSON): Promise<NativeReply>;

  getSupportedKeyTypes(): Promise<NativeReply>;
  createKeysWithOptions(options: AnyJSON): Promise<NativeReply>;
  getPublicKey(keyAlias?: string): Promise<NativeReply>;
  deleteKeys(keyAlias?: string): Promise<NativeReply>;
  getAllKeys(customAlias?: string): Promise<NativeReply>;
  isKeyValid(keyAlias?: string): Promise<NativeReply>;
  getKeyAttributes(keyAlias?: string): Promise<NativeReply>;
  validateKeyIntegrity(keyAlias?: string): Promise<NativeReply>;
  configureKeyAlias(keyAlias: string): Promise<NativeReply>;
  getDefaultKeyAlias(): Promise<NativeReply>;

  signData(options: AnyJSON): Promise<NativeReply>;
  signWithPrompt(
    keyAlias: string | undefined,
    data: string,
    promptTitle: string | undefined,
    promptSubtitle: string | undefined,
    cancelButtonText: string | undefined,
    biometricStrength: string | undefined,
    disableDeviceFallback: boolean,
    inputEncoding: string
  ): Promise<NativeReply>;
  validateSignature(
    keyAlias: string,
    data: string,
    signature: string
  ): Promise<NativeReply>;
  sha256(data: string, inputEncoding: string): Promise<NativeReply>;

  getDiagnosticInfo(): Promise<NativeReply>;
  runBiometricTest(): Promise<NativeReply>;
  setDebugMode(enabled: boolean): Promise<NativeReply>;
  getDeviceIntegrityStatus(): Promise<NativeReply>;

  startBiometricChangeDetection(): Promise<NativeReply>;
  stopBiometricChangeDetection(): Promise<NativeReply>;
  addOnBiometricChangeListener(
    listener: (event: AnyJSON) => void
  ): Subscription;
}
