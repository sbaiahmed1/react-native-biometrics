# Key Alias Security Enhancement

> 📖 This guide is also published at https://sbaiahmed1.github.io/react-native-biometrics/docs/guides/key-alias-security

## Overview

This document describes configurable key aliases in the React Native Biometrics library. It also covers key integrity validation, signature verification and the logging of the library's calls in development builds.

## Default and custom aliases

- **Default Alias**: Key functions that are called without an alias use a default one. `getDefaultKeyAlias()` returns the alias in use. `validateSignature()` is the exception: it has no default, so pass it the alias.
- **Configurable Aliases**: Developers can set custom key aliases for different use cases
- **Scope**: An alias is the name of a key inside the app's own Keystore or Keychain storage. The operating system keeps the keys of different apps apart, with or without a custom alias.

## API Changes

### New Configuration Functions

```typescript
import {
  configure,
  configureKeyAlias,
  getDefaultKeyAlias,
  enableLogging,
  setLogLevel,
  LogLevel,
} from '@sbaiahmed1/react-native-biometrics';

// Configure a custom key alias
await configureKeyAlias('com.myapp.biometric.main');

// Get the current default key alias
const defaultAlias = await getDefaultKeyAlias();

// Configure using a config object. configure() reads keyAlias only.
await configure({
  keyAlias: 'com.myapp.biometric.main'
});

// Turn on the library's logger.
// It records the library's calls in development builds only.
enableLogging(true);
setLogLevel(LogLevel.INFO);
```

### Enhanced Key Management

```typescript
// Create keys with default (configured) alias
const keyResult = await createKeys();
console.log('Public key:', keyResult.publicKey);

// Create keys with a specific alias
await createKeys('com.myapp.biometric.backup');

// Get the key stored under the default (configured) alias.
// getAllKeys() does not list keys that are stored under other aliases.
const defaultKeys = await getAllKeys();
console.log('Keys under the default alias:', defaultKeys.keys.length);

// Delete keys with default (configured) alias
// deleteKeys() resolves with { success: true }, also when no key existed.
// A failed deletion rejects.
const deleteResult = await deleteKeys();
console.log('Deletion success:', deleteResult.success);

// Delete keys with a specific alias
await deleteKeys('com.myapp.biometric.backup');
```

## Default Key Alias Generation

The library uses the default alias when a key function is called without an alias, except for `validateSignature()`, which needs the alias. `getDefaultKeyAlias()` returns the alias in use. Do not hardcode the default alias, because it differs between the platforms.

### iOS
- **Format**: `{bundleId}.ReactNativeBiometricsKey`
- **Example**: `com.mycompany.myapp.ReactNativeBiometricsKey`
- **Storage**: A configured alias is saved in `UserDefaults` and stays in effect after the app restarts

### Android
- **Format**: Version 1.0.0 uses the fixed name `biometric_key`
- **Storage**: A configured alias is saved in `SharedPreferences` and stays in effect after the app restarts

## Migration Guide

### For Existing Apps

1. **Existing keys stay where they are**: Configuring an alias moves no key. A key that was created under another alias is used only when that alias is passed to the key function or set with `configureKeyAlias()`.

2. **Recommended Migration**:
   ```typescript
   const NEW_ALIAS = 'com.myapp.biometric.main';

   // Read the alias in use before the change
   const oldAlias = await getDefaultKeyAlias();
   
   // Migrate once. After the migration, the alias in use is the new one.
   if (oldAlias !== NEW_ALIAS) {
     try {
       // Create the key under the new alias first. failIfExists keeps a key
       // that is already there. Without it, createKeys() replaces that key.
       await createKeysWithOptions({ keyAlias: NEW_ALIAS, failIfExists: true });
     } catch (error) {
       if ((error as { code?: string }).code !== 'KEY_ALREADY_EXISTS') {
         // No key was created. The old alias stays in use, and the next run
         // tries again.
         throw error;
       }
     }

     // Configure the new alias only after a key exists under it
     await configureKeyAlias(NEW_ALIAS);

     // Optionally delete old keys (be careful!)
     // await deleteKeys(oldAlias);
   }
   ```

