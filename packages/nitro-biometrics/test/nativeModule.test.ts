import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const calls: unknown[][] = [];
let isLinked = true;
let reply: object = { value: undefined };

// Stands in for the Hybrid Object: records each call and answers with `reply`.
class Biometrics {
  constructor() {
    if (!isLinked)
      throw new Error(
        'No HybridObject named "sbaiahmed.biometrics.Biometrics" is registered'
      );
    return new Proxy(this, {
      get:
        (_target, method: string) =>
        (...args: unknown[]) => {
          calls.push([method, ...args]);
          return method === 'addOnBiometricChangeListener'
            ? { remove: () => calls.push(['remove']) }
            : Promise.resolve(reply);
        },
    });
  }
}
mock.module('../src/Biometrics.nitro', () => ({ Biometrics }));
mock.module('nitro-ui-core', () => ({ Platform: { OS: 'ios' } }));

let imports = 0;
const load = () =>
  import(`../src/nativeModule?${++imports}`).then((module) => module.default);

beforeEach(() => {
  calls.length = 0;
  isLinked = true;
  reply = { value: undefined };
});

describe('nativeModule', () => {
  it('resolves with the value the core resolved with', async () => {
    reply = { value: { available: true, anythingTheCoreAdds: 1 } };
    expect(await (await load()).isSensorAvailable('strong')).toEqual({
      available: true,
      anythingTheCoreAdds: 1,
    });
    expect(calls).toEqual([['isSensorAvailable', 'strong']]);
  });

  it('rejects with the code the core rejected with', async () => {
    reply = {
      error: {
        code: 'KEY_ALREADY_EXISTS',
        message: 'A key with this alias already exists',
      },
    };
    const error = await (await load())
      .createKeysWithOptions({ failIfExists: true })
      .catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      code: 'KEY_ALREADY_EXISTS',
      message: 'A key with this alias already exists',
    });
  });

  it('rejects with NATIVE_MODULE_UNAVAILABLE in an app that was not rebuilt', async () => {
    isLinked = false;
    const nativeModule = await load();
    await expect(nativeModule.getDefaultKeyAlias()).rejects.toMatchObject({
      code: 'NATIVE_MODULE_UNAVAILABLE',
    });
  });

  it('gives a subscription to remove in an app that was not rebuilt', async () => {
    isLinked = false;
    const subscription = (await load()).onBiometricChange(() => {});
    expect(() => subscription.remove()).not.toThrow();
  });

  it('sends createKeys as createKeysWithOptions', async () => {
    await (await load()).createKeys('alias', 'ec256', 'strong', true, false);
    expect(calls).toEqual([
      [
        'createKeysWithOptions',
        {
          keyAlias: 'alias',
          keyType: 'ec256',
          biometricStrength: 'strong',
          allowDeviceCredentials: true,
          failIfExists: false,
        },
      ],
    ]);
  });

  it('sends all three signing methods to signWithPrompt', async () => {
    const nativeModule = await load();
    await nativeModule.verifyKeySignature(
      null,
      'data',
      'title',
      'subtitle',
      'cancel'
    );
    await nativeModule.verifyKeySignatureWithEncoding(
      'alias',
      'data',
      'title',
      undefined,
      undefined,
      'base64'
    );
    await nativeModule.verifyKeySignatureWithOptions(
      'alias',
      'data',
      'title',
      null,
      null,
      'weak',
      true,
      'base64'
    );
    expect(calls).toEqual([
      [
        'signWithPrompt',
        undefined,
        'data',
        'title',
        'subtitle',
        'cancel',
        undefined,
        false,
        'utf8',
      ],
      [
        'signWithPrompt',
        'alias',
        'data',
        'title',
        undefined,
        undefined,
        undefined,
        false,
        'base64',
      ],
      [
        'signWithPrompt',
        'alias',
        'data',
        'title',
        undefined,
        undefined,
        'weak',
        true,
        'base64',
      ],
    ]);
  });

  it('removes a change listener through its subscription', async () => {
    const subscription = (await load()).onBiometricChange(() => {});
    subscription.remove();
    expect(calls.map(([method]) => method)).toEqual([
      'addOnBiometricChangeListener',
      'remove',
    ]);
  });

  it('has every method of the React Native spec', async () => {
    const spec = readFileSync(
      join(import.meta.dir, '../../../src/NativeReactNativeBiometrics.ts'),
      'utf8'
    );
    const body = spec.slice(spec.indexOf('interface Spec'));
    const methods = Array.from(
      body.matchAll(/^ {2}(?:readonly )?(\w+)[(:]/gm),
      ([, name]) => name
    );
    expect(methods.length).toBeGreaterThan(20);
    expect(Object.keys(await load()).sort()).toEqual(methods.sort());
  });
});
