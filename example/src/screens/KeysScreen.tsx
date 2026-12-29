import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  configureKeyAlias,
  createKeys,
  createKeysWithOptions,
  deleteKeys,
  getAllKeys,
  getDefaultKeyAlias,
  getKeyAttributes,
  getPublicKey,
  isKeyValid,
  keyExists,
  sign,
  SignatureAlgorithm,
  validateKeyIntegrity,
  validateSignature,
  verifyKeySignature,
} from '@sbaiahmed1/react-native-biometrics';
import { useResults } from '../results';
import { space } from '../theme';
import {
  Card,
  Choice,
  Field,
  Group,
  KeyTag,
  Page,
  Pill,
  Row,
  Sentence,
} from '../ui';

const NO_AUTH_KEY = 'example-noauth-signing-key';
const BIOMETRIC_KEY = 'example-biometric-key';
const NO_AUTH_PAYLOAD = 'payload signed without a biometric prompt';

type KeyType = 'ec256' | 'rsa2048';

/**
 * What the card shows about the key under the current alias. A key can
 * exist and no longer be usable: the system invalidates it, for example
 * when a new fingerprint is enrolled on Android.
 */
type CardKey = {
  exists: boolean;
  usable?: boolean;
  algorithm?: string;
  keySize?: number;
};

const keyName = (key: CardKey, fallback: KeyType) => {
  if (key.algorithm && key.keySize) {
    return `${key.algorithm.toUpperCase()}${key.keySize}`;
  }
  return fallback.toUpperCase();
};

