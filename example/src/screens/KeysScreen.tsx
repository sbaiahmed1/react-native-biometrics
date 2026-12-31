import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import {
  configureKeyAlias,
  createKeys,
  createKeysWithOptions,
  deleteKeys,
  getAllKeys,
  getDefaultKeyAlias,
  getKeyAttributes,
  getPublicKey,
  getSupportedKeyTypes,
  isKeyValid,
  keyExists,
  sign,
  SignatureAlgorithm,
  validateKeyIntegrity,
  validateSignature,
  verifyKeySignature,
  type KeyType,
} from '@sbaiahmed1/react-native-biometrics';
import { useResults, type Outcome } from '../results';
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

/**
 * What the card shows about the key under one alias. A key can exist and
 * no longer be usable: the system invalidates it, for example when a new
 * fingerprint is enrolled on Android.
 */
type CardKey = {
  /** The alias this was read for. The card acts only on that alias. */
  alias: string;
  /** `unknown` when the key could not be read, which is not "no key". */
  state: 'present' | 'absent' | 'unknown';
  /** Undefined when the validity could not be read. */
  usable?: boolean;
  algorithm?: string;
  keySize?: number;
  /** False for a key that signs without a prompt. */
  needsAuth?: boolean;
};

/**
 * The name of an existing key, from what the device says about it. Android
 * gives no size for an EC key, and the choice in Setup is for the next key,
 * so it is never used here.
 */
const keyName = (key: CardKey) =>
  key.algorithm ? `${key.algorithm.toUpperCase()}${key.keySize || ''}` : 'Key';

/**
 * Whether a key exists under an alias: true, false, or undefined when it
 * could not be read. keyExists() is getKeyAttributes() with only its
 * `exists` field, so it answers no for a key that can't be read. This asks
 * getKeyAttributes() itself, once, and keeps its `error`.
 */
const scanAlias = (item: string) =>
  getKeyAttributes(item).then(
    (read) => (read.exists ? true : read.error ? undefined : false),
    () => undefined
  );

/**
 * The title for a signature check. A result with an error is of a check
 * that the library could not make, or that did not verify: the error says
 * which. Only a result without one says the signature is invalid.
 */
const signatureTitle = (result: { valid: boolean; error?: string }) =>
  result.valid
    ? 'Signature is valid'
    : result.error
      ? 'Signature not verified'
      : 'Signature is invalid';

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

