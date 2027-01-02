/** Runs inside the app and never shows a prompt. Prompts are tested by hand on `BiometricsScreen.tsx`. */
import {
  configureKeyAlias,
  createKeysWithOptions,
  deleteKeys,
  getAllKeys,
  getDefaultKeyAlias,
  getDiagnosticInfo,
  getKeyAttributes,
  getPublicKey,
  getSupportedKeyTypes,
  isKeyValid,
  isSensorAvailable,
  sha256,
  sign,
  startBiometricChangeDetection,
  stopBiometricChangeDetection,
  subscribeToBiometricChanges,
  validateSignature,
} from 'nitro-biometrics';
import { beforeEach, describe, expect, it } from 'nitro-ui-harness';

const KEY = 'harness-key';
// StrongBox can take seconds to create an RSA key.
const KEY_TIMEOUT = 60_000;
const FRAME = 1000 / 60;

beforeEach(async () => {
  await deleteKeys(KEY);
});

describe('calls', () => {
  it('resolve with what the core resolved with', async () => {
    const hash = 'ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=';
    await expect(sha256('abc')).resolves.toEqual({ hash });
    await expect(sha256('YWJj', 'base64')).resolves.toEqual({ hash });

    const { available } = await isSensorAvailable();
    expect(typeof available).toBe('boolean');
    const { biometricCapabilities } = await getDiagnosticInfo();
    expect(Array.isArray(biometricCapabilities)).toBe(true);
  });

  it('run in the order they were made', async () => {
    const before = await getDefaultKeyAlias();
    try {
      const configured = configureKeyAlias(KEY);
      const alias = getDefaultKeyAlias();
      await expect(configured).resolves.toBeUndefined();
      await expect(alias).resolves.toBe(KEY);
    } finally {
      await configureKeyAlias(before);
    }
  });

  it(
    'do not block JavaScript, which runs on the main thread',
    async () => {
      const start = performance.now();
      let lastTick = start;
      let longestBlock = 0;
      const tick = () => {
        const now = performance.now();
        longestBlock = Math.max(longestBlock, now - lastTick);
        lastTick = now;
      };
      const timer = setInterval(tick, 1);
      try {
        await createKeysWithOptions({
          keyAlias: KEY,
          keyType: 'rsa2048',
          requireAuthentication: false,
        });
      } finally {
        clearInterval(timer);
      }
      tick();
      // A call can finish before the first tick, and nobody sees a block shorter than a frame.
      const allowed = Math.max((lastTick - start) / 2, FRAME);
      expect(longestBlock).toBeLessThan(allowed);
    },
    KEY_TIMEOUT
  );

  it('take and remove a change listener', async () => {
    const subscription = subscribeToBiometricChanges(() => {});
    await expect(startBiometricChangeDetection()).resolves.toBeUndefined();
    await expect(stopBiometricChangeDetection()).resolves.toBeUndefined();
    subscription.remove();
  });
});

describe('a key that needs no prompt', () => {
  for (const keyType of ['ec256', 'rsa2048', 'mldsa65'] as const) {
    it(
      `is created, found, used and deleted (${keyType})`,
      async () => {
        const options = {
          keyAlias: KEY,
          keyType,
          requireAuthentication: false,
        };
        const types = await getSupportedKeyTypes();
        if (!types.some((type) => type.keyType === keyType)) {
          // Only ML-DSA depends on the device and its OS.
          expect(keyType).toBe('mldsa65');
          await expect(createKeysWithOptions(options)).rejects.toHaveProperty(
            'code',
            'KEY_TYPE_NOT_SUPPORTED'
          );
          return;
        }

        const { publicKey } = await createKeysWithOptions(options);
        expect(publicKey.length).toBeGreaterThan(100);
        await expect(
          createKeysWithOptions({ ...options, failIfExists: true })
        ).rejects.toHaveProperty('code', 'KEY_ALREADY_EXISTS');

        expect(await getPublicKey(KEY)).toEqual({ publicKey, keyType });
        expect(await getAllKeys(KEY)).toEqual({
          keys: [{ alias: KEY, publicKey }],
        });
        expect(await isKeyValid(KEY)).toBe(true);
        const { exists, attributes } = await getKeyAttributes(KEY);
        expect(exists).toBe(true);
        expect(attributes?.purposes).toEqual(['sign', 'verify']);

        const signed = await sign({ keyAlias: KEY, data: 'payload' });
        expect(signed.success).toBe(true);
        const signature = signed.signature ?? '';
        const genuine = await validateSignature(KEY, 'payload', signature);
        expect(genuine.valid).toBe(true);
        const forged = await validateSignature(KEY, 'other', signature);
        expect(forged.valid).toBe(false);

        expect(await deleteKeys(KEY)).toEqual({ success: true });
        await expect(getPublicKey(KEY)).rejects.toHaveProperty(
          'code',
          'KEY_NOT_FOUND'
        );
        expect(await isKeyValid(KEY)).toBe(false);
        const unsigned = await sign({ keyAlias: KEY, data: 'payload' });
        expect(unsigned.errorCode).toBe('KEY_NOT_FOUND');
      },
      KEY_TIMEOUT
    );
  }
});