3. **Gradual Migration**:
   ```typescript
   const NEW_ALIAS = 'com.myapp.biometric.main';
   const aliasInUse = await getDefaultKeyAlias();

   if (aliasInUse !== NEW_ALIAS) {
     // The new alias is not configured yet.
     // Look for a key under the alias in use. keyExists() answers false when
     // the lookup fails, so read the error that getKeyAttributes() reports.
     const oldKey = await getKeyAttributes();

     if (oldKey.error) {
       // The lookup failed. Keep the alias in use and try again later.
       console.log('Could not look for legacy keys:', oldKey.error);
     } else if (oldKey.exists) {
       // Use old keys for now, migrate later
       console.log('Using legacy keys');
     } else {
       // Configure new alias for new installations
       await configureKeyAlias(NEW_ALIAS);
     }
   }
   ```

## Advanced Security Features

### Key Integrity Validation

```typescript
// Make a test signature with the key and verify it.
// A key that requires authentication shows a prompt.
const integrityResult = await validateKeyIntegrity('com.myapp.biometric.main');

if (integrityResult.valid) {
  console.log('Key integrity verified');
  console.log('Hardware-backed:', integrityResult.integrityChecks.hardwareBacked);
  console.log('Key accessible:', integrityResult.integrityChecks.keyAccessible);
  console.log('Signature test:', integrityResult.integrityChecks.signatureTestPassed);
} else {
  // Also reached when there is no key or when the user cancels the prompt
  console.error('Key check did not pass:', integrityResult.error);
}
```

### Signature Verification

```typescript
// Sign a value, then check the signature on the device
const data = 'sensitive transaction data';

// Generate signature. A key that requires authentication shows a prompt.
const signatureResult = await verifyKeySignature('com.myapp.biometric.main', data);
if (signatureResult.success && signatureResult.signature) {
  const signature = signatureResult.signature;
  
  // Later, check the signature with the public key stored on this device
  const validationResult = await validateSignature(
    'com.myapp.biometric.main',
    data,
    signature
  );
  
  if (validationResult.valid) {
    console.log('Signature matches the data');
  } else {
    // The signature does not match, or the check could not run,
    // for example because the key is missing
    console.error('Signature check did not pass:', validationResult.error);
  }
}
```

### Key Attributes and Security Level

```typescript
// Read the algorithm of a key and whether it requires authentication
const keyAttributes = await getKeyAttributes('com.myapp.biometric.main');

if (keyAttributes.exists && keyAttributes.attributes) {
  const attrs = keyAttributes.attributes;
  console.log('Algorithm:', attrs.algorithm);
  console.log('User auth required:', attrs.userAuthenticationRequired);
}

// Read the key size, the security level and the hardware backing
// from validateKeyIntegrity(). It makes a test signature,
// so a key that requires authentication shows a prompt.
const integrity = await validateKeyIntegrity('com.myapp.biometric.main');
console.log('Key size:', integrity.keyAttributes?.keySize);
console.log('Security level:', integrity.keyAttributes?.securityLevel);
console.log('Hardware-backed:', integrity.integrityChecks.hardwareBacked);
```

## Security Best Practices

### 1. Use Descriptive Key Aliases
```typescript
// configureKeyAlias() keeps one alias. Each call replaces the one before.

// Good: Descriptive and app-specific
await configureKeyAlias('com.myapp.biometric.login');

// Avoid: Generic names that do not say what the key is for
// await configureKeyAlias('biometric');
// await configureKeyAlias('key');
```

### 2. Multiple Key Aliases for Different Purposes
```typescript
// Different aliases for different security contexts
const LOGIN_KEY_ALIAS = 'com.myapp.biometric.login';
const PAYMENT_KEY_ALIAS = 'com.myapp.biometric.payment';
const ADMIN_KEY_ALIAS = 'com.myapp.biometric.admin';

// Create keys for different purposes
await createKeys(LOGIN_KEY_ALIAS);
await createKeys(PAYMENT_KEY_ALIAS);
```

