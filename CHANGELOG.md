# Changelog

## [1.1.0](https://github.com/sbaiahmed1/react-native-biometrics/compare/v1.0.1...v1.1.0) (2027-01-01)

### Features

* add getSupportedKeyTypes() to list the key types a device can create ([01bd63e](https://github.com/sbaiahmed1/react-native-biometrics/commit/01bd63e6863bfa56ae7c5757d5e05b28401be1bb))
* add the mldsa65 key type for post-quantum signatures ([dcaf7bc](https://github.com/sbaiahmed1/react-native-biometrics/commit/dcaf7bc87705407fd69b5a62da67356f635ed6a8))

### Bug Fixes

* **ios:** keep an ML-DSA key that cannot be read during a replacement ([0ac3508](https://github.com/sbaiahmed1/react-native-biometrics/commit/0ac3508248f4296d980adaad447557318643ed29))
* **ios:** let the Keychain refuse a second ML-DSA key with failIfExists ([f975cfc](https://github.com/sbaiahmed1/react-native-biometrics/commit/f975cfce5e4515166534f53f9068ef7f689ff483))
* **ios:** report a damaged ML-DSA key as existing ([c2f101e](https://github.com/sbaiahmed1/react-native-biometrics/commit/c2f101ea848256b79245be8a91dca3bf434cca99))
* **ios:** report a failed Keychain lookup instead of an existing key ([3cb4a67](https://github.com/sbaiahmed1/react-native-biometrics/commit/3cb4a67da8b1491c20f3f8dd34f7ab513ffe7482))
* keep the old key when Keystore refuses an ML-DSA key ([ef1c024](https://github.com/sbaiahmed1/react-native-biometrics/commit/ef1c024e98be49551fcbaabe6859912b1a8fdb83))
* restore the old ML-DSA key when a replacement is undone ([b87a3a9](https://github.com/sbaiahmed1/react-native-biometrics/commit/b87a3a9a1043f439810ddf34caa910808928d5ee))

## [1.0.1](https://github.com/sbaiahmed1/react-native-biometrics/compare/v1.0.0...v1.0.1) (2026-12-31)

### Features

* add an agent skill for coding agents ([63620df](https://github.com/sbaiahmed1/react-native-biometrics/commit/63620df501da422f61aa0482a4bfeef45bbef1fc))
* add isKeyValid() to check a key without prompting ([223f00e](https://github.com/sbaiahmed1/react-native-biometrics/commit/223f00ece5c9c5e7411600e027699fa774cb55c0)), closes [#128](https://github.com/sbaiahmed1/react-native-biometrics/issues/128)

### Bug Fixes

* **android:** depend on the stable androidx.biometric 1.4.0 ([0c1ed88](https://github.com/sbaiahmed1/react-native-biometrics/commit/0c1ed8820a2f1b92310f7f8ed7415b386a39f52f))
* **example:** claim only what a result establishes ([32b762f](https://github.com/sbaiahmed1/react-native-biometrics/commit/32b762f103f32f56ffeb8c8d8e6783a426c398d1))
* **example:** close the gaps the second review found ([6bb10e1](https://github.com/sbaiahmed1/react-native-biometrics/commit/6bb10e12bfb5829c3245aace73fce5282c1eca45))
* **example:** confirm a missing key before saying so ([b08a21f](https://github.com/sbaiahmed1/react-native-biometrics/commit/b08a21f80cf0aa15140cc8d533a9cfd55c3f57a1))
* **example:** correct what the example reports and reads ([cb3f689](https://github.com/sbaiahmed1/react-native-biometrics/commit/cb3f689de621e55c670ec2874a46df8d001e2309))
* **example:** keep failures apart from answers ([c31b36d](https://github.com/sbaiahmed1/react-native-biometrics/commit/c31b36d94342e2b30a6516c194453ddfd0567722))
* **example:** leave out what a flag does not say ([2f3cca1](https://github.com/sbaiahmed1/react-native-biometrics/commit/2f3cca1c571e2bb518dfd26d9c356b2130054671))
* **example:** list the hook details of the integrity result ([71707ea](https://github.com/sbaiahmed1/react-native-biometrics/commit/71707ea3985cbaaa587005ea9236d3d641bece9e))
* **example:** name the lock, and read the keys after a failed change ([08d49ba](https://github.com/sbaiahmed1/react-native-biometrics/commit/08d49bacbaa37fb2275fac76a513b72c8f50e2c2))
* **example:** read the alias before acting on it ([c3e9c10](https://github.com/sbaiahmed1/react-native-biometrics/commit/c3e9c1044d1cd0ab357ad1f46bdf45e1afca55c8))
* **example:** say only what a result shows, on both platforms ([0f5ab8a](https://github.com/sbaiahmed1/react-native-biometrics/commit/0f5ab8a7cac85bd188f07722845b1800cba87f75))
* **example:** show a check as a fact only where it is one ([2bc52e9](https://github.com/sbaiahmed1/react-native-biometrics/commit/2bc52e9adb2b80a5e16161d2f3199bec40a452c6))
* **example:** show the Debug results under their own names ([71f2e54](https://github.com/sbaiahmed1/react-native-biometrics/commit/71f2e54f47efa54c0fd807de4ad99a6e6509f3bb))
* **example:** treat what could not be read as unknown ([172fc3f](https://github.com/sbaiahmed1/react-native-biometrics/commit/172fc3fe5905c136867afb560124997b4d405278))
* **ios:** let isKeyValid() find the enrollment record after a reinstall ([66b1b5d](https://github.com/sbaiahmed1/react-native-biometrics/commit/66b1b5d05c2cafa56fddb08b55f24e3ec40b87b1))
* **ios:** reject isKeyValid() on unreadable enrollment, ignore another key's record ([974600a](https://github.com/sbaiahmed1/react-native-biometrics/commit/974600a68ae38465a4599d4a5c268b34c5c5c0a5))
* point the podspec and the issue links at this repository ([0b5c963](https://github.com/sbaiahmed1/react-native-biometrics/commit/0b5c9630ad53c303f96858e8f89f9dfa3a9134aa))
* reject isKeyValid() when Keystore fails to look up the alias ([181b259](https://github.com/sbaiahmed1/react-native-biometrics/commit/181b25917245ef6dbe63bae79c186a8b2e3e323a))

### Documentation

* add the tools that render the demo film ([e01eb8a](https://github.com/sbaiahmed1/react-native-biometrics/commit/e01eb8a7e02b0ebc705f1dc28e1dacbf7eb2254c))
* ask for tests on both platforms for code changes only ([c35d76d](https://github.com/sbaiahmed1/react-native-biometrics/commit/c35d76dd64617b5c86f25c16add8c02b046dbd26))
* bound the frame rate of a GIF and the frames of a render ([3e02f08](https://github.com/sbaiahmed1/react-native-biometrics/commit/3e02f0825126e0ed1103c04ee8714e3a73f16474))
* check every input and every step of the film tools ([1221de2](https://github.com/sbaiahmed1/react-native-biometrics/commit/1221de2ad25435872867a89e627650336900acd3))
* correct the comments on fallbackUsed and Android key storage ([c0ed51c](https://github.com/sbaiahmed1/react-native-biometrics/commit/c0ed51c387f8605b0a2d28a35e3cb74ee0f6b024))
* correct the comments on the public API ([a1c57f3](https://github.com/sbaiahmed1/react-native-biometrics/commit/a1c57f33bbd8707c770492ba0cd4e4c6e96fa9e3))
* correct the pages on the points raised in review ([178725b](https://github.com/sbaiahmed1/react-native-biometrics/commit/178725bb8e043b838dc784c810e1de3bff4d4501))
* correct the pages where they disagreed with the code ([f57b9f1](https://github.com/sbaiahmed1/react-native-biometrics/commit/f57b9f18e38855d1af23e18f46950dec307d94c4))
* describe the sections of the new example app ([98f39b5](https://github.com/sbaiahmed1/react-native-biometrics/commit/98f39b557f38cbad30e565c965de9ddb71dc12be))
* **example:** retake the Authenticate screenshots ([2b86331](https://github.com/sbaiahmed1/react-native-biometrics/commit/2b863315de5414c62d51c3314980b97ea682b0fb))
* **example:** say what the example covers, and no more ([aab1cf3](https://github.com/sbaiahmed1/react-native-biometrics/commit/aab1cf3263002ec4a808e154a406afd2761998fa))
* **example:** show the four sections in the README ([57da096](https://github.com/sbaiahmed1/react-native-biometrics/commit/57da0962abc631dc681deaa8dec1f32263b747d7))
* give each GIF frame a delay in whole hundredths ([472567b](https://github.com/sbaiahmed1/react-native-biometrics/commit/472567b2551343d500480266c64fb32e19509cba))
* keep the old demo GIFs until the next release ([351f5ca](https://github.com/sbaiahmed1/react-native-biometrics/commit/351f5ca5da71b34a617966ec09e6c304c7d1b9f2))
* let Chrome choose the port of a render ([500b3ca](https://github.com/sbaiahmed1/react-native-biometrics/commit/500b3cacb01b71ce7327b51b3df8f51b59655833))
* list the key that never had an enrollment record on iOS ([9d91a21](https://github.com/sbaiahmed1/react-native-biometrics/commit/9d91a21231a40a8336ffe5c2cfb6be8cf95a4eea))
* name the root compileSdkVersion as the value to raise ([ec93363](https://github.com/sbaiahmed1/react-native-biometrics/commit/ec93363c89b2d8635c8c6fe304a6b102f0dd02c4))
* refuse numbers the film tools cannot use ([4c895ce](https://github.com/sbaiahmed1/react-native-biometrics/commit/4c895cee1b046207fcee37040f65bd964918b92e))
* rework the README and replace the demo GIFs ([ff95894](https://github.com/sbaiahmed1/react-native-biometrics/commit/ff95894ba1cefb23675ae1ba16b088f0bb1d3ca6))
* say how to install and use the agent skill ([5f7c054](https://github.com/sbaiahmed1/react-native-biometrics/commit/5f7c054b2110c0933c8d3dbca9523ab79e026f83))
* say when isKeyValid() has no enrollment record on iOS ([0d1e74d](https://github.com/sbaiahmed1/react-native-biometrics/commit/0d1e74d699e9864b6b3db860bea872fa6bf3bee3))
* say when the synced skill has to be synced again ([0aaeded](https://github.com/sbaiahmed1/react-native-biometrics/commit/0aaeded134a9bf02d1645ed8e23d3fb9b4f25e78))
* say which call sets fallbackUsed ([5bca73d](https://github.com/sbaiahmed1/react-native-biometrics/commit/5bca73d903c93c72a88a32c7cd136a6831cc39ea))
* say which codes isKeyValid() rejects with on iOS ([fff9eb8](https://github.com/sbaiahmed1/react-native-biometrics/commit/fff9eb899469fcabc93882e942aa9d23fb621c46))
* simplify the alias migration sample and qualify StrongBox use ([ec725cc](https://github.com/sbaiahmed1/react-native-biometrics/commit/ec725cc53bdad7348c3c052582f5617eda1fb6f8))
* **skill:** approve only with a key the server stored ([0123d37](https://github.com/sbaiahmed1/react-native-biometrics/commit/0123d3725e5ef6e5710ab4c0cd02b41f08da9bc7))
* **skill:** correct cancelLabel on Android and the meaning of isKeyValid ([04fc48b](https://github.com/sbaiahmed1/react-native-biometrics/commit/04fc48b753ae4d4298b6a47c0d83f453b09a8668))
* **skill:** correct the skill on the points raised in review ([30ba4fa](https://github.com/sbaiahmed1/react-native-biometrics/commit/30ba4faef9cefd6bd95c3f926f45fd9cd4b08059))
* **skill:** correct the skill where it disagreed with the code ([ea8f325](https://github.com/sbaiahmed1/react-native-biometrics/commit/ea8f325847a012f840d11b9fde0ddfa8d0a76272))
* **skill:** give each alias its own queue and record ([cd779f3](https://github.com/sbaiahmed1/react-native-biometrics/commit/cd779f385967e30cc9c74c7ea86c629c0189d276))
* **skill:** keep server requests from holding up the prompt queue ([0362db5](https://github.com/sbaiahmed1/react-native-biometrics/commit/0362db59d6340c35016ce18e8fb2121eb60bc22f))
* **skill:** keep the key when a registration gets no answer ([38b51ad](https://github.com/sbaiahmed1/react-native-biometrics/commit/38b51adea21d9fc4e529c325567a8ed3c9fe9a3f))
* **skill:** let a second enrollment call join the first ([e0c5992](https://github.com/sbaiahmed1/react-native-biometrics/commit/e0c5992e4893a7d1439aed3aad5cf0905ff08233))
* **skill:** limit the Android signing codes to biometric-only keys ([9256216](https://github.com/sbaiahmed1/react-native-biometrics/commit/9256216b02309fa96e5e781c1a0aaca769be3842))
* **skill:** limit the iOS prompt codes to biometric-only prompts ([1675611](https://github.com/sbaiahmed1/react-native-biometrics/commit/16756111999d6d52224654386ed7f7205fe678fa))
* **skill:** limit the SHA-512 case of useStrongBox to prompt-free keys ([f4678ba](https://github.com/sbaiahmed1/react-native-biometrics/commit/f4678ba1dbd63130862a1049d93a27e872a9f53c))
* **skill:** one prompt at a time, and a challenge only when it is used ([7883be5](https://github.com/sbaiahmed1/react-native-biometrics/commit/7883be502aec85e134a1bee34f9b71367d396b94))
* **skill:** run enrollments and approvals one after another ([a527d84](https://github.com/sbaiahmed1/react-native-biometrics/commit/a527d842110fad93117d66ba303e975995368510))
* **skill:** say only what a check or a signature shows ([7fa0d98](https://github.com/sbaiahmed1/react-native-biometrics/commit/7fa0d98bb7e2ad2f41278a43fc9dac0ac004d435))
* **skill:** say which iOS call sends which code ([6a8ce72](https://github.com/sbaiahmed1/react-native-biometrics/commit/6a8ce726dd74fcf55b954753458810f082321503))
* **skill:** settle a registration with no answer before a new key ([fc29a80](https://github.com/sbaiahmed1/react-native-biometrics/commit/fc29a80e0555d3f194026d2f729f6f2dc141fb96))
* **skill:** sign a server challenge when a key is enrolled ([7a0b053](https://github.com/sbaiahmed1/react-native-biometrics/commit/7a0b053705d50c60774e95b0c9e8cc34280ee0c1))
* **skill:** treat a prompt that timed out as a failure ([76f05cb](https://github.com/sbaiahmed1/react-native-biometrics/commit/76f05cb7cbba38f3065a7399830dbdc1edecc505))
* state the Android SDK versions that the library needs ([1466609](https://github.com/sbaiahmed1/react-native-biometrics/commit/14666092352c20e62187cb082539d7a753ab5128))
* stop the film tools when a step fails ([7334c42](https://github.com/sbaiahmed1/react-native-biometrics/commit/7334c4219233d93659db9443c37e4daab1cfc913))
* swap the new film into place in one step ([479a3d7](https://github.com/sbaiahmed1/react-native-biometrics/commit/479a3d741a04fb1ffc739e400dc06f58df344bfc))
* take isKeyValid() out of the list that rejects with KEY_NOT_FOUND ([f1abc33](https://github.com/sbaiahmed1/react-native-biometrics/commit/f1abc3329cc55186b341d5eab856ea81d7aac4db))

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
