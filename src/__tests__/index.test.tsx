import { Platform } from 'react-native';
import * as Biometrics from '../index';
import { logger } from '../logger';

// Mock data constants
const MOCK_RESPONSES = {
  sensorAvailable: {
    available: true,
    biometryType: 'FaceID' as const,
    isDeviceSecure: true,
  },
  sensorUnavailable: {
    available: false,
    error: 'No sensor',
    isDeviceSecure: true,
  },
  authSuccess: { success: true },
  authFailure: { success: false, error: 'Failed', errorCode: 'AUTH_ERR' },
  keyCreation: { publicKey: 'mockPublicKey' },
  keyDeletion: { success: true },
  defaultAlias: 'defaultAlias',
  allKeys: { keys: [{ alias: 'alias1', publicKey: 'key1' }] },
  diagnosticInfo: {
    platform: 'ios',
    osVersion: '1.0',
    deviceModel: 'mock',
    biometricCapabilities: [],
    securityLevel: 'high',
    keyguardSecure: true,
    enrolledBiometrics: [],
  },
  biometricTest: {
    success: true,
    results: {
      sensorAvailable: true,
      canAuthenticate: true,
      hardwareDetected: true,
      hasEnrolledBiometrics: true,
      secureHardware: true,
    },
    errors: [],
    warnings: [],
  },
  deviceIntegritySecure: {
    isRooted: false,
    isJailbroken: false,
    isKeyguardSecure: true,
    hasSecureHardware: true,
    isCompromised: false,
    riskLevel: 'low',
  },
  deviceIntegrityCompromised: {
    isRooted: true,
    isJailbroken: false,
    isKeyguardSecure: false,
    hasSecureHardware: false,
    isCompromised: true,
    riskLevel: 'high',
  },
  deviceIntegrityiOS: {
    isRooted: undefined,
    isJailbroken: false,
    isKeyguardSecure: undefined,
    hasSecureHardware: undefined,
    isCompromised: false,
    riskLevel: 'low',
  },
  deviceIntegrityAndroid: {
    isRooted: false,
    isJailbroken: undefined,
    isKeyguardSecure: true,
    hasSecureHardware: true,
    isCompromised: false,
    riskLevel: 'low',
  },
  deviceIntegrityHooked: {
    isRooted: false,
    isKeyguardSecure: true,
    hasSecureHardware: true,
    hasRuntimeHooks: true,
    isDebuggerAttached: false,
    runtimeHookDetails: {
      fridaDetected: true,
      xposedDetected: false,
    },
    isCompromised: true,
    riskLevel: 'HIGH',
  },
};

// Default mock implementation
jest.mock('../NativeReactNativeBiometrics', () => ({
  isSensorAvailable: jest.fn(() =>
    Promise.resolve({
      available: true,
      biometryType: 'FaceID',
      isDeviceSecure: true,
    })
  ),
  simplePrompt: jest.fn(() => Promise.resolve(true)),
  authenticateWithOptions: jest.fn(() =>
    Promise.resolve({ success: true, authType: 3 })
  ),
  createKeys: jest.fn(() => Promise.resolve({ publicKey: 'mockPublicKey' })),
  deleteKeys: jest.fn(() => Promise.resolve({ success: true })),
  configureKeyAlias: jest.fn(() => Promise.resolve()),
  getDefaultKeyAlias: jest.fn(() => Promise.resolve('defaultAlias')),
  getAllKeys: jest.fn(() =>
    Promise.resolve({ keys: [{ alias: 'alias1', publicKey: 'key1' }] })
  ),
  getDiagnosticInfo: jest.fn(() =>
    Promise.resolve({
      platform: 'ios',
      osVersion: '1.0',
      deviceModel: 'mock',
      biometricCapabilities: [],
      securityLevel: 'high',
      keyguardSecure: true,
      enrolledBiometrics: [],
    })
  ),
  runBiometricTest: jest.fn(() =>
    Promise.resolve({
      success: true,
      results: {
        sensorAvailable: true,
        canAuthenticate: true,
        hardwareDetected: true,
        hasEnrolledBiometrics: true,
        secureHardware: true,
      },
      errors: [],
      warnings: [],
    })
  ),
  setDebugMode: jest.fn(() => Promise.resolve()),
  getDeviceIntegrityStatus: jest.fn(() =>
    Promise.resolve(MOCK_RESPONSES.deviceIntegritySecure)
  ),
  verifyKeySignatureWithOptions: jest.fn(() =>
    Promise.resolve({ success: true, signature: 'mockSig', authType: 3 })
  ),
  verifyKeySignatureWithEncoding: jest.fn(() =>
    Promise.resolve({ success: true, signature: 'mockSig', authType: 3 })
  ),
  getKeyAttributes: jest.fn(() => Promise.resolve({ exists: true })),
  createKeysWithOptions: jest.fn(() =>
    Promise.resolve({ publicKey: 'mockPublicKey' })
  ),
  getPublicKey: jest.fn(() =>
    Promise.resolve({ publicKey: 'mockSpkiKey', keyType: 'rsa2048' })
  ),
  isKeyValid: jest.fn(() => Promise.resolve(true)),
  getSupportedKeyTypes: jest.fn(() => Promise.resolve([])),
  signData: jest.fn(() =>
    Promise.resolve({ success: true, signature: 'mockSig' })
  ),
}));