### 3. Key Rotation Strategy
```typescript
// Implement secure key rotation with integrity validation
const rotateKeys = async () => {
  const oldAlias = 'com.myapp.biometric.v1';
  const newAlias = 'com.myapp.biometric.v2';
  
  try {
    // Create new keys
    const newKeyResult = await createKeys(newAlias);
    
    // Validate new key integrity
    const integrityCheck = await validateKeyIntegrity(newAlias);
    if (!integrityCheck.valid) {
      throw new Error('New key integrity validation failed');
    }
    
    // Test signature with new key
    const testData = 'key rotation test';
    const signatureTest = await verifyKeySignature(newAlias, testData);
    if (!signatureTest.success) {
      throw new Error('New key signature test failed');
    }
    
    // Persist the new alias only after all validation succeeded
    await configureKeyAlias(newAlias);
    
    // Delete old keys after successful validation
    await deleteKeys(oldAlias);
    
    console.log('Key rotation completed successfully');
  } catch (error) {
    console.error('Key rotation failed:', error);
    // Rollback: point the configured alias back at the old keys, then remove the new keys.
    // (Covers the case where the failure happened after configureKeyAlias(newAlias).)
    await configureKeyAlias(oldAlias);
    await deleteKeys(newAlias);
    throw error;
  }
};
```

## Validation Rules

`configureKeyAlias()` rejects only an empty string, with the message `Key alias cannot be empty`. The error code is `EMPTY_KEY_ALIAS` on iOS and `INVALID_KEY_ALIAS` on Android. If the app needs a format for its aliases, check the alias in the app before the call, because the library does not check its length or its characters.

## Error Handling and Security Monitoring

### Enhanced Error Handling

```typescript
import { configureKeyAlias, enableLogging, logger, getLogs, clearLogs } from '@sbaiahmed1/react-native-biometrics';

const setKeyAlias = async (alias: string) => {
  try {
    await configureKeyAlias(alias);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'EMPTY_KEY_ALIAS' || code === 'INVALID_KEY_ALIAS') {
      // The alias was an empty string.
      // The code is EMPTY_KEY_ALIAS on iOS and INVALID_KEY_ALIAS on Android.
      logger.error('Key alias is empty', 'configureKeyAlias', error as Error);
    } else {
      // Handle other errors
      logger.error('Failed to configure key alias', 'configureKeyAlias', error as Error);
    }
  }
};
```

### Security Event Logging

The JavaScript logger records the library's own calls only in development builds.

```typescript
// Monitor security events
const monitorSecurityEvents = async () => {
  try {
    // Turn on the library's logger
    enableLogging(true);
    
    // Perform security operations
    await createKeys('com.myapp.secure.key');
    const integrity = await validateKeyIntegrity('com.myapp.secure.key');
    
    // Get the entries of these calls. The context of an entry is the name
    // of the library function that was called.
    const logs = getLogs();
    const securityLogs = logs.filter(log => 
      log.context === 'createKeys' ||
      log.context === 'validateKeyIntegrity'
    );
    
    // Send to security monitoring system
    await sendToSecurityMonitoring(securityLogs);
    
    // Clear logs after processing
    clearLogs();
  } catch (error) {
    logger.error('Security monitoring failed', 'monitorSecurityEvents', error as Error);
  }
};
```

## Testing

### Unit Tests
```typescript
// These tests call the native module.
// Run them on a device, an emulator or a simulator.
// Without the native module, every call rejects with
// NATIVE_MODULE_UNAVAILABLE.

// Test key alias validation: the library rejects only an empty alias
it('should reject an empty key alias', async () => {
  await expect(configureKeyAlias('')).rejects.toThrow('Key alias cannot be empty');
});

// Test key isolation
it('should isolate keys by alias', async () => {
  // Keys without an authentication requirement need no enrolled biometric
  await createKeysWithOptions({ keyAlias: 'alias1', requireAuthentication: false });
  await createKeysWithOptions({ keyAlias: 'alias2', requireAuthentication: false });
  
  expect(await keyExists('alias1')).toBe(true);
  expect(await keyExists('alias2')).toBe(true);
  
  await deleteKeys('alias1');
  expect(await keyExists('alias1')).toBe(false);
  expect(await keyExists('alias2')).toBe(true);
});
```

