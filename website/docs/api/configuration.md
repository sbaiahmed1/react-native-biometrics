---
title: Configuration Methods
sidebar_label: Configuration
---

## `configureKeyAlias()`

Sets the alias that key functions use when the caller passes none. The alias is saved on the device and stays in effect after the app restarts. The promise rejects when the alias is an empty string, with the code `EMPTY_KEY_ALIAS` on iOS and `INVALID_KEY_ALIAS` on Android.

```typescript
const configureKeyAlias = (keyAlias: string): Promise<void> => {
};
```

```javascript
import { configureKeyAlias } from '@sbaiahmed1/react-native-biometrics';

// Configure a custom key alias
await configureKeyAlias('com.myapp.biometric.main');
```

## `getDefaultKeyAlias()`

Returns the alias that key functions use when the caller passes none. After `configureKeyAlias()`, it returns the configured alias. Without a configured alias, it returns the platform default. On iOS the default is `<bundle id>.ReactNativeBiometricsKey`. On Android, version 1.0.0 uses the fixed name `biometric_key`.

```javascript
import { getDefaultKeyAlias } from '@sbaiahmed1/react-native-biometrics';

const defaultAlias = await getDefaultKeyAlias();
console.log('Current key alias:', defaultAlias);
```

## `configure()`

Configures the library with a configuration object. `configure()` reads `keyAlias` only. With a non-empty `keyAlias`, it has the same effect as `configureKeyAlias()`. With an empty `keyAlias` or none, it resolves and does not change the alias.

```typescript
const configure = (config: BiometricConfig): Promise<void> => {
};
```

```javascript
import { configure } from '@sbaiahmed1/react-native-biometrics';

await configure({
  keyAlias: 'com.myapp.biometric.main'
});
```
