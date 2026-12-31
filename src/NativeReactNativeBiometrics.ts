import {
  TurboModuleRegistry,
  type CodegenTypes,
  type TurboModule,
} from 'react-native';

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

export interface Spec extends TurboModule {
  isSensorAvailable(biometricStrength?: 'weak' | 'strong'): Promise<{
    available: boolean;
    biometryType?:
      | 'Biometrics'
      | 'FaceID'
      | 'TouchID'
      | 'OpticID'
      | 'None'
      | 'Unknown';
    error?: string;
    isDeviceSecure: boolean;
  }>;
  simplePrompt(
    promptMessage: string,
    biometricStrength?: 'weak' | 'strong'
  ): Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
  }>;
  authenticateWithOptions(options: {
    title?: string;
    subtitle?: string;
    description?: string;
    fallbackLabel?: string;
    cancelLabel?: string;
    disableDeviceFallback?: boolean;
    allowDeviceCredentials?: boolean;
    biometricStrength?: 'weak' | 'strong';
  }): Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
    authType?: number;
  }>;
  createKeys(
    keyAlias?: string | null,
    keyType?: string | null,
    biometricStrength?: 'weak' | 'strong' | null,
    allowDeviceCredentials?: boolean,
    failIfExists?: boolean
  ): Promise<{
    publicKey: string;
  }>;
  createKeysWithOptions(options: {
    keyAlias?: string;
    keyType?: string;
    requireAuthentication?: boolean;
    biometricStrength?: 'weak' | 'strong';
    allowDeviceCredentials?: boolean;
    failIfExists?: boolean;
    useStrongBox?: boolean;
  }): Promise<{
    publicKey: string;
  }>;
  getPublicKey(keyAlias?: string | null): Promise<{
    publicKey: string;
    keyType?: string;
  }>;
  signData(options: {
    keyAlias?: string;
    data: string;
    inputEncoding?: 'utf8' | 'base64';
    algorithm?: string;
  }): Promise<{
    success: boolean;
    signature?: string;
    error?: string;
    errorCode?: string;
  }>;
  deleteKeys(keyAlias?: string | null): Promise<{
    success: boolean;
  }>;
  configureKeyAlias(keyAlias: string): Promise<void>;
  getAllKeys(customAlias?: string | null): Promise<{
    keys: Array<{
      alias: string;
      publicKey: string;
    }>;
  }>;
  // Key integrity validation methods
  validateKeyIntegrity(keyAlias?: string | null): Promise<{
    valid: boolean;
    keyExists: boolean;
    keyAttributes?: {
      algorithm: string;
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
  }>;
  verifyKeySignature(
    keyAlias: string | null,
    data: string,
    promptTitle?: string,
    promptSubtitle?: string,
    cancelButtonText?: string
  ): Promise<{
    success: boolean;
    signature?: string;
    error?: string;
    errorCode?: string;
    authType?: number;
  }>;
  verifyKeySignatureWithOptions(
    keyAlias: string | null,
    data: string,
    promptTitle?: string | null,
    promptSubtitle?: string | null,
    cancelButtonText?: string | null,
    biometricStrength?: 'weak' | 'strong' | null,
    disableDeviceFallback?: boolean,
    inputEncoding?: 'utf8' | 'base64' | null
  ): Promise<{
    success: boolean;
    signature?: string;
    error?: string;
    errorCode?: string;
    authType?: number;
  }>;
  verifyKeySignatureWithEncoding(
    keyAlias: string | null,
    data: string,
    promptTitle?: string | null,
    promptSubtitle?: string | null,
    cancelButtonText?: string | null,
    inputEncoding?: 'utf8' | 'base64' | null
  ): Promise<{
    success: boolean;
    signature?: string;
    error?: string;
    errorCode?: string;
    authType?: number;
  }>;
  validateSignature(
    keyAlias: string,
    data: string,
    signature: string
  ): Promise<{
    valid: boolean;
    error?: string;
  }>;
  sha256(
    data: string,
    inputEncoding?: 'utf8' | 'base64' | null
  ): Promise<{
    hash: string;
    error?: string;
  }>;
  getKeyAttributes(keyAlias?: string | null): Promise<{
    exists: boolean;
    attributes?: {
      algorithm: string;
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
  }>;
  // Resolves false for a missing or permanently invalidated key; never prompts.
  isKeyValid(keyAlias?: string | null): Promise<boolean>;
  getSupportedKeyTypes(): Promise<
    Array<{
      keyType: string;
      securityLevel: string;
      hardwareBacked: boolean;
    }>
  >;
  // Debugging utilities
  getDiagnosticInfo(): Promise<{
    platform: string;
    osVersion: string;
    deviceModel: string;
    biometricCapabilities: string[];
    securityLevel: string;
    keyguardSecure: boolean;
    enrolledBiometrics: string[];
    lastError?: string;
  }>;
  runBiometricTest(): Promise<{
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
  }>;
  setDebugMode(enabled: boolean): Promise<void>;
  getDefaultKeyAlias(): Promise<string>;
  getDeviceIntegrityStatus(): Promise<{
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
  }>;
  // Start biometric change detection
  startBiometricChangeDetection(): Promise<void>;
  // Stop biometric change detection
  stopBiometricChangeDetection(): Promise<void>;
  // Event emitter for biometric changes
  readonly onBiometricChange: CodegenTypes.EventEmitter<BiometricChangeEvent>;
}

// `get` rather than `getEnforcing`: a missing module (Expo Go) must not
// throw at import time. `./nativeModule` substitutes a stand-in that rejects
// every call with a clear error.
export default TurboModuleRegistry.get<Spec>('ReactNativeBiometrics');
