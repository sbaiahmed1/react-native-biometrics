# Changelog

## [1.0.0](https://github.com/sbaiahmed1/react-native-biometrics/compare/v0.17.0...v1.0.0) (2026-12-09)

### ⚠ BREAKING CHANGES

* the minimum React Native version is 0.81, and the
minimum Expo SDK is 54.
* React Native 0.81 or newer with the new architecture is
required. On iOS, subscribeToBiometricChanges() no longer starts
detection; call startBiometricChangeDetection() as on Android.

### Features

* **ios:** add Swift Package Manager support ([07313b1](https://github.com/sbaiahmed1/react-native-biometrics/commit/07313b16419110db093371bd59a6c77ccfef47dd))
* remove old architecture support ([a9f9029](https://github.com/sbaiahmed1/react-native-biometrics/commit/a9f90294cd8b1432c9dec3594fe3872a65fe4f6b))
* require React Native 0.81 and Expo SDK 54 ([f2db462](https://github.com/sbaiahmed1/react-native-biometrics/commit/f2db462c8c3b058f0ca85c375a056f7ca392d766))

### Bug Fixes

* address review comments on the SwiftPM setup ([022a63e](https://github.com/sbaiahmed1/react-native-biometrics/commit/022a63e3e32a451bc44615f8eb12ce04d076e3d6))
* **android:** allow opting out of StrongBox at key creation ([ba9aeef](https://github.com/sbaiahmed1/react-native-biometrics/commit/ba9aeef461e50e88c646a211ae1a9a6a967552c5)), closes [#112](https://github.com/sbaiahmed1/react-native-biometrics/issues/112)
* give a clear error instead of crashing on import in Expo Go ([4a24b8a](https://github.com/sbaiahmed1/react-native-biometrics/commit/4a24b8a73dfd7ca02c0a4966a50ab7b80939d52d))
* **plugin:** keep the config plugin output in plugin/build ([48a63fb](https://github.com/sbaiahmed1/react-native-biometrics/commit/48a63fbc16b6e93bc7dfa05f71dc0538e05e53e5))
* stop spurious biometric change events on Android ([b8b13cd](https://github.com/sbaiahmed1/react-native-biometrics/commit/b8b13cd1235430d470ceec3e88f62434eaaffe36))

### Documentation

* drop the web claim for NATIVE_MODULE_UNAVAILABLE ([ac2623a](https://github.com/sbaiahmed1/react-native-biometrics/commit/ac2623a4c4f406058cec7c6d075d02efb1d42f45))
* limit the NATIVE_MODULE_UNAVAILABLE claim to native calls ([da1ca87](https://github.com/sbaiahmed1/react-native-biometrics/commit/da1ca873a8cc53699c96d69c826a3778bb4f9e99))
* link to the React Native SwiftPM guide for migration ([6853fa8](https://github.com/sbaiahmed1/react-native-biometrics/commit/6853fa871094b2efe6ebb4c8d1d49aeb131b52cf))
* name the prompting sign APIs in the StrongBox opt-out note ([109f2d3](https://github.com/sbaiahmed1/react-native-biometrics/commit/109f2d3cebf9c4d798608fa50ed15677ddd81d5d))
* note that a second fingerprint emits no change event on Android ([3828479](https://github.com/sbaiahmed1/react-native-biometrics/commit/38284791da7a523e8ccc6c9ac7ef7d996ff575ae))
* slim the README down to an overview and a docs index ([a3013f4](https://github.com/sbaiahmed1/react-native-biometrics/commit/a3013f4f3ea83506143a2b43756588404416ecef))

Releases before 1.0.0 are documented in the [GitHub releases](https://github.com/sbaiahmed1/react-native-biometrics/releases).