// Helper function to create custom mocks for error scenarios
const createMockNative = (overrides = {}) => ({
  isSensorAvailable: jest.fn(() =>
    Promise.resolve(MOCK_RESPONSES.sensorAvailable)
  ),
  simplePrompt: jest.fn(() => Promise.resolve(true)),
  authenticateWithOptions: jest.fn(() =>
    Promise.resolve({ ...MOCK_RESPONSES.authSuccess, authType: 3 })
  ),
  createKeys: jest.fn(() => Promise.resolve(MOCK_RESPONSES.keyCreation)),
  deleteKeys: jest.fn(() => Promise.resolve(MOCK_RESPONSES.keyDeletion)),
  configureKeyAlias: jest.fn(() => Promise.resolve()),
  getDefaultKeyAlias: jest.fn(() =>
    Promise.resolve(MOCK_RESPONSES.defaultAlias)
  ),
  getAllKeys: jest.fn(() => Promise.resolve(MOCK_RESPONSES.allKeys)),
  getDiagnosticInfo: jest.fn(() =>
    Promise.resolve(MOCK_RESPONSES.diagnosticInfo)
  ),
  runBiometricTest: jest.fn(() =>
    Promise.resolve(MOCK_RESPONSES.biometricTest)
  ),
  setDebugMode: jest.fn(() => Promise.resolve()),
  getDeviceIntegrityStatus: jest.fn(() =>
    Promise.resolve({
      isRooted: false,
      isJailbroken: false,
      isKeyguardSecure: true,
      hasSecureHardware: true,
      isCompromised: false,
      riskLevel: 'low',
    })
  ),
  verifyKeySignatureWithOptions: jest.fn(() =>
    Promise.resolve({ success: true, signature: 'mockSig', authType: 3 })
  ),
  verifyKeySignatureWithEncoding: jest.fn(() =>
    Promise.resolve({ success: true, signature: 'mockSig', authType: 3 })
  ),
  getKeyAttributes: jest.fn(() => Promise.resolve({ exists: true })),
  createKeysWithOptions: jest.fn(() =>
    Promise.resolve({ publicKey: 'mockPublicKey' })
  ),
  getPublicKey: jest.fn(() =>
    Promise.resolve({ publicKey: 'mockSpkiKey', keyType: 'rsa2048' })
  ),
  isKeyValid: jest.fn(() => Promise.resolve(true)),
  getSupportedKeyTypes: jest.fn(() => Promise.resolve([])),
  signData: jest.fn(() =>
    Promise.resolve({ success: true, signature: 'mockSig' })
  ),
  ...overrides,
});