## Performance Considerations

- **Configuration Persistence**: Key alias configuration is persisted locally. iOS loads it once when the module starts, and Android reads it when a key function needs it
- **No Network Calls**: All key alias operations are local
- **Minimal Overhead**: Key alias resolution adds negligible performance overhead

## Security Compliance and Auditing

### Compliance Checklist

```typescript
// Security compliance validation
const validateSecurityCompliance = async (keyAlias: string) => {
  const compliance = {
    keyExists: false,
    hardwareBacked: false,
    integrityValid: false,
    signatureWorking: false,
    userAuthRequired: false,
    securityLevel: 'unknown'
  };
  
  try {
    // Check key existence and the authentication requirement
    const attributes = await getKeyAttributes(keyAlias);
    if (attributes.exists) {
      compliance.keyExists = true;
      compliance.userAuthRequired = attributes.attributes?.userAuthenticationRequired || false;
    }
    
    // Validate key integrity. This makes a test signature,
    // so a key that requires authentication shows a prompt.
    const integrity = await validateKeyIntegrity(keyAlias);
    compliance.integrityValid = integrity.valid === true;
    compliance.signatureWorking = integrity.integrityChecks.signatureTestPassed;
    compliance.hardwareBacked = integrity.integrityChecks.hardwareBacked;
    compliance.securityLevel = integrity.keyAttributes?.securityLevel || 'unknown';
    
    return compliance;
  } catch (error) {
    logger.error('Security compliance check failed', 'validateSecurityCompliance', error as Error);
    return compliance;
  }
};
```

### Audit Trail

```typescript
import { getLogs, logger, LogLevel, type LogEntry } from '@sbaiahmed1/react-native-biometrics';

// getAllKeys() returns only the key under one alias and cannot list
// the app's keys. Keep the aliases that the app uses in a list.
const KEY_ALIASES = ['com.myapp.biometric.login', 'com.myapp.biometric.payment'];

type Compliance = Awaited<ReturnType<typeof validateSecurityCompliance>>;

// Generate security audit report
const generateSecurityAudit = async () => {
  const audit = {
    timestamp: new Date().toISOString(),
    keys: [] as { alias: string; compliance: Compliance }[],
    securityEvents: [] as LogEntry[],
    complianceStatus: 'unknown'
  };
  
  try {
    // Check every alias that the app uses
    for (const alias of KEY_ALIASES) {
      const compliance = await validateSecurityCompliance(alias);
      audit.keys.push({
        alias,
        compliance
      });
    }
    
    // Get the warning and error entries.
    // The library records its own calls in development builds only.
    const logs = getLogs();
    audit.securityEvents = logs.filter(log => 
      log.level === LogLevel.ERROR || log.level === LogLevel.WARN
    );
    
    // Determine overall compliance status.
    // Note: every() returns true for an empty array, so treat "no keys" as its own status.
    const allCompliant = audit.keys.length > 0 && audit.keys.every(key => 
      key.compliance.keyExists && 
      key.compliance.hardwareBacked && 
      key.compliance.integrityValid &&
      key.compliance.signatureWorking &&
      key.compliance.userAuthRequired
    );
    
    audit.complianceStatus =
      audit.keys.length === 0
        ? 'no-keys-audited'
        : allCompliant
          ? 'compliant'
          : 'non-compliant';
    
    return audit;
  } catch (error) {
    logger.error('Security audit generation failed', 'generateSecurityAudit', error as Error);
    return audit;
  }
};
```

## Future Enhancements

1. **Key Alias Encryption**: Encrypt key alias configuration in storage
2. **Automatic Key Rotation**: Scheduled key rotation policies with integrity validation
3. **Advanced Audit Logging**: Comprehensive security event logging with tamper detection
4. **Remote Security Policies**: Support for remote security configuration and compliance policies
5. **Key Alias Templates**: Predefined templates for industry-specific security requirements
6. **Biometric Template Protection**: Enhanced protection for biometric template data
7. **Multi-Factor Key Validation**: Combine multiple validation methods for enhanced security
8. **Real-time Security Monitoring**: Live monitoring of key integrity and usage patterns