export default function KeysScreen() {
  const { run, busy } = useResults();
  const [defaultAlias, setDefaultAlias] = useState('');
  const [aliasInput, setAliasInput] = useState('');
  const [keyType, setKeyType] = useState<KeyType>('ec256');
  const [payload, setPayload] = useState('Hello, secure world!');
  const [aliases, setAliases] = useState<string[] | null>(null);
  const [cardKey, setCardKey] = useState<CardKey>({ exists: false });
  // The latest signatures, kept in refs so a chain of steps sees them at once.
  const signature = useRef('');
  const noAuthSignature = useRef<{
    value: string;
    algorithm: SignatureAlgorithm;
  } | null>(null);

  const alias = aliasInput.trim() || defaultAlias;

  /**
   * Reads what the card shows about one alias. None of these calls prompts,
   * so it is safe to run while the alias is being typed.
   */
  const readCard = useCallback(async (forAlias?: string) => {
    const fallback = await getDefaultKeyAlias();
    setDefaultAlias(fallback);
    const current = forAlias || fallback;
    const exists = await keyExists(current);
    if (!exists) {
      setCardKey({ exists: false });
      return;
    }
    const { attributes } = await getKeyAttributes(current).catch(() => ({
      attributes: undefined,
    }));
    // A state that can't be read is not an invalid key: keep it as usable.
    const usable = await isKeyValid(current).catch(() => true);
    setCardKey({
      exists: true,
      usable,
      algorithm: attributes?.algorithm,
      keySize: attributes?.keySize,
    });
  }, []);

  /** Reads the card and the list of keys, after a call that changed a key. */
  const refresh = useCallback(
    async (forAlias?: string) => {
      const { keys } = await getAllKeys();
      setAliases(keys.map((key) => key.alias));
      await readCard(forAlias);
    },
    [readCard]
  );

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  useEffect(() => {
    readCard(aliasInput.trim()).catch(() => undefined);
  }, [readCard, aliasInput]);

  const create = () =>
    run('createKeys()', async () => {
      const result = await createKeys(alias, keyType);
      signature.current = '';
      await refresh(alias);
      return {
        title: `${keyType.toUpperCase()} key pair created`,
        data: result,
      };
    });

  const signPayload = () =>
    run('verifyKeySignature()', async () => {
      const result = await verifyKeySignature(alias, payload);
      signature.current = result.success ? (result.signature ?? '') : '';
      return {
        ok: result.success,
        title: result.success ? 'Payload signed' : 'Not signed',
        data: result,
      };
    });

  const working = busy === 'createKeys()' || busy === 'verifyKeySignature()';
  const usable = cardKey.exists && cardKey.usable !== false;

  return (
    <Page>
      <Card
        label={alias || 'default alias'}
        chip={cardKey.exists ? (usable ? 'ready' : 'invalidated') : undefined}
        word={cardKey.exists ? keyName(cardKey, keyType) : 'No key'}
        caption={
          usable
            ? 'The library never hands out the private key. It signs after a biometric check.'
            : cardKey.exists
              ? 'The system invalidated this key, so it can no longer sign. Create it again.'
              : 'Create a key pair. The private key never leaves the device.'
        }
      >
        <Pill
          on="accent"
          title={
            usable
              ? 'Sign the payload'
              : cardKey.exists
                ? 'Replace the key pair'
                : 'Create a key pair'
          }
          onPress={usable ? signPayload : create}
          running={working}
          disabled={busy !== null}
        />
      </Card>

      <Group title="With this key">
        <Row
          title="Check the signature"
          api="validateSignature()"
          onPress={() =>
            run('validateSignature()', async () => {
              if (!signature.current) {
                return { ok: false, title: 'Sign the payload first' };
              }
              const result = await validateSignature(
                alias,
                payload,
                signature.current
              );
              return {
                ok: result.valid,
                title: result.valid
                  ? 'Signature is valid'
                  : 'Signature is invalid',
                data: result,
              };
            })
          }
        />
        <Row
          title="Check key integrity"
          api="validateKeyIntegrity()"
          onPress={() =>
            run('validateKeyIntegrity()', async () => {
              const result = await validateKeyIntegrity(alias);
              return {
                ok: result.valid,
                title: result.valid ? 'Key is intact' : 'Key failed the check',
                data: result,
              };
            })
          }
        />
        <Row
          title="Is the key still usable?"
          api="isKeyValid()"
          onPress={() =>
            run('isKeyValid()', async () => {
              const valid = await isKeyValid(alias);
              await readCard(alias);
              return {
                ok: valid,
                title: valid ? 'Key is usable' : 'No usable key',
                data: { alias, valid },
              };
            })
          }
        />
        <Row
          title="Read key attributes"
          api="getKeyAttributes()"
          onPress={() =>
            run('getKeyAttributes()', async () => {
              const result = await getKeyAttributes(alias);
              return {
                ok: result.exists,
                title: result.exists
                  ? 'Key attributes'
                  : 'No key with this alias',
                data: result.attributes ?? result,
              };
            })
          }
        />
        <Row
          title={cardKey.exists ? 'Replace the key pair' : 'Create a key pair'}
          api="createKeys()"
          onPress={create}
        />
        <Row
          title="Delete the key pair"
          api="deleteKeys()"
          danger
          onPress={() =>
            run('deleteKeys()', async () => {
              const result = await deleteKeys(alias);
              signature.current = '';
              await refresh(alias);
              return {
                ok: result.success,
                title: result.success ? 'Key pair deleted' : 'Nothing deleted',
                data: result,
              };
            })
          }
        />
      </Group>

      <Group
        title="Setup"
        note="The card and the rows above use the alias typed here, or the default alias when the field is empty."
      >
        <Field
          label="Alias"
          value={aliasInput}
          onChangeText={setAliasInput}
          placeholder={defaultAlias || 'my-key'}
        />
        <View style={styles.choice}>
          <Choice
            label="Key type"
            value={keyType}
            onChange={setKeyType}
            options={[
              { value: 'ec256', label: 'EC256' },
              { value: 'rsa2048', label: 'RSA2048' },
            ]}
          />
        </View>
        <Field label="Payload" value={payload} onChangeText={setPayload} />
        <Row
          title="Make it the default alias"
          api="configureKeyAlias()"
          onPress={() =>
            run('configureKeyAlias()', async () => {
              const next = aliasInput.trim();
              if (!next) return { ok: false, title: 'Type an alias first' };
              await configureKeyAlias(next);
              setAliasInput('');
              await refresh();
              return { title: `Default alias is ${next}` };
            })
          }
        />
      </Group>

      <Sentence
        parts={
          aliases === null
            ? ['Reading the keys.']
            : [
                {
                  fact: `${aliases.length} ${aliases.length === 1 ? 'key' : 'keys'}`,
                },
                ' on this device.',
              ]
        }
      />
      {aliases && aliases.length > 0 ? (
        <View style={styles.tags}>
          {aliases.map((item, index) => (
            <KeyTag key={item} alias={item} index={index} />
          ))}
        </View>
      ) : null}
      <View style={styles.list}>
        <Group>
          <Row
            title="List all keys"
            api="getAllKeys()"
            onPress={() =>
              run('getAllKeys()', async () => {
                const { keys } = await getAllKeys();
                setAliases(keys.map((key) => key.alias));
                return {
                  title: `${keys.length} ${keys.length === 1 ? 'key' : 'keys'}`,
                  data: { aliases: keys },
                };
              })
            }
          />
        </Group>
      </View>

      <Group
        title="Without a prompt"
        note="A key made with requireAuthentication: false signs without asking. sign() refuses a biometric key instead of prompting."
      >
        <Row
          title="Create a no-prompt RSA key"
          api="createKeysWithOptions()"
          onPress={() =>
            run('createKeysWithOptions()', async () => {
              const result = await createKeysWithOptions({
                keyAlias: NO_AUTH_KEY,
                keyType: 'rsa2048',
                requireAuthentication: false,
              });
              await refresh(alias);
              return { title: 'RSA key created, no prompt', data: result };
            })
          }
        />
        <Row
          title="Does the key exist?"
          api="keyExists()"
          onPress={() =>
            run('keyExists()', async () => {
              const exists = await keyExists(NO_AUTH_KEY);
              return {
                ok: exists,
                title: exists ? 'The key exists' : 'No key yet',
                data: { alias: NO_AUTH_KEY, exists },
              };
            })
          }
        />
        <Row
          title="Read the public key"
          api="getPublicKey()"
          onPress={() =>
            run('getPublicKey()', async () => {
              const result = await getPublicKey(NO_AUTH_KEY);
              return { title: `${result.keyType} public key`, data: result };
            })
          }
        />
        {[
          SignatureAlgorithm.SHA256withRSA,
          SignatureAlgorithm.SHA512withRSA,
        ].map((algorithm) => (
          <Row
            key={algorithm}
            title={`Sign with ${algorithm}`}
            api={`sign({ ${algorithm} })`}
            onPress={() =>
              run(`sign({ ${algorithm} })`, async () => {
                const result = await sign({
                  keyAlias: NO_AUTH_KEY,
                  data: NO_AUTH_PAYLOAD,
                  algorithm,
                });
                noAuthSignature.current =
                  result.success && result.signature
                    ? { value: result.signature, algorithm }
                    : null;
                return {
                  ok: result.success,
                  title: result.success ? 'Signed, no prompt' : 'Not signed',
                  data: result,
                };
              })
            }
          />
        ))}
        <Row
          title="Check the last signature"
          api="validateSignature(noAuthKey)"
          onPress={() =>
            run('validateSignature(noAuthKey)', async () => {
              const last = noAuthSignature.current;
              if (!last) return { ok: false, title: 'Sign something first' };
              if (last.algorithm !== SignatureAlgorithm.SHA256withRSA) {
                return {
                  ok: false,
                  title: 'Only SHA-256 is checked on the device',
                  data: {
                    algorithm: last.algorithm,
                    hint: 'Verify SHA-512 signatures on your server',
                  },
                };
              }
              const result = await validateSignature(
                NO_AUTH_KEY,
                NO_AUTH_PAYLOAD,
                last.value
              );
              return {
                ok: result.valid,
                title: result.valid
                  ? 'Signature is valid'
                  : 'Signature is invalid',
                data: result,
              };
            })
          }
        />
        <Row
          title="Try sign() on a biometric key"
          api="sign() on a biometric key"
          onPress={() =>
            run('sign() on a biometric key', async () => {
              await createKeys(BIOMETRIC_KEY);
              const result = await sign({
                keyAlias: BIOMETRIC_KEY,
                data: NO_AUTH_PAYLOAD,
              });
              const refused =
                !result.success &&
                result.errorCode === 'KEY_REQUIRES_AUTHENTICATION';
              await refresh(alias);
              return {
                ok: refused,
                title: refused ? 'Refused, as expected' : 'Unexpected result',
                data: result,
              };
            })
          }
        />
        <Row
          title="Delete the example keys"
          api="deleteKeys(exampleKeys)"
          danger
          onPress={() =>
            run('deleteKeys(exampleKeys)', async () => {
              await deleteKeys(NO_AUTH_KEY);
              await deleteKeys(BIOMETRIC_KEY);
              noAuthSignature.current = null;
              await refresh(alias);
              return { title: 'Example keys deleted' };
            })
          }
        />
      </Group>
    </Page>
  );
}

const styles = StyleSheet.create({
  choice: { paddingHorizontal: 16, paddingVertical: space.md },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    marginTop: space.xl,
  },
  list: { marginTop: -space.md },
});