describe('ReactNativeBiometrics', () => {
  describe('Sensor Detection', () => {
    it('should detect available biometric sensor', async () => {
      const result = await Biometrics.isSensorAvailable();
      expect(result).toEqual(MOCK_RESPONSES.sensorAvailable);
    });

    it('should export BiometryTypes matching react-native-biometrics', async () => {
      expect(Biometrics.BiometryTypes).toEqual({
        Biometrics: 'Biometrics',
        FaceID: 'FaceID',
        TouchID: 'TouchID',
        OpticID: 'OpticID',
        None: 'None',
        Unknown: 'Unknown',
      });

      const { biometryType } = await Biometrics.isSensorAvailable();
      const expected: Biometrics.BiometryType = Biometrics.BiometryTypes.FaceID;
      expect(biometryType).toBe(expected);
    });
  });

  // A TurboModule locates the promise callbacks after the arguments it
  // actually received, so a call with fewer arguments than the spec declares
  // crashes on iOS. Arguments a platform ignores must still be passed.
  describe('native call arity', () => {
    const NativeBiometrics: any = jest.requireMock(
      '../NativeReactNativeBiometrics'
    );
    const originalOS = Platform.OS;

    afterEach(() => {
      Platform.OS = originalOS;
    });

    it.each(['ios', 'android'] as const)(
      'passes every spec argument on %s',
      async (os) => {
        Platform.OS = os;

        await Biometrics.isSensorAvailable();
        expect(NativeBiometrics.isSensorAvailable.mock.lastCall).toHaveLength(
          1
        );

        await Biometrics.simplePrompt('Authenticate');
        expect(NativeBiometrics.simplePrompt.mock.lastCall).toHaveLength(2);
      }
    );
  });

  describe('Authentication', () => {
    it('should authenticate with simple prompt', async () => {
      const result = await Biometrics.simplePrompt('Authenticate');
      expect(result).toBe(true);
    });

    it('should authenticate with different prompt message', async () => {
      const result = await Biometrics.simplePrompt(
        'Please authenticate to continue'
      );
      expect(result).toBe(true);
    });

    it('should authenticate with custom options', async () => {
      const options = { title: 'Test Authentication' };
      const result = await Biometrics.authenticateWithOptions(options);
      expect(result).toEqual(MOCK_RESPONSES.authSuccess);
    });

    it('should authenticate with all options', async () => {
      const options = {
        title: 'Test Authentication',
        subtitle: 'Please verify',
        description: 'Use your biometric',
        fallbackLabel: 'Use PIN',
      };
      const result = await Biometrics.authenticateWithOptions(options);
      expect(result).toEqual(MOCK_RESPONSES.authSuccess);
    });
  });

  describe('Key Management', () => {
    it('should create biometric keys with alias', async () => {
      const result = await Biometrics.createKeys('testAlias');
      expect(result).toEqual(MOCK_RESPONSES.keyCreation);
    });

    it('should create biometric keys without alias', async () => {
      const result = await Biometrics.createKeys();
      expect(result).toEqual(MOCK_RESPONSES.keyCreation);
    });

    it('should delete biometric keys', async () => {
      const result = await Biometrics.deleteKeys('testAlias');
      expect(result).toEqual(MOCK_RESPONSES.keyDeletion);
    });

    it('should delete biometric keys without alias', async () => {
      const result = await Biometrics.deleteKeys();
      expect(result).toEqual(MOCK_RESPONSES.keyDeletion);
    });

    it('should configure key alias', async () => {
      await expect(
        Biometrics.configureKeyAlias('customAlias')
      ).resolves.toBeUndefined();
    });

    it('should retrieve default key alias', async () => {
      const result = await Biometrics.getDefaultKeyAlias();
      expect(result).toBe(MOCK_RESPONSES.defaultAlias);
    });

    it('should retrieve all stored keys', async () => {
      const result = await Biometrics.getAllKeys();
      expect(result).toEqual(MOCK_RESPONSES.allKeys);
    });

    it('should validate key integrity', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          validateKeyIntegrity: jest.fn(() =>
            Promise.resolve({
              valid: true,
              keyExists: true,
              integrityChecks: { signatureValid: true, keyNotTampered: true },
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.validateKeyIntegrity('testAlias');
      expect(result.valid).toBe(true);
      expect(result.keyExists).toBe(true);
    });

    it('should validate key integrity without alias', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          validateKeyIntegrity: jest.fn(() =>
            Promise.resolve({
              valid: true,
              keyExists: true,
              integrityChecks: { signatureValid: true, keyNotTampered: true },
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.validateKeyIntegrity();
      expect(result.valid).toBe(true);
    });

    it('should verify key signature', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          verifyKeySignature: jest.fn(() =>
            Promise.resolve({
              success: true,
              signature: 'mockSignature123',
              authType: 3,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.verifyKeySignature(
        'testAlias',
        'testData'
      );
      expect(result.success).toBe(true);
      expect(result.signature).toBe('mockSignature123');
    });

    it('should verify key signature with default alias', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          verifyKeySignature: jest.fn(() =>
            Promise.resolve({
              success: true,
              signature: 'mockSignature123',
              authType: 3,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.verifyKeySignature('', 'testData');
      expect(result.success).toBe(true);
    });

    it('should validate signature', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          validateSignature: jest.fn(() =>
            Promise.resolve({
              valid: true,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.validateSignature(
        'testAlias',
        'testData',
        'testSignature'
      );
      expect(result.valid).toBe(true);
    });

    it('should validate signature with default alias', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          validateSignature: jest.fn(() =>
            Promise.resolve({
              valid: false,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.validateSignature(
        '',
        'testData',
        'invalidSignature'
      );
      expect(result.valid).toBe(false);
    });

    it('should get key attributes', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getKeyAttributes: jest.fn(() =>
            Promise.resolve({
              exists: true,
              attributes: {
                keySize: 256,
                algorithm: 'EC',
                secureHardware: true,
              },
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getKeyAttributes('testAlias');
      expect(result.exists).toBe(true);
      expect(result.attributes?.keySize).toBe(256);
    });

    it('should get key attributes without alias', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getKeyAttributes: jest.fn(() =>
            Promise.resolve({
              exists: false,
              attributes: null,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getKeyAttributes();
      expect(result.exists).toBe(false);
    });
  });

  describe('Diagnostics and Testing', () => {
    it('should provide diagnostic information', async () => {
      const result = await Biometrics.getDiagnosticInfo();
      expect(result).toEqual(MOCK_RESPONSES.diagnosticInfo);
      expect(result.platform).toBe('ios');
    });

    it('should run comprehensive biometric test', async () => {
      const result = await Biometrics.runBiometricTest();
      expect(result).toEqual(MOCK_RESPONSES.biometricTest);
      expect(result.success).toBe(true);
    });

    it('should enable debug mode', async () => {
      await expect(Biometrics.setDebugMode(true)).resolves.toBeUndefined();
    });

    it('should disable debug mode', async () => {
      await expect(Biometrics.setDebugMode(false)).resolves.toBeUndefined();
    });

    it('should handle diagnostic errors gracefully', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDiagnosticInfo: jest.fn(() =>
            Promise.reject(new Error('Diagnostic unavailable'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.getDiagnosticInfo()).rejects.toThrow(
        'Diagnostic unavailable'
      );
    });

    it('should handle biometric test failures', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          runBiometricTest: jest.fn(() =>
            Promise.resolve({
              success: false,
              results: null,
              errors: ['Hardware not available'],
              warnings: ['Biometrics not enrolled'],
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.runBiometricTest();
      expect(result.success).toBe(false);
      expect(result.errors).toContain('Hardware not available');
    });
  });

  describe('Error Handling', () => {
    it('should handle sensor unavailable scenario', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          isSensorAvailable: jest.fn(() =>
            Promise.resolve(MOCK_RESPONSES.sensorUnavailable)
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.isSensorAvailable();
      expect(result).toEqual(MOCK_RESPONSES.sensorUnavailable);
    });

    it('should handle authentication failure gracefully', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          authenticateWithOptions: jest.fn(() =>
            Promise.resolve(MOCK_RESPONSES.authFailure)
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.authenticateWithOptions({
        title: 'Test Failure',
      });
      expect(result).toEqual(MOCK_RESPONSES.authFailure);
    });

    it('should handle sensor detection errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          isSensorAvailable: jest.fn(() =>
            Promise.reject(new Error('Sensor unavailable'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.isSensorAvailable()).rejects.toThrow(
        'Sensor unavailable'
      );
    });

    it('should handle authentication errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          simplePrompt: jest.fn(() =>
            Promise.reject(new Error('Authentication failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(
        BiometricsModule.simplePrompt('Authenticate')
      ).rejects.toThrow('Authentication failed');
    });

    it('should handle key creation errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          createKeys: jest.fn(() =>
            Promise.reject(new Error('Key creation failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.createKeys('testAlias')).rejects.toThrow(
        'Key creation failed'
      );
    });

    it('should handle key deletion errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          deleteKeys: jest.fn(() =>
            Promise.reject(new Error('Key deletion failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.deleteKeys('testAlias')).rejects.toThrow(
        'Key deletion failed'
      );
    });

    it('should handle key integrity validation errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          validateKeyIntegrity: jest.fn(() =>
            Promise.reject(new Error('Integrity check failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(
        BiometricsModule.validateKeyIntegrity('testAlias')
      ).rejects.toThrow('Integrity check failed');
    });

    it('should handle signature verification errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          verifyKeySignature: jest.fn(() =>
            Promise.reject(new Error('Signature verification failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(
        BiometricsModule.verifyKeySignature('testAlias', 'testData')
      ).rejects.toThrow('Signature verification failed');
    });

    it('should verify key signature with additional prompt parameters', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          verifyKeySignature: jest.fn(() =>
            Promise.resolve({
              success: true,
              signature: 'mockSignatureWithParams123',
              authType: 3,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.verifyKeySignature(
        'testAlias',
        'testData',
        'Custom Title',
        'Custom Subtitle',
        'Custom Cancel'
      );
      expect(result.success).toBe(true);
      expect(result.signature).toBe('mockSignatureWithParams123');
    });

    it('should handle signature validation errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          validateSignature: jest.fn(() =>
            Promise.reject(new Error('Signature validation failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(
        BiometricsModule.validateSignature(
          'testAlias',
          'testData',
          'testSignature'
        )
      ).rejects.toThrow('Signature validation failed');
    });

    it('should handle key attributes retrieval errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getKeyAttributes: jest.fn(() =>
            Promise.reject(new Error('Key attributes unavailable'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(
        BiometricsModule.getKeyAttributes('testAlias')
      ).rejects.toThrow('Key attributes unavailable');
    });

    it('should handle configuration errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          configureKeyAlias: jest.fn(() =>
            Promise.reject(new Error('Configuration failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(
        BiometricsModule.configure({ keyAlias: 'testAlias' })
      ).rejects.toThrow('Configuration failed');
    });

    it('should handle authenticateWithOptions error', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          authenticateWithOptions: jest.fn(() =>
            Promise.reject(new Error('Authentication failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(
        BiometricsModule.authenticateWithOptions({})
      ).rejects.toThrow('Authentication failed');
    });

    it('should handle getDefaultKeyAlias error', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDefaultKeyAlias: jest.fn(() =>
            Promise.reject(new Error('Failed to get default key alias'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.getDefaultKeyAlias()).rejects.toThrow(
        'Failed to get default key alias'
      );
    });

    it('should handle getAllKeys error', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getAllKeys: jest.fn(() =>
            Promise.reject(new Error('Failed to get all keys'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.getAllKeys()).rejects.toThrow(
        'Failed to get all keys'
      );
    });

    it('should handle setDebugMode error with proper logging', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          setDebugMode: jest.fn(() =>
            Promise.reject(new Error('Failed to set debug mode'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.setDebugMode(false)).rejects.toThrow(
        'Failed to set debug mode'
      );
    });

    it('should handle setDebugMode error when enabling debug mode', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          setDebugMode: jest.fn(() =>
            Promise.reject(new Error('Native setDebugMode failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.setDebugMode(true)).rejects.toThrow(
        'Native setDebugMode failed'
      );
    });
  });

  describe('Configuration', () => {
    it('should resolve configuration with empty options', async () => {
      await expect(Biometrics.configure({})).resolves.toBeUndefined();
    });

    it('should configure key alias when provided', async () => {
      jest.resetModules();
      const mockConfigureKeyAlias = jest.fn(() => Promise.resolve());
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          configureKeyAlias: mockConfigureKeyAlias,
        })
      );
      const BiometricsModule = await import('../index');
      await BiometricsModule.configure({ keyAlias: 'customTestAlias' });
      expect(mockConfigureKeyAlias).toHaveBeenCalledWith('customTestAlias');
    });
  });

  // Logging utility tests
  describe('Logging Utilities', () => {
    it('should get logs using getLogs function', () => {
      const logs = Biometrics.getLogs();
      expect(Array.isArray(logs)).toBe(true);
    });

    it('should clear logs using clearLogs function', () => {
      Biometrics.clearLogs();
      const logs = Biometrics.getLogs();
      expect(logs.length).toBe(0);
    });
  });

  describe('Logging in development and release builds', () => {
    const NativeBiometrics: any = jest.requireMock(
      '../NativeReactNativeBiometrics'
    );
    const globals = globalThis as { __DEV__?: boolean };
    const originalDev = globals.__DEV__;

    beforeEach(() => {
      Biometrics.configureLogger({
        enabled: true,
        level: Biometrics.LogLevel.DEBUG,
      });
      Biometrics.clearLogs();
      for (const method of ['debug', 'info', 'error'] as const) {
        jest.spyOn(console, method).mockImplementation(() => {});
      }
    });

    afterEach(() => {
      globals.__DEV__ = originalDev;
      Biometrics.configureLogger({
        enabled: false,
        level: Biometrics.LogLevel.INFO,
      });
      Biometrics.clearLogs();
      jest.restoreAllMocks();
    });

    it('logs start and completion under the function name in development', async () => {
      await Biometrics.deleteKeys('alias1');

      const logs = Biometrics.getLogs();
      expect(logs.map((entry) => [entry.level, entry.context])).toEqual([
        [Biometrics.LogLevel.DEBUG, 'deleteKeys'],
        [Biometrics.LogLevel.INFO, 'deleteKeys'],
      ]);
      expect(logs[0]?.data).toEqual({ keyAlias: 'alias1' });
    });

    it('does not log anything in release builds, even failures', async () => {
      globals.__DEV__ = false;

      await Biometrics.deleteKeys('alias1');
      NativeBiometrics.deleteKeys.mockImplementationOnce(() =>
        Promise.reject(new Error('Native delete failed'))
      );
      await expect(Biometrics.deleteKeys('alias1')).rejects.toThrow(
        'Native delete failed'
      );

      expect(Biometrics.getLogs()).toEqual([]);
    });

    it('logs failures with their call data in development', async () => {
      NativeBiometrics.deleteKeys.mockImplementationOnce(() =>
        Promise.reject(new Error('Native delete failed'))
      );
      await expect(Biometrics.deleteKeys('alias1')).rejects.toThrow(
        'Native delete failed'
      );

      expect(Biometrics.getLogs().at(-1)).toMatchObject({
        level: Biometrics.LogLevel.ERROR,
        context: 'deleteKeys',
        data: { keyAlias: 'alias1' },
      });
    });

    it('loads and runs with __DEV__ undefined, treating it as a release build', async () => {
      // react-native itself needs __DEV__ to load, so reuse the instance that
      // is already loaded and load only the library fresh without it.
      const reactNative = jest.requireActual('react-native');
      delete globals.__DEV__;
      jest.resetModules();
      jest.doMock('react-native', () => reactNative);
      try {
        const lib = await import('../index');
        lib.configureLogger({ enabled: true, level: lib.LogLevel.DEBUG });
        // Use the native event emitter path: React Native's own
        // DeviceEventEmitter fallback also needs __DEV__.
        jest.requireMock<any>(
          '../NativeReactNativeBiometrics'
        ).onBiometricChange = jest.fn(() => ({ remove: jest.fn() }));

        // Every __DEV__ check in the library, none of which may throw.
        await expect(lib.deleteKeys('alias1')).resolves.toBeDefined();
        await expect(
          lib.createKeysWithOptions({
            requireAuthentication: false,
            allowDeviceCredentials: true,
          })
        ).resolves.toBeDefined();
        await expect(
          lib.signWithOptions({
            data: 'data',
            biometricStrength: lib.BiometricStrength.Weak,
          })
        ).resolves.toBeDefined();
        await expect(lib.configure({})).resolves.toBeUndefined();
        lib.unsubscribeFromBiometricChanges(
          lib.subscribeToBiometricChanges(() => {})
        );

        expect(lib.getLogs()).toEqual([]);
      } finally {
        jest.dontMock('react-native');
      }
    });
  });

  describe('Device Integrity', () => {
    it('should return secure device integrity status', async () => {
      const result = await Biometrics.getDeviceIntegrityStatus();
      expect(result).toEqual(MOCK_RESPONSES.deviceIntegritySecure);
      expect(result.isCompromised).toBe(false);
      expect(result.riskLevel).toBe('low');
    });

    it('should detect compromised device', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve(MOCK_RESPONSES.deviceIntegrityCompromised)
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getDeviceIntegrityStatus();
      expect(result).toEqual(MOCK_RESPONSES.deviceIntegrityCompromised);
      expect(result.isCompromised).toBe(true);
      expect(result.riskLevel).toBe('high');
    });

    it('should handle iOS-specific properties correctly', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve(MOCK_RESPONSES.deviceIntegrityiOS)
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getDeviceIntegrityStatus();
      expect(result).toEqual(MOCK_RESPONSES.deviceIntegrityiOS);
      expect(result.isJailbroken).toBe(false);
      expect(result.isRooted).toBeUndefined();
      expect(result.isKeyguardSecure).toBeUndefined();
      expect(result.hasSecureHardware).toBeUndefined();
    });

    it('should handle Android-specific properties correctly', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve(MOCK_RESPONSES.deviceIntegrityAndroid)
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getDeviceIntegrityStatus();
      expect(result).toEqual(MOCK_RESPONSES.deviceIntegrityAndroid);
      expect(result.isRooted).toBe(false);
      expect(result.isJailbroken).toBeUndefined();
      expect(result.isKeyguardSecure).toBe(true);
      expect(result.hasSecureHardware).toBe(true);
    });

    it('should surface runtime hook detection fields', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve(MOCK_RESPONSES.deviceIntegrityHooked)
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getDeviceIntegrityStatus();
      expect(result).toEqual(MOCK_RESPONSES.deviceIntegrityHooked);
      expect(result.hasRuntimeHooks).toBe(true);
      expect(result.runtimeHookDetails).toEqual({
        fridaDetected: true,
        xposedDetected: false,
      });
      expect(result.isCompromised).toBe(true);
      expect(result.riskLevel).toBe('HIGH');
    });

    it('should keep debugger attachment separate from compromise status', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve({
              ...MOCK_RESPONSES.deviceIntegrityAndroid,
              isDebuggerAttached: true,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getDeviceIntegrityStatus();
      expect(result.isDebuggerAttached).toBe(true);
      expect(result.isCompromised).toBe(false);
    });

    it('should handle different risk levels', async () => {
      const riskLevels = ['low', 'medium', 'high'];

      for (const riskLevel of riskLevels) {
        jest.resetModules();
        jest.doMock('../NativeReactNativeBiometrics', () =>
          createMockNative({
            getDeviceIntegrityStatus: jest.fn(() =>
              Promise.resolve({
                ...MOCK_RESPONSES.deviceIntegritySecure,
                riskLevel,
                isCompromised: riskLevel === 'high',
              })
            ),
          })
        );
        const BiometricsModule = await import('../index');
        const result = await BiometricsModule.getDeviceIntegrityStatus();
        expect(result.riskLevel).toBe(riskLevel);
        expect(result.isCompromised).toBe(riskLevel === 'high');
      }
    });

    it('should handle device integrity check errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.reject(new Error('Device integrity check failed'))
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.getDeviceIntegrityStatus()).rejects.toThrow(
        'Device integrity check failed'
      );
    });

    it('should validate all required properties are present', async () => {
      const result = await Biometrics.getDeviceIntegrityStatus();
      expect(result).toHaveProperty('isCompromised');
      expect(result).toHaveProperty('riskLevel');
      expect(typeof result.isCompromised).toBe('boolean');
      expect(typeof result.riskLevel).toBe('string');
      expect(['low', 'medium', 'high']).toContain(result.riskLevel);
    });

    it('should handle platform-specific undefined values correctly', async () => {
      // Test that platform-specific properties can be undefined
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve({
              isRooted: undefined,
              isJailbroken: undefined,
              isKeyguardSecure: undefined,
              hasSecureHardware: undefined,
              isCompromised: false,
              riskLevel: 'low',
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getDeviceIntegrityStatus();
      expect(result.isRooted).toBeUndefined();
      expect(result.isJailbroken).toBeUndefined();
      expect(result.isKeyguardSecure).toBeUndefined();
      expect(result.hasSecureHardware).toBeUndefined();
      expect(result.isCompromised).toBe(false);
      expect(result.riskLevel).toBe('low');
    });

    it('should handle concurrent device integrity checks', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve(MOCK_RESPONSES.deviceIntegritySecure)
          ),
        })
      );
      const BiometricsModule = await import('../index');

      // Make 3 concurrent calls
      const promises = Array(3)
        .fill(null)
        .map(() => BiometricsModule.getDeviceIntegrityStatus());

      const results = await Promise.all(promises);

      // All results should be identical
      results.forEach((result) => {
        expect(result).toEqual(MOCK_RESPONSES.deviceIntegritySecure);
      });
    });

    it('should validate required properties are present', async () => {
      const result = await Biometrics.getDeviceIntegrityStatus();
      expect(result).toHaveProperty('isCompromised');
      expect(result).toHaveProperty('riskLevel');
      expect(typeof result.isCompromised).toBe('boolean');
      expect(typeof result.riskLevel).toBe('string');
      expect(['low', 'medium', 'high']).toContain(result.riskLevel);
    });

    it('should handle malformed responses gracefully', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.resolve({
              // Missing some properties
              isRooted: false,
              isCompromised: true,
              // riskLevel missing
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.getDeviceIntegrityStatus();
      expect(result.isRooted).toBe(false);
      expect(result.isCompromised).toBe(true);
    });

    it('should handle timeout and permission errors', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          getDeviceIntegrityStatus: jest.fn(() =>
            Promise.reject(
              new Error(
                'Permission denied: Cannot access device integrity features'
              )
            )
          ),
        })
      );
      const BiometricsModule = await import('../index');
      await expect(BiometricsModule.getDeviceIntegrityStatus()).rejects.toThrow(
        'Permission denied'
      );
    });
  });

  describe('AuthType Return Value', () => {
    it('authenticateWithOptions strips authType by default', async () => {
      const result = await Biometrics.authenticateWithOptions({
        title: 'Test',
      });
      expect(result.success).toBe(true);
      expect(result).not.toHaveProperty('authType');
    });

    it('authenticateWithOptions includes authType when returnAuthType is true', async () => {
      const result = await Biometrics.authenticateWithOptions({
        title: 'Test',
        returnAuthType: true,
      });
      expect(result.success).toBe(true);
      expect(result).toHaveProperty('authType');
      expect(result.authType).toBe(3);
    });

    it('verifyKeySignature strips authType by default', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          verifyKeySignature: jest.fn(() =>
            Promise.resolve({
              success: true,
              signature: 'mockSig',
              authType: 3,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.verifyKeySignature(
        'testAlias',
        'testData'
      );
      expect(result.success).toBe(true);
      expect(result.signature).toBe('mockSig');
      expect(result).not.toHaveProperty('authType');
    });

    it('verifyKeySignature includes authType when 6th param is true', async () => {
      jest.resetModules();
      jest.doMock('../NativeReactNativeBiometrics', () =>
        createMockNative({
          verifyKeySignature: jest.fn(() =>
            Promise.resolve({
              success: true,
              signature: 'mockSig',
              authType: 3,
            })
          ),
        })
      );
      const BiometricsModule = await import('../index');
      const result = await BiometricsModule.verifyKeySignature(
        'testAlias',
        'testData',
        undefined,
        undefined,
        undefined,
        true
      );
      expect(result.success).toBe(true);
      expect(result).toHaveProperty('authType');
      expect(result.authType).toBe(3);
    });

    it('signWithOptions strips authType by default', async () => {
      const result = await Biometrics.signWithOptions({
        keyAlias: 'testAlias',
        data: 'testData',
      });
      expect(result.success).toBe(true);
      expect(result).not.toHaveProperty('authType');
    });

    it('signWithOptions includes authType when returnAuthType is true', async () => {
      const result = await Biometrics.signWithOptions({
        keyAlias: 'testAlias',
        data: 'testData',
        returnAuthType: true,
      });
      expect(result.success).toBe(true);
      expect(result).toHaveProperty('authType');
      expect(result.authType).toBe(3);
    });
  });

  describe('signWithOptions biometricStrength', () => {
    const NativeBiometrics: any = jest.requireMock(
      '../NativeReactNativeBiometrics'
    );
    const originalOS = Platform.OS;
    let warnSpy: jest.SpyInstance;

    beforeEach(() => {
      warnSpy = jest.spyOn(logger, 'warn');
    });

    afterEach(() => {
      Platform.OS = originalOS;
      warnSpy.mockRestore();
    });

    it('warns on Android that Weak cannot change the signing prompt', async () => {
      Platform.OS = 'android';
      await Biometrics.signWithOptions({
        keyAlias: 'testAlias',
        data: 'testData',
        biometricStrength: Biometrics.BiometricStrength.Weak,
      });
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Class 3'),
        'signWithOptions'
      );
      // The option still reaches native unchanged.
      expect(
        NativeBiometrics.verifyKeySignatureWithOptions
      ).toHaveBeenLastCalledWith(
        'testAlias',
        'testData',
        undefined,
        undefined,
        undefined,
        'weak',
        false,
        'utf8'
      );
    });

    it('does not warn for Strong on Android or for Weak on iOS', async () => {
      Platform.OS = 'android';
      await Biometrics.signWithOptions({
        keyAlias: 'testAlias',
        data: 'testData',
        biometricStrength: Biometrics.BiometricStrength.Strong,
      });
      Platform.OS = 'ios';
      await Biometrics.signWithOptions({
        keyAlias: 'testAlias',
        data: 'testData',
        biometricStrength: Biometrics.BiometricStrength.Weak,
      });
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });
});

describe('getSupportedKeyTypes', () => {
  const NativeBiometrics: any = jest.requireMock(
    '../NativeReactNativeBiometrics'
  );

  it('returns the list the native module reports', async () => {
    const types = [
      { keyType: 'ec256', securityLevel: 'StrongBox', hardwareBacked: true },
      { keyType: 'rsa2048', securityLevel: 'StrongBox', hardwareBacked: true },
    ];
    NativeBiometrics.getSupportedKeyTypes.mockResolvedValueOnce(types);

    await expect(Biometrics.getSupportedKeyTypes()).resolves.toEqual(types);
    expect(NativeBiometrics.getSupportedKeyTypes).toHaveBeenLastCalledWith();
  });

  it('reports an ML-DSA key type outside StrongBox', async () => {
    const types = [
      { keyType: 'ec256', securityLevel: 'StrongBox', hardwareBacked: true },
      { keyType: 'mldsa65', securityLevel: 'TEE', hardwareBacked: true },
    ];
    NativeBiometrics.getSupportedKeyTypes.mockResolvedValueOnce(types);

    const result = await Biometrics.getSupportedKeyTypes();
    expect(result.find((type) => type.keyType === 'mldsa65')).toEqual(types[1]);
  });

  it('passes a native rejection through', async () => {
    NativeBiometrics.getSupportedKeyTypes.mockRejectedValueOnce(
      new Error('Keystore unavailable')
    );

    await expect(Biometrics.getSupportedKeyTypes()).rejects.toThrow(
      'Keystore unavailable'
    );
  });
});

describe('Non-Biometric Signing', () => {
  // Grab the mock instance the static Biometrics import is bound to; this
  // runs at collection time, before any jest.resetModules() in earlier tests.
  const NativeBiometrics: any = jest.requireMock(
    '../NativeReactNativeBiometrics'
  );

  describe('createKeysWithOptions', () => {
    it('applies defaults when called without options', async () => {
      const result = await Biometrics.createKeysWithOptions();
      expect(result).toEqual(MOCK_RESPONSES.keyCreation);
      expect(NativeBiometrics.createKeysWithOptions).toHaveBeenLastCalledWith({
        keyAlias: undefined,
        keyType: undefined,
        requireAuthentication: true,
        biometricStrength: undefined,
        allowDeviceCredentials: false,
        failIfExists: false,
        useStrongBox: true,
      });
    });

    it('forwards options for an auth-required key', async () => {
      await Biometrics.createKeysWithOptions({
        keyAlias: 'testAlias',
        keyType: 'ec256',
        biometricStrength: Biometrics.BiometricStrength.Strong,
        allowDeviceCredentials: true,
        failIfExists: true,
      });
      expect(NativeBiometrics.createKeysWithOptions).toHaveBeenLastCalledWith({
        keyAlias: 'testAlias',
        keyType: 'ec256',
        requireAuthentication: true,
        biometricStrength: 'strong',
        allowDeviceCredentials: true,
        failIfExists: true,
        useStrongBox: true,
      });
    });

    it('strips auth-only options when requireAuthentication is false', async () => {
      await Biometrics.createKeysWithOptions({
        keyAlias: 'noauth',
        keyType: 'rsa2048',
        requireAuthentication: false,
        biometricStrength: Biometrics.BiometricStrength.Strong,
        allowDeviceCredentials: true,
      });
      expect(NativeBiometrics.createKeysWithOptions).toHaveBeenLastCalledWith({
        keyAlias: 'noauth',
        keyType: 'rsa2048',
        requireAuthentication: false,
        biometricStrength: undefined,
        allowDeviceCredentials: false,
        failIfExists: false,
        useStrongBox: true,
      });
    });

    it('forwards useStrongBox: false to opt out of StrongBox', async () => {
      await Biometrics.createKeysWithOptions({
        keyType: 'ec256',
        useStrongBox: false,
      });
      expect(NativeBiometrics.createKeysWithOptions).toHaveBeenLastCalledWith(
        expect.objectContaining({ useStrongBox: false })
      );
    });

    it('normalizes an empty-string alias to undefined', async () => {
      await Biometrics.createKeysWithOptions({ keyAlias: '' });
      expect(NativeBiometrics.createKeysWithOptions).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyAlias: undefined })
      );
    });

    it('propagates native rejections', async () => {
      NativeBiometrics.createKeysWithOptions.mockRejectedValueOnce(
        new Error('Key generation failed')
      );
      await expect(Biometrics.createKeysWithOptions()).rejects.toThrow(
        'Key generation failed'
      );
    });
  });

  describe('keyExists', () => {
    it('resolves true when the key exists', async () => {
      NativeBiometrics.getKeyAttributes.mockResolvedValueOnce({
        exists: true,
        attributes: { algorithm: 'RSA' },
      });
      await expect(Biometrics.keyExists('testAlias')).resolves.toBe(true);
      expect(NativeBiometrics.getKeyAttributes).toHaveBeenLastCalledWith(
        'testAlias'
      );
    });

    it('resolves false when the key does not exist', async () => {
      NativeBiometrics.getKeyAttributes.mockResolvedValueOnce({
        exists: false,
      });
      await expect(Biometrics.keyExists('missing')).resolves.toBe(false);
    });

    it('normalizes an empty-string alias to undefined', async () => {
      await Biometrics.keyExists('');
      expect(NativeBiometrics.getKeyAttributes).toHaveBeenLastCalledWith(
        undefined
      );
    });

    it('propagates native rejections', async () => {
      NativeBiometrics.getKeyAttributes.mockRejectedValueOnce(
        new Error('Keystore unavailable')
      );
      await expect(Biometrics.keyExists()).rejects.toThrow(
        'Keystore unavailable'
      );
    });
  });

  describe('getPublicKey', () => {
    it('returns the public key for an alias', async () => {
      const result = await Biometrics.getPublicKey('testAlias');
      expect(result).toEqual({
        publicKey: 'mockSpkiKey',
        keyType: 'rsa2048',
      });
      expect(NativeBiometrics.getPublicKey).toHaveBeenLastCalledWith(
        'testAlias'
      );
    });

    it('uses the default alias when none is given', async () => {
      await Biometrics.getPublicKey();
      expect(NativeBiometrics.getPublicKey).toHaveBeenLastCalledWith(undefined);
    });

    it('propagates KEY_NOT_FOUND rejections', async () => {
      NativeBiometrics.getPublicKey.mockRejectedValueOnce(
        new Error('Key not found')
      );
      await expect(Biometrics.getPublicKey('missing')).rejects.toThrow(
        'Key not found'
      );
    });
  });

  describe('isKeyValid', () => {
    it('resolves true for a usable key', async () => {
      NativeBiometrics.isKeyValid.mockResolvedValueOnce(true);
      await expect(Biometrics.isKeyValid('testAlias')).resolves.toBe(true);
      expect(NativeBiometrics.isKeyValid).toHaveBeenLastCalledWith('testAlias');
    });

    it('resolves false for a missing or invalidated key', async () => {
      NativeBiometrics.isKeyValid.mockResolvedValueOnce(false);
      await expect(Biometrics.isKeyValid('invalidated')).resolves.toBe(false);
    });

    it('uses the default alias when called without one', async () => {
      await Biometrics.isKeyValid();
      expect(NativeBiometrics.isKeyValid).toHaveBeenLastCalledWith(undefined);
      // The argument is still passed: a TurboModule locates the promise
      // callbacks after the arguments it received.
      expect(NativeBiometrics.isKeyValid.mock.lastCall).toHaveLength(1);
    });

    it('normalizes an empty-string alias to undefined', async () => {
      await Biometrics.isKeyValid('');
      expect(NativeBiometrics.isKeyValid).toHaveBeenLastCalledWith(undefined);
    });

    it('rejects, rather than resolving false, when the state is unknown', async () => {
      const error = Object.assign(new Error('Keystore unavailable'), {
        code: 'IS_KEY_VALID_ERROR',
      });
      NativeBiometrics.isKeyValid.mockRejectedValueOnce(error);
      await expect(Biometrics.isKeyValid('testAlias')).rejects.toMatchObject({
        code: 'IS_KEY_VALID_ERROR',
      });
    });

    it('does not call the existing key APIs', async () => {
      NativeBiometrics.getKeyAttributes.mockClear();
      NativeBiometrics.getPublicKey.mockClear();
      await Biometrics.isKeyValid('testAlias');
      expect(NativeBiometrics.getKeyAttributes).not.toHaveBeenCalled();
      expect(NativeBiometrics.getPublicKey).not.toHaveBeenCalled();
    });
  });

  describe('sign', () => {
    it('signs with the default utf8 encoding and no explicit algorithm', async () => {
      const result = await Biometrics.sign({ data: 'payload' });
      expect(result).toEqual({ success: true, signature: 'mockSig' });
      expect(NativeBiometrics.signData).toHaveBeenLastCalledWith({
        keyAlias: undefined,
        data: 'payload',
        inputEncoding: 'utf8',
        algorithm: undefined,
      });
    });

    it('forwards alias, encoding and algorithm', async () => {
      await Biometrics.sign({
        keyAlias: 'noauth',
        data: 'cGF5bG9hZA==',
        inputEncoding: Biometrics.InputEncoding.Base64,
        algorithm: Biometrics.SignatureAlgorithm.SHA512withRSA,
      });
      expect(NativeBiometrics.signData).toHaveBeenLastCalledWith({
        keyAlias: 'noauth',
        data: 'cGF5bG9hZA==',
        inputEncoding: 'base64',
        algorithm: 'SHA512withRSA',
      });
    });

    it('passes through KEY_REQUIRES_AUTHENTICATION results unmodified', async () => {
      NativeBiometrics.signData.mockResolvedValueOnce({
        success: false,
        error:
          'Key requires user authentication. Use signWithOptions() instead.',
        errorCode: 'KEY_REQUIRES_AUTHENTICATION',
      });
      const result = await Biometrics.sign({
        keyAlias: 'biometric-key',
        data: 'payload',
      });
      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('KEY_REQUIRES_AUTHENTICATION');
    });

    it('propagates native rejections', async () => {
      NativeBiometrics.signData.mockRejectedValueOnce(
        new Error('Native failure')
      );
      await expect(Biometrics.sign({ data: 'payload' })).rejects.toThrow(
        'Native failure'
      );
    });
  });
});

describe('Biometric Change Events', () => {
  const NativeBiometrics: any = jest.requireMock(
    '../NativeReactNativeBiometrics'
  );
  // Earlier tests in this file call jest.resetModules(), and react-native's
  // exports are lazy getters resolved against the current module registry —
  // react-native must therefore be required inside each test so the spies
  // attach to the same instances the library resolves at call time.
  const reactNative = () => require('react-native');

  afterEach(() => {
    delete NativeBiometrics.onBiometricChange;
    jest.restoreAllMocks();
  });

  it('should subscribe via the TurboModule event emitter', () => {
    const mockSubscription = { remove: jest.fn() };
    NativeBiometrics.onBiometricChange = jest.fn(() => mockSubscription);

    const callback = jest.fn();
    const subscription = Biometrics.subscribeToBiometricChanges(callback);

    expect(NativeBiometrics.onBiometricChange).toHaveBeenCalledWith(callback);
    expect(subscription).toBe(mockSubscription);
  });

  it('should fall back to DeviceEventEmitter without the native module', () => {
    const { DeviceEventEmitter } = reactNative();
    const deviceEmitterAddListener = jest.spyOn(
      DeviceEventEmitter,
      'addListener'
    );

    const callback = jest.fn();
    const subscription = Biometrics.subscribeToBiometricChanges(callback);

    expect(deviceEmitterAddListener).toHaveBeenCalledWith(
      'onBiometricChange',
      callback
    );
    subscription.remove();
  });

  it('should remove the subscription when unsubscribing', () => {
    const mockSubscription = { remove: jest.fn() };
    NativeBiometrics.onBiometricChange = jest.fn(() => mockSubscription);

    const subscription = Biometrics.subscribeToBiometricChanges(jest.fn());
    Biometrics.unsubscribeFromBiometricChanges(subscription);

    expect(mockSubscription.remove).toHaveBeenCalled();
  });
});

describe('ML-DSA-65 keys', () => {
  const NativeBiometrics: any = jest.requireMock(
    '../NativeReactNativeBiometrics'
  );

  it('passes the key type to createKeysWithOptions', async () => {
    NativeBiometrics.createKeysWithOptions.mockResolvedValueOnce({
      publicKey: 'spki',
    });

    await expect(
      Biometrics.createKeysWithOptions({
        keyAlias: 'pq',
        keyType: 'mldsa65',
        requireAuthentication: false,
      })
    ).resolves.toEqual({ publicKey: 'spki' });
    expect(NativeBiometrics.createKeysWithOptions).toHaveBeenLastCalledWith(
      expect.objectContaining({ keyAlias: 'pq', keyType: 'mldsa65' })
    );
  });

  it('rejects with KEY_TYPE_NOT_SUPPORTED when the device cannot create the key', async () => {
    NativeBiometrics.createKeysWithOptions.mockRejectedValueOnce(
      Object.assign(new Error('not supported'), {
        code: 'KEY_TYPE_NOT_SUPPORTED',
      })
    );

    await expect(
      Biometrics.createKeysWithOptions({ keyType: 'mldsa65' })
    ).rejects.toMatchObject({ code: 'KEY_TYPE_NOT_SUPPORTED' });
  });

  it('passes the ML-DSA algorithm name to sign', async () => {
    NativeBiometrics.signData.mockResolvedValueOnce({
      success: true,
      signature: 'sig',
    });

    await Biometrics.sign({
      keyAlias: 'pq',
      data: 'payload',
      algorithm: Biometrics.SignatureAlgorithm.MLDSA65,
    });
    expect(NativeBiometrics.signData).toHaveBeenLastCalledWith(
      expect.objectContaining({ algorithm: 'ML-DSA-65' })
    );
  });
});
