// Copies the code both packages share into this folder, as read-only files that Git ignores.
import {
  chmodSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(here, '../..');
const kotlin = 'android/src/main/java/com/sbaiahmed1/reactnativebiometrics';

// Every Swift file in /ios is shared. React Native's side there is Objective-C++.
const swift = readdirSync(join(root, 'ios')).filter((file) =>
  file.endsWith('.swift')
);
const files = new Map([
  ...swift.map((file) => [`ios/${file}`, `core/ios/${file}`]),
  ...['HostTypes', 'ReactNativeBiometricsSharedImpl', 'Utils'].map((name) => [
    `${kotlin}/${name}.kt`,
    `core/android/${name}.kt`,
  ]),
  ...['index.tsx', 'logger.ts', 'types.ts'].map((file) => [
    `src/${file}`,
    `src/${file}`,
  ]),
]);
const importsReactNative =
  /^\s*(import\s+(com\.facebook\.react|React)\b|.*\bfrom\s+['"]react-native['"])/m;

function read(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

for (const folder of ['core/ios', 'core/android']) {
  mkdirSync(join(here, folder), { recursive: true });
  for (const file of readdirSync(join(here, folder))) {
    const isShared = Array.from(files.values()).includes(`${folder}/${file}`);
    if (!isShared) rmSync(join(here, folder, file));
  }
}
for (const [source, target] of files) {
  const contents = readFileSync(join(root, source), 'utf8');
  if (importsReactNative.test(contents))
    throw new Error(
      `${source} imports React Native. Code shared with NitroUI must not.`
    );
  const copy = `// Copied from /${source} by scripts/sync-core.mjs. Edit that file.\n${contents}`;
  const path = join(here, target);
  // An unchanged file keeps its timestamp, so syncing does not force a native rebuild.
  if (read(path) === copy) continue;
  rmSync(path, { force: true });
  writeFileSync(path, copy);
  chmodSync(path, 0o444);
}
