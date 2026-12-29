---
title: Device Security
---

## `getDeviceIntegrityStatus()`

Checks the integrity and security status of the device, including detection of compromised devices (rooted/jailbroken) and active runtime instrumentation (Frida/Xposed).

```typescript
const getDeviceIntegrityStatus = (): Promise<DeviceIntegrityResult> => {
};

type DeviceIntegrityResult = {
  // Platform-specific properties
  isRooted?: boolean;           // 🤖 ANDROID ONLY: Whether device is rooted
  isJailbroken?: boolean;       // 🍎 iOS ONLY: Whether device is jailbroken
  isKeyguardSecure?: boolean;   // 🤖 ANDROID ONLY: Whether device lock is secure
  hasSecureHardware?: boolean;  // 🤖 ANDROID ONLY: false when Android reports that strong biometrics need a security update, or when the check failed

  // Cross-platform properties
  hasRuntimeHooks?: boolean;    // 🤖🍎 Whether a sign of an instrumentation framework was found: a hooking library loaded in the process, a Frida server or gadget file (Android only), or a listener on the default frida-server port
  isDebuggerAttached?: boolean; // 🤖🍎 Whether a debugger is attached — informational only, does NOT affect isCompromised (debuggers are routine in development)
  runtimeHookDetails?: {        // 🤖🍎 Per-framework breakdown of the hook detection
    fridaDetected: boolean;     // 🤖 Frida files, mapped Frida libraries, or the default server port detected. 🍎 Frida, Substrate or Cycript libraries, or the default server port detected
    xposedDetected?: boolean;   // 🤖 ANDROID ONLY: Xposed/EdXposed/LSPosed/Substrate detected
  };
  isCompromised: boolean;       // 🍎 A jailbreak or runtime hooks were detected. 🤖 Root or runtime hooks were detected, the device has no secure screen lock, hasSecureHardware is false, or the check failed (always present)
  riskLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';  // 🍎 'HIGH' or 'NONE'. 🤖 'HIGH' for root or runtime hooks, 'MEDIUM' for no secure screen lock, 'LOW' when hasSecureHardware is false, 'UNKNOWN' when the check failed (always present)
  error?: string;               // 🤖 ANDROID ONLY: Error message when the check failed. The promise still resolves, with isCompromised: true and riskLevel: 'UNKNOWN'
}
```

:::note
**Runtime hook detection is best-effort.** Detected hooks set `isCompromised: true` and `riskLevel: 'HIGH'`, but a negative result is not proof of integrity: an attacker who already controls the runtime can hook the detection itself, rename binaries, or move frida-server off its default port. These checks raise the bar — for server-verifiable integrity signals, pair them with [Play Integrity](https://developer.android.com/google/play/integrity) (Android) and [App Attest](https://developer.apple.com/documentation/devicecheck) (iOS).

On Android, the frida-server port probe requires the host app to hold `android.permission.INTERNET`, which virtually all React Native apps do and which the library does not declare for you. Without the permission, that probe fails silently and does not detect a listener. On the iOS **Simulator**, the checks see the Mac. The file checks read the Mac's file system, where paths such as `/bin/bash` exist, so `isJailbroken` can be `true` on a Simulator. Localhost is shared with the macOS host, so a `frida-server` running on your Mac registers as a hook inside the Simulator. On an Android emulator, `isRooted` is `true` when the system image sets `ro.debuggable=1`, as many emulator images do. Verify the result on a physical device.
:::

**Example:**

```javascript
import { getDeviceIntegrityStatus } from '@sbaiahmed1/react-native-biometrics';

const checkDeviceSecurity = async () => {
  try {
    const status = await getDeviceIntegrityStatus();

    if (status.error) {
      // Android ONLY: the check itself failed. The result has
      // isCompromised: true and riskLevel: 'UNKNOWN'.
      console.warn('💥 Device integrity check failed:', status.error);
      return false;
    }

    if (status.isRooted || status.isJailbroken || status.hasRuntimeHooks) {
      console.warn('⚠️ Device security compromised!');
      console.log('Risk level:', status.riskLevel);

      if (status.isRooted) {
        // Android ONLY
        console.log('📱 Device is rooted');
      }

      if (status.isJailbroken) {
        // IOS ONLY
        console.log('📱 Device is jailbroken');
      }

      if (status.hasRuntimeHooks) {
        console.log('🪝 Runtime instrumentation detected:', status.runtimeHookDetails);
      }

      // Handle compromised device (e.g., restrict functionality)
      return false;
    } else if (status.isCompromised) {
      // Android ONLY: the device has no secure screen lock (riskLevel 'MEDIUM')
      // or hasSecureHardware is false (riskLevel 'LOW')
      console.log('⚠️ Device is less secure. Risk level:', status.riskLevel);
      return false;
    } else {
      console.log('✅ Device security intact');
      console.log('Risk level:', status.riskLevel);
      return true;
    }
  } catch (error) {
    // The call rejects when the native module is not available
    console.error('💥 Device integrity check could not run:', error);
    return false;
  }
};
```

**Platform Compatibility:**

| Property | Android | iOS | Description |
|----------|---------|-----|-------------|
| `isRooted` | ✅ | ❌ | Detects if Android device is rooted |
| `isJailbroken` | ❌ | ✅ | Detects if iOS device is jailbroken |
| `isKeyguardSecure` | ✅ | ❌ | Checks if device lock screen is secure |
| `hasSecureHardware` | ✅ | ❌ | `false` when Android reports that strong biometrics need a security update, or when the check failed |
| `hasRuntimeHooks` | ✅ | ✅ | A sign of an instrumentation framework was found |
| `isDebuggerAttached` | ✅ | ✅ | A debugger is attached. It does not change `isCompromised` |
| `runtimeHookDetails` | ✅ | ✅ | `fridaDetected` on both platforms, `xposedDetected` on Android only |
| `isCompromised` | ✅ | ✅ | On iOS, a jailbreak or runtime hooks were detected. On Android, root or runtime hooks were detected, the device has no secure screen lock, `hasSecureHardware` is `false`, or the check failed |
| `riskLevel` | ✅ | ✅ | On iOS, `'HIGH'` or `'NONE'`. On Android, `'HIGH'` for root or runtime hooks, `'MEDIUM'` for no secure screen lock, `'LOW'` when `hasSecureHardware` is `false`, and `'UNKNOWN'` when the check failed |
| `error` | ✅ | ❌ | Error message when the check failed. The promise still resolves |

To learn whether a key is hardware-backed, read `integrityChecks.hardwareBacked` from `validateKeyIntegrity()`.

**Security Considerations:**

- Device integrity checks are not foolproof and can be bypassed by sophisticated attackers
- Use this as an additional security layer, not as the sole security measure
- Consider implementing server-side validation for critical operations
- The risk level assessment helps you make informed decisions about feature restrictions
- Platform-specific properties (`isRooted`/`isJailbroken`) will be `undefined` on the opposite platform