export default function KeysScreen({
  refreshed,
}: {
  /** Changes when something outside this section may have changed a key. */
  refreshed: number;
}) {
  const { run, busy } = useResults();
  const [defaultAlias, setDefaultAlias] = useState('');
  const [aliasInput, setAliasInput] = useState('');
  const [keyType, setKeyType] = useState<KeyType>('ec256');
  const [payload, setPayload] = useState('Hello, secure world!');
  const [aliases, setAliases] = useState<string[] | null>(null);
  // How many of the aliases asked about could not be read.
  const [unread, setUnread] = useState(0);
  const [cardKey, setCardKey] = useState<CardKey>({
    alias: '',
    state: 'absent',
  });
  // The latest signatures, kept in refs so a chain of steps sees them at once.
  const signature = useRef<{
    alias: string;
    payload: string;
    value: string;
  } | null>(null);
  const noAuthSignature = useRef<{
    value: string;
    algorithm: SignatureAlgorithm;
  } | null>(null);
  // Counts the reads of the card and of the keys, so an answer that comes
  // late is dropped.
  const reads = useRef(0);
  const scans = useRef(0);
  // The aliases this section knows since the app opened: every alias that
  // was the default, and every alias a key was made or deleted under.
  const used = useRef(new Set<string>());

  const typed = aliasInput.trim();
  const alias = typed || defaultAlias;

  /**
   * Reads what the card shows about one alias. None of these calls prompts,
   * so it is safe to run while the alias is being typed.
   */
  const readCard = useCallback(async (forAlias?: string, changed = false) => {
    const read = ++reads.current;
    const fallback = await getDefaultKeyAlias();
    const current = forAlias || fallback;
    // getKeyAttributes() says when the key could not be read, and that
    // must not show as "No key": creating a key under an alias replaces
    // the one that is there.
    const found = await getKeyAttributes(current).catch((error: unknown) => ({
      exists: false,
      attributes: undefined,
      error: String(error),
    }));
    const present = found.exists;
    const usable = present
      ? await isKeyValid(current).then(
          (valid) => valid,
          () => undefined
        )
      : undefined;
    if (read !== reads.current) return;
    setDefaultAlias(fallback);
    setCardKey((previous) => ({
      alias: current,
      state: present ? 'present' : found.error ? 'unknown' : 'absent',
      // A validity that can't be read keeps what was known for this alias,
      // unless the key under it was just made or deleted: what was known
      // then belongs to the key that is gone.
      usable:
        usable ??
        (!changed && previous.alias === current ? previous.usable : undefined),
      algorithm: found.attributes?.algorithm,
      keySize: found.attributes?.keySize,
      needsAuth: found.attributes?.userAuthenticationRequired,
    }));
  }, []);

  /**
   * Finds which of this example's keys exist. getAllKeys() lists the keys
   * under one alias only, so the aliases the example uses are asked one by
   * one: the default alias and the ones that were the default before it,
   * the one typed in Setup, every alias a key was made or deleted under
   * since the app opened, and the two of the last group.
   */
  const readKeys = useCallback(async (extra?: string) => {
    const scan = ++scans.current;
    const fallback = await getDefaultKeyAlias();
    // The key under a default alias keeps its tag when another alias
    // becomes the default.
    if (fallback) used.current.add(fallback);
    const candidates = [
      ...new Set([
        fallback,
        extra,
        ...used.current,
        NO_AUTH_KEY,
        BIOMETRIC_KEY,
      ]),
    ].filter((item): item is string => Boolean(item));
    const found = await Promise.all(candidates.map(scanAlias));
    if (scan !== scans.current) return;
    setAliases(candidates.filter((_, index) => found[index] === true));
    setUnread(found.filter((exists) => exists === undefined).length);
  }, []);

  /**
   * Reads the card and the keys again, after a call that changed a key. A
   * read that fails here must not turn the result of that call into a
   * failure, so each one keeps its own error.
   */
  const refresh = useCallback(
    async (forAlias?: string, changed = false) => {
      if (changed && forAlias) used.current.add(forAlias);
      await Promise.all([
        readKeys(forAlias).catch(() => undefined),
        readCard(forAlias, changed).catch(() => undefined),
      ]);
    },
    [readCard, readKeys]
  );

  // The alias as it is now, for the effect that does not follow the typing.
  const typedNow = useRef(typed);
  typedNow.current = typed;

  // On opening, and again after the showreel, which makes a key of its own.
  useEffect(() => {
    refresh(typedNow.current);
  }, [refresh, refreshed]);

  // While the alias is typed, the card and the tags follow it: a key that
  // exists under the typed alias has to count and show as well.
  useEffect(() => {
    refresh(typed);
  }, [refresh, typed]);

  /**
   * Runs a call on the selected alias. The default alias is read when the
   * app opens. Until then there is no alias to act on, and an empty one
   * would not mean the default alias on every platform.
   */
  const onAlias = (api: string, action: () => Promise<Outcome>) =>
    run(api, async () =>
      alias ? action() : { ok: false, title: 'The alias is not read yet' }
    );

  /** Drops the signatures kept for a key that was replaced or deleted. */
  const forgetSignatures = (changed: string) => {
    if (signature.current?.alias === changed) signature.current = null;
    if (changed === NO_AUTH_KEY) noAuthSignature.current = null;
  };

  /**
   * Runs a call that makes, replaces or deletes the keys under some
   * aliases, then reads the card and the tags again. That also happens when
   * the call rejects: it can fail after the key that was there is gone, and
   * the screen must not go on showing that key or checking its signature.
   */
  const changing = async <T,>(changed: string[], call: () => Promise<T>) => {
    try {
      return await call();
    } finally {
      changed.forEach(forgetSignatures);
      // What was known about the validity of a key that changed belongs to
      // the key that is gone. It is dropped here, so that no other read,
      // such as the one made when the app comes back, can bring it back.
      setCardKey((previous) =>
        changed.includes(previous.alias)
          ? { ...previous, usable: undefined }
          : previous
      );
      await refresh(alias, changed.includes(alias));
    }
  };

  // A key can change while the app is away: on Android a new fingerprint
  // invalidates a biometric key. So the card and the tags are read again
  // when the app comes back.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh(typedNow.current);
    });
    return () => listener.remove();
  }, [refresh]);

  const create = () =>
    onAlias('createKeys()', async () => {
      // Creating replaces the key under the alias. So the card has to be
      // read for this alias first. When it is not, or when the key could
      // not be read, the key is read again and nothing is created.
      if (cardKey.alias !== alias || cardKey.state === 'unknown') {
        await readCard(alias);
        return {
          ok: false,
          title: 'The key was read again',
          data: {
            hint: 'Nothing was created. Creating replaces the key under the alias, so that key has to be read first',
          },
        };
      }
      const result = await changing([alias], () => createKeys(alias, keyType));
      return {
        title: `${keyType.toUpperCase()} key pair created`,
        data: result,
      };
    });

  // The row "Read key attributes", and the card's action when the key could
  // not be read. It reads the card again too, so the two agree.
  const readAttributes = () =>
    onAlias('getKeyAttributes()', async () => {
      const result = await getKeyAttributes(alias);
      await readCard(alias);
      return {
        ok: result.exists,
        // A read that failed is not a missing key.
        title: result.exists
          ? 'Key attributes'
          : result.error
            ? 'The key could not be read'
            : 'No key with this alias',
        data: result.attributes ?? result,
      };
    });

  const signPayload = () =>
    onAlias('verifyKeySignature()', async () => {
      const result = await verifyKeySignature(alias, payload);
      // The signature is kept with the alias and the payload it was made
      // with, so that it is only ever checked against those.
      signature.current =
        result.success && result.signature
          ? { alias, payload, value: result.signature }
          : null;
      // A key that no longer signs may have been invalidated, so the card
      // is read again and does not go on saying "ready".
      if (!result.success) await readCard(alias);
      return {
        ok: result.success,
        title: result.success ? 'Payload signed' : 'Not signed',
        data: result,
      };
    });

  // Whether the key asks before it signs: true, false, or undefined when
  // that is not known. Android answers false also when it could not find
  // out, so there a false is no answer.
  const asksFirst =
    cardKey.needsAuth === true
      ? true
      : cardKey.needsAuth === false && Platform.OS === 'ios'
        ? false
        : undefined;

  // The card speaks for the selected alias only once it was read for it.
  // Until the default alias is known there is no alias to speak for, so
  // the card is not read yet and its action stays off.
  const read = alias !== '' && cardKey.alias === alias;
  const present = read && cardKey.state === 'present';
  const invalidated = present && cardKey.usable === false;

  const card = !read
    ? {
        word: 'Reading',
        caption: 'Reading the key under this alias.',
        action: 'Reading the key',
        api: undefined,
        onPress: undefined,
      }
    : cardKey.state === 'unknown'
      ? {
          word: 'Unknown',
          caption:
            'The key under this alias could not be read. Read it again before you create one: creating a key replaces the one that is there.',
          action: 'Read the key again',
          api: 'getKeyAttributes()',
          onPress: readAttributes,
        }
      : invalidated
        ? {
            word: keyName(cardKey),
            caption:
              'The system invalidated this key, so it can no longer sign. Create it again.',
            action: 'Replace the key pair',
            api: 'createKeys()',
            onPress: create,
          }
        : present
          ? {
              word: keyName(cardKey),
              caption:
                asksFirst === false
                  ? 'This key signs without a prompt. The library never hands out the private key.'
                  : asksFirst
                    ? 'The library never hands out the private key. It signs after the user authenticates.'
                    : 'The library never hands out the private key. Whether this key asks before it signs could not be read.',
              action: 'Sign the payload',
              api: 'verifyKeySignature()',
              onPress: signPayload,
            }
          : {
              word: 'No key',
              caption:
                'Create a key pair. The private key never leaves the device.',
              action: 'Create a key pair',
              api: 'createKeys()',
              onPress: create,
            };

  return (
    <Page>
      <Card
        label={alias || 'default alias'}
        chip={
          invalidated
            ? 'invalidated'
            : present && cardKey.usable === true
              ? 'ready'
              : undefined
        }
        word={card.word}
        caption={card.caption}
      >
        <Pill
          on="accent"
          title={card.action}
          onPress={card.onPress ?? (() => undefined)}
          // The pill spins for its own call only: a row can replace the
          // key while the pill says "Sign the payload".
          running={card.api !== undefined && busy === card.api}
          disabled={busy !== null || !card.onPress}
        />
      </Card>

      <Group title="With this key">
        <Row
          title="Check the signature"
          api="validateSignature()"
          onPress={() =>
            onAlias('validateSignature()', async () => {
              const made = signature.current;
              if (!made || made.alias !== alias || made.payload !== payload) {
                return { ok: false, title: 'Sign the payload first' };
              }
              const result = await validateSignature(
                alias,
                payload,
                made.value
              );
              return {
                ok: result.valid,
                title: signatureTitle(result),
                data: result,
              };
            })
          }
        />
        <Row
          title="Check key integrity"
          api="validateKeyIntegrity()"
          onPress={() =>
            onAlias('validateKeyIntegrity()', async () => {
              const result = await validateKeyIntegrity(alias);
              // The result says the key does not exist also when the key
              // could not be looked up. Only a read that works can say
              // that there is none, and a missing key has failed no check.
              const there =
                result.valid || result.keyExists
                  ? true
                  : await scanAlias(alias);
              // What the check found may differ from what the card says.
              await readCard(alias);
              return {
                ok: result.valid,
                // A result with an error does not say which it is: a check
                // whose prompt was cancelled, or a key that can no longer
                // be used. So the title claims neither.
                title: result.valid
                  ? 'Key is intact'
                  : there === false
                    ? 'No key with this alias'
                    : there === undefined
                      ? 'The key could not be read'
                      : result.error
                        ? 'Key not verified'
                        : 'Key failed the check',
                data: result,
              };
            })
          }
        />
        <Row
          title="Is the key still usable?"
          api="isKeyValid()"
          onPress={() =>
            onAlias('isKeyValid()', async () => {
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
          onPress={readAttributes}
        />
        <Row
          title={
            !read
              ? 'Reading the key'
              : cardKey.state === 'unknown'
                ? 'Read the key again'
                : present
                  ? 'Replace the key pair'
                  : 'Create a key pair'
          }
          api="createKeys()"
          onPress={create}
        />
        <Row
          title="Delete the key pair"
          api="deleteKeys()"
          danger
          onPress={() =>
            onAlias('deleteKeys()', async () => {
              // deleteKeys() also succeeds when there was no key, so the
              // row asks first to say which of the two happened. A key that
              // can't be read is neither: it stays unknown.
              const before = await getKeyAttributes(alias).catch(
                () => undefined
              );
              const existed = before?.exists
                ? true
                : before && !before.error
                  ? false
                  : undefined;
              const result = await changing([alias], () => deleteKeys(alias));
              return {
                ok: result.success && existed !== false,
                // When the key could not be read before, the row can't say
                // whether one was deleted, only what is true now.
                title: !result.success
                  ? 'Nothing deleted'
                  : existed === false
                    ? 'No key to delete'
                    : existed === undefined
                      ? 'No key is left under this alias'
                      : 'Key pair deleted',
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
              { value: 'mldsa65', label: 'ML-DSA' },
            ]}
          />
        </View>
        <Row
          title="List the supported key types"
          api="getSupportedKeyTypes()"
          onPress={() =>
            run('getSupportedKeyTypes()', async () => {
              const types = await getSupportedKeyTypes();
              return {
                title: types
                  .map((type) => `${type.keyType}: ${type.securityLevel}`)
                  .join(', '),
                data: types,
              };
            })
          }
        />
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
                { fact: plural(aliases.length, 'key') },
                ' found under the aliases this example checks.',
                unread === 0
                  ? ''
                  : unread === 1
                    ? ' One alias could not be read.'
                    : ` ${unread} aliases could not be read.`,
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
        <Group note="getAllKeys() lists the keys under one alias: the one typed in Setup, or the default alias. The count and the tags cover the aliases this example checks: the default alias, the one typed in Setup, those used since the app opened and the two of the group below. A key under another alias is not counted.">
          <Row
            title="List the keys under the alias"
            api="getAllKeys()"
            onPress={() =>
              run('getAllKeys()', async () => {
                const { keys } = await getAllKeys(typed || undefined);
                await readKeys(typed);
                return {
                  title: `${plural(keys.length, 'key')} under ${alias}`,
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
              // A signature of the key that was replaced is of no use now.
              const result = await changing([NO_AUTH_KEY], () =>
                createKeysWithOptions({
                  keyAlias: NO_AUTH_KEY,
                  keyType: 'rsa2048',
                  requireAuthentication: false,
                })
              );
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
              // keyExists() answers no for a key that can't be read too.
              const there = exists || (await scanAlias(NO_AUTH_KEY));
              return {
                ok: exists,
                title: exists
                  ? 'The key exists'
                  : there === false
                    ? 'No key yet'
                    : 'The key could not be read',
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
                // A sign that failed leaves the last signature that was
                // made, which is still the one to check.
                if (result.success && result.signature) {
                  noAuthSignature.current = {
                    value: result.signature,
                    algorithm,
                  };
                }
                // The library refuses an algorithm the key was not made
                // for. On Android that is SHA-512 for a key in StrongBox,
                // or for one made before SHA-512 was supported.
                const refused = result.errorCode === 'UNSUPPORTED_ALGORITHM';
                return {
                  ok: result.success,
                  title: result.success
                    ? 'Signed, no prompt'
                    : refused
                      ? 'This key does not take this algorithm'
                      : 'Not signed',
                  data:
                    refused && Platform.OS === 'android'
                      ? {
                          ...result,
                          hint: 'A key in StrongBox, or one made before SHA-512 was supported, signs with SHA-256 only',
                        }
                      : result,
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
                title: signatureTitle(result),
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
              const result = await changing([BIOMETRIC_KEY], async () => {
                await createKeys(BIOMETRIC_KEY);
                return sign({
                  keyAlias: BIOMETRIC_KEY,
                  data: NO_AUTH_PAYLOAD,
                });
              });
              const refused =
                !result.success &&
                result.errorCode === 'KEY_REQUIRES_AUTHENTICATION';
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
              // deleteKeys() succeeds without a key too, so the row asks
              // first to say whether there was one to delete.
              const before = await Promise.all([
                scanAlias(NO_AUTH_KEY),
                scanAlias(BIOMETRIC_KEY),
              ]);
              await changing([NO_AUTH_KEY, BIOMETRIC_KEY], async () => {
                await deleteKeys(NO_AUTH_KEY);
                await deleteKeys(BIOMETRIC_KEY);
              });
              const none = before.every((there) => there === false);
              return {
                ok: !none,
                title: none
                  ? 'No example keys to delete'
                  : before.includes(true)
                    ? 'Example keys deleted'
                    : 'No example key is left',
              };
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
