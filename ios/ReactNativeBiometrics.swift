import Foundation
import LocalAuthentication
import Security
import CryptoKit
import CryptoTokenKit
import UIKit

/// Native implementation behind the `ReactNativeBiometrics` TurboModule.
/// `ReactNativeBiometrics.mm` owns one instance and forwards every call here,
/// so this file stays free of React Native types.
@objc(ReactNativeBiometricsImpl)
public class ReactNativeBiometricsImpl: NSObject {

  /// Set by the TurboModule; called with the `onBiometricChange` event body.
  @objc public var onBiometricChange: (([String: Any]) -> Void)?


  private var configuredKeyAlias: String?
  private var biometricChangeObserver: NSObjectProtocol?
  private var lastBiometricState: BiometricState?

  private struct BiometricState {
    let available: Bool
    let biometryType: String
    let enrolledCount: Int
    let domainState: Data?
  }

  @objc public override init() {
    super.init()
    // Load configured key alias from UserDefaults
    configuredKeyAlias = UserDefaults.standard.string(forKey: "ReactNativeBiometricsKeyAlias")
  }

  deinit {
    if let observer = biometricChangeObserver {
      NotificationCenter.default.removeObserver(observer)
    }
  }
  
  private func getKeyAlias(_ customAlias: String? = nil) -> String {
    return generateKeyAlias(customAlias: customAlias, configuredAlias: configuredKeyAlias)
  }

  private func biometricDomainStateStorageKey(for keyTag: String) -> String {
    return "ReactNativeBiometricsDomainState.\(keyTag)"
  }

  private func clearStoredBiometricDomainState(for keyTag: String) {
    UserDefaults.standard.removeObject(forKey: biometricDomainStateStorageKey(for: keyTag))
    removeBiometricDomainStateKeychainCopy(for: keyTag)
  }

  private func persistCurrentBiometricDomainState(for keyTag: String) {
    let context = LAContext()
    var error: NSError?

    guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error),
          let domainState = context.evaluatedPolicyDomainState else {
      clearStoredBiometricDomainState(for: keyTag)
      return
    }

    UserDefaults.standard.set(
      domainState.base64EncodedString(),
      forKey: biometricDomainStateStorageKey(for: keyTag)
    )
    writeBiometricDomainStateKeychainCopy(
      domainState,
      keyFingerprint: keyFingerprintWithoutInteraction(for: keyTag),
      for: keyTag
    )
  }

  private func hasBiometricDomainStateChanged(for keyTag: String) -> Bool {
    guard let storedDomainStateBase64 = UserDefaults.standard.string(
      forKey: biometricDomainStateStorageKey(for: keyTag)
    ),
    let storedDomainState = Data(base64Encoded: storedDomainStateBase64) else {
      // Keys that do not use .biometryCurrentSet intentionally do not store domain state.
      return false
    }

    let context = LAContext()
    var error: NSError?

    let canEvaluate = context.canEvaluatePolicy(
      .deviceOwnerAuthenticationWithBiometrics,
      error: &error
    )

    if !canEvaluate {
      switch error.flatMap({ LAError.Code(rawValue: $0.code) }) {
      case .biometryNotEnrolled:
        return true
      case .biometryLockout:
        return false
      default:
        return false
      }
    }

    guard let currentDomainState = context.evaluatedPolicyDomainState else {
      return true
    }

    return storedDomainState != currentDomainState
  }

  // MARK: - Keychain copy of the enrollment record
  //
  // A key created with .biometryCurrentSet stops working when the enrolled
  // biometric set changes, and the Keychain does not report that without a
  // prompt. The domain state at creation is therefore recorded in UserDefaults
  // and compared with the current one.
  //
  // An uninstall clears UserDefaults but keeps the key, which then has no
  // record. The Keychain copy below stays with the key. Only isKeyValid() uses
  // it, and it decides the result only when UserDefaults has no record. The
  // signing path and validateKeyIntegrity() read UserDefaults alone, as before.
  //
  // The copy is found by alias, so it also names the key it was written for:
  // a copy that a failed delete or update left behind must not describe the
  // key that replaced it.

  private enum BiometricDomainStateCopy {
    /// keyFingerprint is nil when the Keychain did not hand out the key
    /// without authentication at the time the copy was written.
    case found(domainState: Data, keyFingerprint: Data?)
    case none
    /// The Keychain could not say whether a copy exists.
    case unreadable(OSStatus)
  }

  private enum BiometricEnrollmentCheck {
    case unchanged
    case changed
    /// The record or the current enrollment could not be read.
    case unknown(ReactNativeBiometricsError)
  }

  private func biometricDomainStateKeychainQuery(for keyTag: String) -> [String: Any] {
    return [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "ReactNativeBiometricsDomainState",
      kSecAttrAccount as String: keyTag
    ]
  }

  private func biometricDomainStateKeychainCopy(for keyTag: String) -> BiometricDomainStateCopy {
    var query = biometricDomainStateKeychainQuery(for: keyTag)
    query[kSecReturnData as String] = true
    query[kSecReturnAttributes as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne

    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)

    switch status {
    case errSecSuccess:
      guard let item = result as? [String: Any],
            let domainState = item[kSecValueData as String] as? Data else {
        return .unreadable(errSecDecode)
      }
      // An empty copy stands for "no record": see removeBiometricDomainStateKeychainCopy.
      if domainState.isEmpty {
        return .none
      }
      let keyFingerprint = item[kSecAttrGeneric as String] as? Data
      return .found(
        domainState: domainState,
        keyFingerprint: keyFingerprint?.isEmpty == false ? keyFingerprint : nil
      )
    case errSecItemNotFound:
      return .none
    default:
      return .unreadable(status)
    }
  }

  /// Writes the Keychain copy of the record together with the fingerprint of
  /// the key it describes. A failure is only logged: the UserDefaults record
  /// still covers this install, and key creation must not fail because of the
  /// copy.
  private func writeBiometricDomainStateKeychainCopy(
    _ domainState: Data,
    keyFingerprint: Data?,
    for keyTag: String
  ) {
    let query = biometricDomainStateKeychainQuery(for: keyTag)
    let values: [String: Any] = [
      kSecValueData as String: domainState,
      kSecAttrGeneric as String: keyFingerprint ?? Data()
    ]

    var status = SecItemUpdate(query as CFDictionary, values as CFDictionary)

    if status == errSecItemNotFound {
      var attributes = query.merging(values) { _, new in new }
      // Not a secret, and device-bound like the keys it describes.
      attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      status = SecItemAdd(attributes as CFDictionary, nil)
    }

    if status != errSecSuccess {
      ReactNativeBiometricDebug.debugLog("Could not write the enrollment record to the Keychain for keyTag \(keyTag): status \(status)")
    }
  }

  /// Deletes the Keychain copy. If the delete fails, the copy is emptied
  /// instead, which reads as "no record".
  private func removeBiometricDomainStateKeychainCopy(for keyTag: String) {
    let status = SecItemDelete(biometricDomainStateKeychainQuery(for: keyTag) as CFDictionary)
    if status != errSecSuccess && status != errSecItemNotFound {
      ReactNativeBiometricDebug.debugLog("Could not delete the enrollment record from the Keychain for keyTag \(keyTag): status \(status)")
      writeBiometricDomainStateKeychainCopy(Data(), keyFingerprint: nil, for: keyTag)
    }
  }

  /// SHA-256 of the public key, which identifies one generation of a key.
  private func keyFingerprint(of keyRef: SecKey) -> Data? {
    guard let publicKey = SecKeyCopyPublicKey(keyRef),
          let publicKeyData = SecKeyCopyExternalRepresentation(publicKey, nil) as Data? else {
      return nil
    }
    return Data(SHA256.hash(data: publicKeyData))
  }

  /// The fingerprint of the key under keyTag, or nil when the Keychain does not
  /// hand out the key without authentication.
  private func keyFingerprintWithoutInteraction(for keyTag: String) -> Data? {
    if case .found(let key) = MLDSAKey.find(keyTag) {
      return key.fingerprint
    }

    var result: CFTypeRef?

    var secureEnclaveQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: true, returnRef: true)
    applyNoInteractionContext(&secureEnclaveQuery)
    var status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)

    if status == errSecItemNotFound {
      var regularQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false, returnRef: true)
      applyNoInteractionContext(&regularQuery)
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }

    guard status == errSecSuccess, let keyRef = result else {
      return nil
    }
    // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
    return keyFingerprint(of: keyRef as! SecKey)
  }

  /// Compares a recorded domain state with the current one, for isKeyValid().
  /// Unlike hasBiometricDomainStateChanged, it does not answer "unchanged"
  /// when the current enrollment cannot be read, for example during a
  /// biometric lockout.
  private func compareBiometricDomainState(_ storedDomainState: Data) -> BiometricEnrollmentCheck {
    let context = LAContext()
    var error: NSError?

    guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else {
      guard let laError = error as? LAError else {
        return .unknown(.biometryNotAvailable)
      }
      if laError.code == .biometryNotEnrolled {
        return .changed
      }
      return .unknown(ReactNativeBiometricsError.fromLAError(laError))
    }

    guard let currentDomainState = context.evaluatedPolicyDomainState else {
      return .changed
    }

    return storedDomainState != currentDomainState ? .changed : .unchanged
  }

  /// The enrollment check behind isKeyValid(). currentKeyFingerprint is nil
  /// when the Keychain did not hand out the key without authentication.
  private func checkBiometricEnrollmentForKeyValidity(
    for keyTag: String,
    currentKeyFingerprint: Data?
  ) -> BiometricEnrollmentCheck {
    if let storedDomainStateBase64 = UserDefaults.standard.string(
      forKey: biometricDomainStateStorageKey(for: keyTag)
    ),
    let storedDomainState = Data(base64Encoded: storedDomainStateBase64) {
      // Keep the copy equal to the record. A record written by an earlier
      // version of the library has no copy yet, and gets one here so that it
      // survives a reinstall from now on.
      var copyMatches = false
      if case .found(let copiedDomainState, let recordedFingerprint) = biometricDomainStateKeychainCopy(for: keyTag) {
        copyMatches = copiedDomainState == storedDomainState
          && (currentKeyFingerprint == nil || recordedFingerprint == currentKeyFingerprint)
      }
      if !copyMatches {
        writeBiometricDomainStateKeychainCopy(
          storedDomainState,
          keyFingerprint: currentKeyFingerprint,
          for: keyTag
        )
      }

      return compareBiometricDomainState(storedDomainState)
    }

    switch biometricDomainStateKeychainCopy(for: keyTag) {
    case .found(let storedDomainState, let recordedFingerprint):
      if let recordedFingerprint = recordedFingerprint,
         let currentKeyFingerprint = currentKeyFingerprint,
         recordedFingerprint != currentKeyFingerprint {
        // The copy belongs to a key that this one replaced.
        ReactNativeBiometricDebug.debugLog("Ignoring an enrollment record written for another key under keyTag \(keyTag)")
        removeBiometricDomainStateKeychainCopy(for: keyTag)
        return .unchanged
      }
      return compareBiometricDomainState(storedDomainState)
    case .none:
      // Keys that do not use .biometryCurrentSet have no record.
      return .unchanged
    case .unreadable(let status):
      return .unknown(ReactNativeBiometricsError.fromOSStatus(status))
    }
  }

  // MARK: - Biometric Change Detection Control

  @objc
  public func startBiometricChangeDetection(_ resolve: @escaping PromiseResolveBlock,
                                     rejecter reject: @escaping PromiseRejectBlock) {
    if biometricChangeObserver == nil {
      lastBiometricState = getCurrentBiometricState()
      setupBiometricChangeDetection()
      ReactNativeBiometricDebug.debugLog("Biometric change detection started")
    } else {
      ReactNativeBiometricDebug.debugLog("Biometric change detection already running")
    }
    resolve(nil)
  }

  @objc
  public func stopBiometricChangeDetection(_ resolve: @escaping PromiseResolveBlock,
                                    rejecter reject: @escaping PromiseRejectBlock) {
    if let observer = biometricChangeObserver {
      NotificationCenter.default.removeObserver(observer)
      biometricChangeObserver = nil
      lastBiometricState = nil
      ReactNativeBiometricDebug.debugLog("Biometric change detection stopped")
    } else {
      ReactNativeBiometricDebug.debugLog("Biometric change detection not running")
    }
    resolve(nil)
  }

  @objc
  public func isSensorAvailable(_ resolve: @escaping PromiseResolveBlock,
                         rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("isSensorAvailable called")
    let context = LAContext()
    var error: NSError?
    
    if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) {
      var biometryType: String
      
      if #available(iOS 11.0, *) {
        switch context.biometryType {
        case .faceID:
          biometryType = "FaceID"
          ReactNativeBiometricDebug.debugLog("FaceID available")
        case .touchID:
          biometryType = "TouchID"
          ReactNativeBiometricDebug.debugLog("TouchID available")
        default:
          if #available(iOS 17.0, *), context.biometryType == .opticID {
            biometryType = "OpticID"
            ReactNativeBiometricDebug.debugLog("OpticID available")
          } else {
            biometryType = "Biometrics"
            ReactNativeBiometricDebug.debugLog("Generic biometrics available")
          }
        }
      } else {
        biometryType = "Biometrics"
        ReactNativeBiometricDebug.debugLog("Legacy biometrics available")
      }
      
      let isDeviceSecure = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
      ReactNativeBiometricDebug.debugLog("isSensorAvailable result: available=true, biometryType=\(biometryType), isDeviceSecure=\(isDeviceSecure)")
      resolve(["available": true, "biometryType": biometryType, "isDeviceSecure": isDeviceSecure])
    } else {
      let biometricsError: ReactNativeBiometricsError
      if let laError = error as? LAError {
        biometricsError = ReactNativeBiometricsError.fromLAError(laError)
      } else {
        biometricsError = .biometryNotAvailable
      }
      
      let isDeviceSecure = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
      let errorInfo = biometricsError.errorInfo
      ReactNativeBiometricDebug.debugLog("Biometric sensor not available: \(errorInfo.message), isDeviceSecure=\(isDeviceSecure)")
      resolve([
        "available": false,
        "biometryType": "None",
        "error": errorInfo.message,
        "errorCode": errorInfo.code,
        "isDeviceSecure": isDeviceSecure
      ])
      
    }
  }
  
  @objc
  public func simplePrompt(_ reason: NSString,
                    resolver resolve: @escaping PromiseResolveBlock,
                    rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("simplePrompt called with reason: \(reason)")
    let context = LAContext()
    
    if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) {
      ReactNativeBiometricDebug.debugLog("Showing biometric prompt")
      context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason as String) { success, error in
        DispatchQueue.main.async {
          if success {
            ReactNativeBiometricDebug.debugLog("simplePrompt authentication succeeded")
            resolve(
              [
                "success": success
              ]
            )
          } else {
            let biometricsError: ReactNativeBiometricsError
            if let laError = error as? LAError {
              biometricsError = ReactNativeBiometricsError.fromLAError(laError)
            } else {
              biometricsError = .authenticationFailed
            }
            handleError(biometricsError, reject: reject)
          }
        }
      }
    } else {
      ReactNativeBiometricDebug.debugLog("Biometric sensor not available for simplePrompt")
      handleError(.biometryNotAvailable, reject: reject)
    }
  }
  
  private func getAuthType(from context: LAContext) -> Int {
    if #available(iOS 17.0, *), context.biometryType == .opticID {
      return 5
    }
    if #available(iOS 11.0, *) {
      switch context.biometryType {
      case .faceID: return 3
      case .touchID: return 4
      case .none: return 1 // No biometry but auth succeeded → device credentials
      default: return 2
      }
    }
    return 2
  }

  @objc
  public func authenticateWithOptions(_ options: NSDictionary,
                               resolver resolve: @escaping PromiseResolveBlock,
                               rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("authenticateWithOptions called with options: \(options)")
    let context = LAContext()
    
    let title = options["title"] as? String ?? "Biometric Authentication"
    let subtitle = options["subtitle"] as? String
    let description = options["description"] as? String
    let fallbackLabel = options["fallbackLabel"] as? String
    let cancelLabel = options["cancelLabel"] as? String
    let allowDeviceCredentials = options["allowDeviceCredentials"] as? Bool ?? false
    let disableDeviceFallback = options["disableDeviceFallback"] as? Bool ?? false
    
    ReactNativeBiometricDebug.debugLog("Authentication options - title: \(title), allowDeviceCredentials: \(allowDeviceCredentials), disableDeviceFallback: \(disableDeviceFallback)")
    
    // Configure context labels
    // Note: localizedFallbackTitle only appears after a failed biometric attempt
    if let fallbackLabel = fallbackLabel, !disableDeviceFallback {
      context.localizedFallbackTitle = fallbackLabel
    } else if disableDeviceFallback {
      context.localizedFallbackTitle = ""
    }
    
    // Note: localizedCancelTitle behavior varies between Touch ID and Face ID
    if let cancelLabel = cancelLabel {
      context.localizedCancelTitle = cancelLabel
    }
    
    // Add debugging to verify labels are set
    ReactNativeBiometricDebug.debugLog("Fallback title: \(context.localizedFallbackTitle ?? "nil")")
    ReactNativeBiometricDebug.debugLog("Cancel title: \(context.localizedCancelTitle ?? "nil")")
    ReactNativeBiometricDebug.debugLog("Disable fallback: \(disableDeviceFallback)")
    
    // Determine authentication policy
    let policy: LAPolicy = allowDeviceCredentials ?
      .deviceOwnerAuthentication :
      .deviceOwnerAuthenticationWithBiometrics
    
    ReactNativeBiometricDebug.debugLog("Using authentication policy: \(policy == .deviceOwnerAuthentication ? "deviceOwnerAuthentication" : "deviceOwnerAuthenticationWithBiometrics")")
    
    // Create reason string
    var reason = title
    if let subtitle = subtitle, !subtitle.isEmpty {
      reason += "\n" + subtitle
    }
    if let description = description, !description.isEmpty {
      reason += "\n" + description
    }
    
    ReactNativeBiometricDebug.debugLog("Authentication reason: \(reason)")
    
    if context.canEvaluatePolicy(policy, error: nil) {
      ReactNativeBiometricDebug.debugLog("Showing authentication prompt")
      context.evaluatePolicy(policy, localizedReason: reason) { success, error in
        DispatchQueue.main.async {
          if success {
            let result: [String: Any] = [
              "success": true,
              "authType": self.getAuthType(from: context)
            ]
            ReactNativeBiometricDebug.debugLog("authenticateWithOptions authentication succeeded")
            resolve(result)
          } else {
            let biometricsError: ReactNativeBiometricsError
            if let laError = error as? LAError {
              biometricsError = ReactNativeBiometricsError.fromLAError(laError)
            } else {
              biometricsError = .authenticationFailed
            }
            
            ReactNativeBiometricDebug.debugLog("authenticateWithOptions authentication failed: \(biometricsError.errorInfo.message)")
            handleError(biometricsError, reject: reject)
          }
        }
      }
    } else {
      ReactNativeBiometricDebug.debugLog("Biometric authentication not available - policy cannot be evaluated")
      handleError(.biometryNotAvailable, reject: reject)
    }
  }
  
  // MARK: - Debugging Utilities
  
  @objc
  public func getDiagnosticInfo(_ resolve: @escaping PromiseResolveBlock,
                         rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("getDiagnosticInfo called")
    let result = ReactNativeBiometricDebug.getDiagnosticInfo()
    resolve(result)
  }
  
  @objc
  public func runBiometricTest(_ resolve: @escaping PromiseResolveBlock,
                        rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("runBiometricTest called")
    let result = ReactNativeBiometricDebug.runBiometricTest()
    resolve(result)
  }
  
  @objc
  public func setDebugMode(_ enabled: Bool,
                    resolver resolve: @escaping PromiseResolveBlock,
                    rejecter reject: @escaping PromiseRejectBlock) {
    // Store debug mode state
    UserDefaults.standard.set(enabled, forKey: "ReactNativeBiometricsDebugMode")
    
    if enabled {
      print("[ReactNativeBiometrics] Debug mode enabled")
    } else {
      print("[ReactNativeBiometrics] Debug mode disabled")
    }
    
    resolve(nil)
  }
  
  @objc
  public func configureKeyAlias(_ keyAlias: NSString,
                         resolver resolve: @escaping PromiseResolveBlock,
                         rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("configureKeyAlias called with: \(keyAlias)")
    
    // Validate key alias
    let aliasString = keyAlias as String
    if aliasString.isEmpty {
      handleError(.emptyKeyAlias, reject: reject)
      return
    }
    
    // Store the configured key alias
    configuredKeyAlias = aliasString
    UserDefaults.standard.set(aliasString, forKey: "ReactNativeBiometricsKeyAlias")
    
    ReactNativeBiometricDebug.debugLog("Key alias configured successfully: \(aliasString)")
    resolve(nil)
  }
  
  @objc
  public func getDefaultKeyAlias(_ resolve: @escaping PromiseResolveBlock,
                          rejecter reject: @escaping PromiseRejectBlock) {
    let defaultAlias = getKeyAlias()
    ReactNativeBiometricDebug.debugLog("getDefaultKeyAlias returning: \(defaultAlias)")
    resolve(defaultAlias)
  }
  
  // MARK: - Private Helper Methods
  // Debug and diagnostic utilities have been moved to ReactNativeBiometricDebug
  
  @objc
  public func createKeys(_ keyAlias: NSString?,
                  keyType: NSString?,
                  biometricStrength: NSString?,
                  allowDeviceCredentials: NSNumber?,
                  failIfExists: NSNumber?,
                  resolver resolve: @escaping PromiseResolveBlock,
                  rejecter reject: @escaping PromiseRejectBlock) {
    createKeysInternal(keyAlias: keyAlias as String?,
                       keyType: keyType as String?,
                       biometricStrength: biometricStrength as String?,
                       allowDeviceCredentials: allowDeviceCredentials?.boolValue ?? false,
                       failIfExists: failIfExists?.boolValue ?? false,
                       requireAuthentication: true,
                       resolve: resolve,
                       reject: reject)
  }

  @objc
  public func createKeysWithOptions(_ options: NSDictionary,
                             resolver resolve: @escaping PromiseResolveBlock,
                             rejecter reject: @escaping PromiseRejectBlock) {
    createKeysInternal(keyAlias: options["keyAlias"] as? String,
                       keyType: options["keyType"] as? String,
                       biometricStrength: options["biometricStrength"] as? String,
                       allowDeviceCredentials: options["allowDeviceCredentials"] as? Bool ?? false,
                       failIfExists: options["failIfExists"] as? Bool ?? false,
                       requireAuthentication: options["requireAuthentication"] as? Bool ?? true,
                       resolve: resolve,
                       reject: reject)
  }

  private func createKeysInternal(keyAlias: String?,
                                  keyType: String?,
                                  biometricStrength: String?,
                                  allowDeviceCredentials deviceCredentialsFallback: Bool,
                                  failIfExists failIfKeyExists: Bool,
                                  requireAuthentication: Bool,
                                  resolve: @escaping PromiseResolveBlock,
                                  reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("createKeys called with keyAlias: \(keyAlias ?? "default"), keyType: \(keyType ?? "ec256"), biometricStrength: \(biometricStrength ?? "strong"), allowDeviceCredentials: \(deviceCredentialsFallback), failIfExists: \(failIfKeyExists), requireAuthentication: \(requireAuthentication)")

    let keyTag = getKeyAlias(keyAlias)
    guard let keyTagData = keyTag.data(using: .utf8) else {
      handleError(.dataEncodingFailed, reject: reject)
      return
    }
    
    // iOS migration-safe behavior:
    // - default/weak -> .biometryAny (backward-compatible with existing keys)
    // - strong       -> .biometryCurrentSet (invalidated on biometric enrollment change)
    let biometricStrengthValue = biometricStrength?.lowercased()
    guard biometricStrengthValue == nil || biometricStrengthValue == "weak" || biometricStrengthValue == "strong" else {
      ReactNativeBiometricDebug.debugLog("createKeys failed - Invalid biometricStrength: \(biometricStrength ?? "")")
      handleError(.invalidParameters, reject: reject)
      return
    }
    let useBiometryCurrentSet = biometricStrengthValue == "strong"

    if keyType?.lowercased() == MLDSAKey.keyType {
      createMLDSAKey(keyTag: keyTag,
                     allowDeviceCredentials: deviceCredentialsFallback,
                     useBiometryCurrentSet: useBiometryCurrentSet,
                     failIfExists: failIfKeyExists,
                     requireAuthentication: requireAuthentication,
                     resolve: resolve,
                     reject: reject)
      return
    }

    // Parse key type
    let biometricKeyType: BiometricKeyType
    switch keyType?.lowercased() {
    case nil, "ec256":
      biometricKeyType = .ec256
    case "rsa2048":
      biometricKeyType = .rsa2048
    default:
      ReactNativeBiometricDebug.debugLog("createKeys failed - Unsupported key type: \(keyType ?? "")")
      handleError(.invalidParameters, reject: reject)
      return
    }

    // Check if key already exists when failIfExists is true
    if failIfKeyExists {
      if let error = MLDSAKey.find(keyTag).existenceError {
        ReactNativeBiometricDebug.debugLog("createKeys failed - Lookup for tag '\(keyTag)': \(error)")
        handleError(error, reject: reject)
        return
      }
      let checkQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: biometricKeyType == .ec256)
      let checkStatus = SecItemCopyMatching(checkQuery as CFDictionary, nil)
      if checkStatus == errSecSuccess || checkStatus == errSecInteractionNotAllowed {
        ReactNativeBiometricDebug.debugLog("createKeys failed - Key with tag '\(keyTag)' already exists")
        handleError(.keyAlreadyExists, reject: reject)
        return
      }
      // Also check without Secure Enclave for existing RSA keys under the same keyTag
      if biometricKeyType == .ec256 {
        let fallbackCheckQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false)
        let fallbackCheckStatus = SecItemCopyMatching(fallbackCheckQuery as CFDictionary, nil)
        if fallbackCheckStatus == errSecSuccess || fallbackCheckStatus == errSecInteractionNotAllowed {
          ReactNativeBiometricDebug.debugLog("createKeys failed - Key with tag '\(keyTag)' already exists")
          handleError(.keyAlreadyExists, reject: reject)
          return
        }
      }
    }

    // Delete existing key if it exists
    // For RSA keys, we need to delete without Secure Enclave attributes
    // For EC keys, we include Secure Enclave attributes
    let deleteQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: biometricKeyType == .ec256)
    SecItemDelete(deleteQuery as CFDictionary)

    // Also try deleting without Secure Enclave attributes for RSA keys under the same keyTag to ensure cleanup
    if biometricKeyType == .ec256 {
      let fallbackDeleteQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false)
      SecItemDelete(fallbackDeleteQuery as CFDictionary)
    }

    ReactNativeBiometricDebug.debugLog("Deleted existing key (if any)")
    
    // Key generation parameters
    let keyAttributes: [String: Any]
    if requireAuthentication {
      // Create access control for biometric authentication
      guard let accessControl = createBiometricAccessControl(
        for: biometricKeyType,
        allowDeviceCredentialsFallback: deviceCredentialsFallback,
        useBiometryCurrentSet: useBiometryCurrentSet
      ) else {
        ReactNativeBiometricDebug.debugLog("createKeys failed - Could not create access control")
        handleError(.accessControlCreationFailed, reject: reject)
        return
      }
      keyAttributes = createKeyGenerationAttributes(keyTagData: keyTagData, accessControl: accessControl, keyType: biometricKeyType)
    } else {
      guard let noAuthAttributes = createNoAuthKeyGenerationAttributes(keyTagData: keyTagData, keyType: biometricKeyType) else {
        ReactNativeBiometricDebug.debugLog("createKeys failed - Could not create no-auth key attributes")
        handleError(.accessControlCreationFailed, reject: reject)
        return
      }
      keyAttributes = noAuthAttributes
    }
    
    var error: Unmanaged<CFError>?
    guard let privateKey = SecKeyCreateRandomKey(keyAttributes as CFDictionary, &error) else {
      let biometricsError = ReactNativeBiometricsError.keyCreationFailed
      if let cfError = error?.takeRetainedValue() {
        ReactNativeBiometricDebug.debugLog("createKeys failed - Key generation error: \(cfError.localizedDescription)")
      } else {
        ReactNativeBiometricDebug.debugLog("createKeys failed - Key generation error: Unknown")
      }
      handleError(biometricsError, reject: reject)
      return
    }
    
    // An ML-DSA key left under the tag would be found before the new key.
    guard MLDSAKey.delete(keyTag) == errSecSuccess else {
      ReactNativeBiometricDebug.debugLog("createKeys failed - Could not delete the ML-DSA key with tag '\(keyTag)'")
      SecItemDelete(createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false) as CFDictionary)
      handleError(.keyDeletionFailed, reject: reject)
      return
    }

    // Get public key
    guard let publicKey = SecKeyCopyPublicKey(privateKey) else {
      ReactNativeBiometricDebug.debugLog("createKeys failed - Could not extract public key")
      handleError(.publicKeyExtractionFailed, reject: reject)
      return
    }
    
    // Export public key
    guard let publicKeyBase64 = exportPublicKeyToSPKIBase64(publicKey) else {
      ReactNativeBiometricDebug.debugLog("createKeys failed - Public key export error")
      handleError(.keyExportFailed, reject: reject)
      return
    }
    
    let result: [String: Any] = [
      "publicKey": publicKeyBase64
    ]

    updateStoredBiometricDomainState(
      for: keyTag,
      boundToCurrentSet: requireAuthentication && !deviceCredentialsFallback && useBiometryCurrentSet
    )
    
    ReactNativeBiometricDebug.debugLog("Keys created successfully with tag: \(keyTag), type: \(biometricKeyType)")
    resolve(result)
  }

  /// Records the enrolled biometric set for a new key bound to it, and drops
  /// the record of the key it replaced otherwise.
  private func updateStoredBiometricDomainState(for keyTag: String, boundToCurrentSet: Bool) {
    if boundToCurrentSet {
      persistCurrentBiometricDomainState(for: keyTag)
    } else {
      clearStoredBiometricDomainState(for: keyTag)
    }
  }

  private func createMLDSAKey(keyTag: String,
                              allowDeviceCredentials: Bool,
                              useBiometryCurrentSet: Bool,
                              failIfExists: Bool,
                              requireAuthentication: Bool,
                              resolve: @escaping PromiseResolveBlock,
                              reject: @escaping PromiseRejectBlock) {
    let secKeyQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false)

    if failIfExists {
      let secKeyStatus = SecItemCopyMatching(secKeyQuery as CFDictionary, nil)
      let secKeyExists = secKeyStatus == errSecSuccess || secKeyStatus == errSecInteractionNotAllowed
      let secKeyError: ReactNativeBiometricsError? = secKeyExists
        ? .keyAlreadyExists
        : (secKeyStatus == errSecItemNotFound ? nil : .fromOSStatus(secKeyStatus))
      if let error = secKeyError ?? MLDSAKey.find(keyTag).existenceError {
        ReactNativeBiometricDebug.debugLog("createKeys failed - Lookup for tag '\(keyTag)': \(error)")
        handleError(error, reject: reject)
        return
      }
    }

    let authentication: MLDSAKey.Authentication = !requireAuthentication
      ? .none
      : (allowDeviceCredentials ? .biometricsOrPasscode : .biometrics)

    // Storing overwrites an ML-DSA key, so one that cannot be read now could not be put back.
    let previous = MLDSAKey.find(keyTag)
    if case .failed(.keychain(let status)) = previous {
      ReactNativeBiometricDebug.debugLog("createKeys failed - Could not read the existing ML-DSA key: status \(status)")
      handleError(.fromOSStatus(status), reject: reject)
      return
    }

    // Create and store the new key first, so a failure keeps the existing one.
    let key: MLDSAKey
    do {
      key = try MLDSAKey.create(authentication: authentication, useBiometryCurrentSet: useBiometryCurrentSet)
    } catch {
      ReactNativeBiometricDebug.debugLog("createKeys failed - ML-DSA key generation error: \(error)")
      handleError(error as? ReactNativeBiometricsError ?? .keyCreationFailed, reject: reject)
      return
    }
    let storeStatus = key.store(as: keyTag, replacing: !failIfExists)
    guard storeStatus == errSecSuccess else {
      ReactNativeBiometricDebug.debugLog("createKeys failed - Could not store the ML-DSA key: status \(storeStatus)")
      handleError(storeStatus == errSecDuplicateItem ? .keyAlreadyExists : .keyCreationFailed, reject: reject)
      return
    }
    let deleteStatus = SecItemDelete(secKeyQuery as CFDictionary)
    guard deleteStatus == errSecSuccess || deleteStatus == errSecItemNotFound else {
      ReactNativeBiometricDebug.debugLog("createKeys failed - Could not delete the old key: status \(deleteStatus)")
      if case .found(let previousKey) = previous {
        _ = previousKey.store(as: keyTag)
      } else {
        _ = MLDSAKey.delete(keyTag)
      }
      handleError(.keyDeletionFailed, reject: reject)
      return
    }

    updateStoredBiometricDomainState(
      for: keyTag,
      boundToCurrentSet: authentication == .biometrics && useBiometryCurrentSet
    )

    ReactNativeBiometricDebug.debugLog("Keys created successfully with tag: \(keyTag), type: \(MLDSAKey.keyType)")
    resolve(["publicKey": key.publicKeySPKIBase64])
  }
  
  @objc
  public func deleteKeys(_ keyAlias: NSString?,
                  resolver resolve: @escaping PromiseResolveBlock,
                  rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("deleteKeys called with keyAlias: \(keyAlias ?? "default")")
    
    let keyTag = getKeyAlias(keyAlias as String?)
    
    let mldsaStatus = MLDSAKey.delete(keyTag)
    guard mldsaStatus == errSecSuccess else {
      ReactNativeBiometricDebug.debugLog("deleteKeys failed - Keychain error: status \(mldsaStatus)")
      handleError(.fromOSStatus(mldsaStatus), reject: reject)
      return
    }

    // Query to find the key
    var query = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false)
    applyNoInteractionContext(&query)
    
    // Check if key exists first
    let checkStatus = SecItemCopyMatching(query as CFDictionary, nil)
    
    if checkStatus == errSecItemNotFound {
      clearStoredBiometricDomainState(for: keyTag)
      ReactNativeBiometricDebug.debugLog("No key found with tag '\(keyTag)' - nothing to delete")
      resolve(["success": true])
      return
    }
    
    // Delete the key
    let deleteStatus = SecItemDelete(query as CFDictionary)
    
    switch deleteStatus {
    case errSecSuccess:
      ReactNativeBiometricDebug.debugLog("Deletion succeeded for key with tag '\(keyTag)'; verifying removal")
      
      // Verify deletion
      let verifyStatus = SecItemCopyMatching(query as CFDictionary, nil)
      if verifyStatus == errSecItemNotFound {
        clearStoredBiometricDomainState(for: keyTag)
        ReactNativeBiometricDebug.debugLog("Keys deleted and verified successfully")
        resolve(["success": true])
      } else {
        ReactNativeBiometricDebug.debugLog("deleteKeys failed - Key still exists after deletion attempt")
        handleError(.keyDeletionFailed, reject: reject)
      }
      
    case errSecItemNotFound:
      clearStoredBiometricDomainState(for: keyTag)
      ReactNativeBiometricDebug.debugLog("No key found with tag '\(keyTag)' - nothing to delete")
      resolve(["success": true])
      
    default:
      ReactNativeBiometricDebug.debugLog("deleteKeys failed - Keychain error: status \(deleteStatus)")
      let biometricsError = ReactNativeBiometricsError.fromOSStatus(deleteStatus)
      handleError(biometricsError, reject: reject)
    }
  }
  
  @objc
  public func getPublicKey(_ keyAlias: NSString?,
                    resolver resolve: @escaping PromiseResolveBlock,
                    rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("getPublicKey called with keyAlias: \(keyAlias ?? "default")")

    let keyTag = getKeyAlias(keyAlias as String?)

    switch MLDSAKey.find(keyTag) {
    case .found(let key):
      resolve(["publicKey": key.publicKeySPKIBase64, "keyType": MLDSAKey.keyType])
      return
    case .failed(let failure):
      handleError(failure.error, reject: reject)
      return
    case .notFound:
      break
    }

    // Try to find the key - first with Secure Enclave (for EC keys), then without (for RSA keys)
    var result: CFTypeRef?
    var status: OSStatus

    var secureEnclaveQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: true, returnRef: true)
    applyNoInteractionContext(&secureEnclaveQuery)
    status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)

    if status == errSecItemNotFound {
      var regularQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false, returnRef: true)
      applyNoInteractionContext(&regularQuery)
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }

    guard status == errSecSuccess else {
      if status == errSecItemNotFound {
        ReactNativeBiometricDebug.debugLog("getPublicKey failed - Key not found")
        handleError(.keyNotFound, reject: reject)
      } else if status == errSecInteractionNotAllowed {
        // Auth-gated keys can refuse even a no-interaction ref lookup; the
        // public key is then only obtainable from the createKeys result.
        ReactNativeBiometricDebug.debugLog("getPublicKey failed - Key requires user authentication")
        handleError(.keyRequiresAuthentication, reject: reject)
      } else {
        let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
        ReactNativeBiometricDebug.debugLog("getPublicKey failed - \(biometricsError.errorInfo.message)")
        handleError(biometricsError, reject: reject)
      }
      return
    }

    // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
    let keyRef = result as! SecKey

    guard let publicKey = SecKeyCopyPublicKey(keyRef) else {
      ReactNativeBiometricDebug.debugLog("getPublicKey failed - Could not extract public key")
      handleError(.publicKeyExtractionFailed, reject: reject)
      return
    }

    guard let publicKeyBase64 = exportPublicKeyToSPKIBase64(publicKey) else {
      ReactNativeBiometricDebug.debugLog("getPublicKey failed - Public key export error")
      handleError(.keyExportFailed, reject: reject)
      return
    }

    let keyAttributes = SecKeyCopyAttributes(keyRef) as? [String: Any] ?? [:]
    let isRSA = (keyAttributes[kSecAttrKeyType as String] as? String ?? "") == kSecAttrKeyTypeRSA as String

    ReactNativeBiometricDebug.debugLog("getPublicKey completed successfully")
    resolve(["publicKey": publicKeyBase64, "keyType": isRSA ? "rsa2048" : "ec256"])
  }

  /// Reports whether the key can still sign, without showing a prompt.
  ///
  /// Resolves false when the Keychain holds no key for the alias, or when the
  /// key is bound to the enrolled biometric set (`.biometryCurrentSet`) and that
  /// set changed since the key was created. These are the two conditions the
  /// signing path checks before it prompts. Any other Keychain status rejects,
  /// so the caller can retry instead of dropping the user's setup. So does an
  /// enrolled set that cannot be read, for example during a biometric lockout.
  ///
  /// The enrolled set recorded at creation has a Keychain copy, so the check
  /// also works for a key left over from a previous install of the app. A key
  /// whose record was only ever in UserDefaults, written by an earlier version
  /// of the library and never checked here, loses it on uninstall and then
  /// resolves true.
  @objc
  public func isKeyValid(_ keyAlias: NSString?,
                    resolver resolve: @escaping PromiseResolveBlock,
                    rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("isKeyValid called with keyAlias: \(keyAlias ?? "default")")

    let keyTag = getKeyAlias(keyAlias as String?)

    switch MLDSAKey.find(keyTag) {
    case .found(let key):
      resolveKeyValidity(for: keyTag, currentKeyFingerprint: key.fingerprint, resolve: resolve, reject: reject)
      return
    case .failed(let failure):
      handleError(failure.error, reject: reject)
      return
    case .notFound:
      break
    }

    // Try to find the key - first with Secure Enclave (for EC keys), then without (for RSA keys)
    var result: CFTypeRef?
    var status: OSStatus

    var secureEnclaveQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: true, returnRef: true)
    applyNoInteractionContext(&secureEnclaveQuery)
    status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)

    if status == errSecItemNotFound {
      var regularQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false, returnRef: true)
      applyNoInteractionContext(&regularQuery)
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }

    switch status {
    case errSecItemNotFound:
      ReactNativeBiometricDebug.debugLog("isKeyValid - Key not found")
      resolve(false)
    case errSecSuccess, errSecInteractionNotAllowed:
      // errSecInteractionNotAllowed: the key exists, and the Keychain wants
      // authentication before it hands out a reference to it.
      // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
      let currentKeyFingerprint = status == errSecSuccess
        ? result.flatMap { keyFingerprint(of: $0 as! SecKey) }
        : nil
      resolveKeyValidity(for: keyTag, currentKeyFingerprint: currentKeyFingerprint, resolve: resolve, reject: reject)
    default:
      let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
      ReactNativeBiometricDebug.debugLog("isKeyValid failed - \(biometricsError.errorInfo.message)")
      handleError(biometricsError, reject: reject)
    }
  }

  private func resolveKeyValidity(for keyTag: String,
                                  currentKeyFingerprint: Data?,
                                  resolve: @escaping PromiseResolveBlock,
                                  reject: @escaping PromiseRejectBlock) {
    switch checkBiometricEnrollmentForKeyValidity(for: keyTag, currentKeyFingerprint: currentKeyFingerprint) {
    case .changed:
      ReactNativeBiometricDebug.debugLog("isKeyValid - Biometric enrollment changed since the key was created")
      resolve(false)
    case .unchanged:
      ReactNativeBiometricDebug.debugLog("isKeyValid - Key is usable")
      resolve(true)
    case .unknown(let biometricsError):
      ReactNativeBiometricDebug.debugLog("isKeyValid failed - Could not compare the enrollment record: \(biometricsError.errorInfo.message)")
      handleError(biometricsError, reject: reject)
    }
  }

  @objc
  public func getAllKeys(_ customAlias: NSString?,
                  resolver resolve: @escaping PromiseResolveBlock,
                  rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("getAllKeys called with customAlias: \(customAlias ?? "nil")")
    
    // The list only ever holds the key of one alias, and an alias has one key.
    let listedKeyTag = getKeyAlias(customAlias as String?)
    switch MLDSAKey.find(listedKeyTag) {
    case .found(let key):
      resolve(["keys": [["alias": listedKeyTag, "publicKey": key.publicKeySPKIBase64]]])
      return
    case .failed(let failure):
      handleError(failure.error, reject: reject)
      return
    case .notFound:
      break
    }

    // Query to find all keys in the Keychain
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecMatchLimit as String: kSecMatchLimitAll,
      kSecReturnAttributes as String: true,
      kSecReturnRef as String: true
    ]
    
    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    
    switch status {
    case errSecSuccess:
      guard let items = result as? [[String: Any]] else {
        ReactNativeBiometricDebug.debugLog("getAllKeys failed - Invalid result format")
        handleError(.keychainQueryFailed, reject: reject)
        return
      }
      
      var keysList: [[String: Any]] = []
      
      for item in items {
        // Filter for our biometric keys
        if let keyTag = item[kSecAttrApplicationTag as String] as? Data,
           let keyTagString = String(data: keyTag, encoding: .utf8) {
          
          // If customAlias is provided, filter for that specific alias
          // Otherwise, check if it exactly matches our key alias (default behavior)
          let shouldIncludeKey: Bool
          if let customAlias = customAlias as String? {
            let targetAlias = getKeyAlias(customAlias)
            shouldIncludeKey = keyTagString == targetAlias
          } else {
            // Default behavior: include all keys that exactly match our key alias pattern
            shouldIncludeKey = keyTagString == getKeyAlias()
          }
          
          if shouldIncludeKey {
            // Get the key reference
            guard let keyRef = item[kSecValueRef as String] as! SecKey? else {
              ReactNativeBiometricDebug.debugLog("Failed to get key reference for tag: \(keyTagString)")
              continue
            }
            
            // Get the public key from the private key reference
            if let publicKey = SecKeyCopyPublicKey(keyRef) {
              // Export the public key data
              if let publicKeyString = exportPublicKeyToSPKIBase64(publicKey) {
                let keyInfo: [String: Any] = [
                  "alias": keyTagString,
                  "publicKey": publicKeyString
                ]
                
                keysList.append(keyInfo)
                ReactNativeBiometricDebug.debugLog("Found key with tag: \(keyTagString)")
              } else {
                ReactNativeBiometricDebug.debugLog("Failed to export public key for tag: \(keyTagString)")
              }
            } else {
              ReactNativeBiometricDebug.debugLog("Failed to get public key for tag: \(keyTagString)")
            }
          }
        }
      }
      
      let resultDict: [String: Any] = [
        "keys": keysList
      ]
      
      ReactNativeBiometricDebug.debugLog("getAllKeys completed successfully, found \(keysList.count) keys")
      resolve(resultDict)
      
    case errSecItemNotFound:
      ReactNativeBiometricDebug.debugLog("getAllKeys completed - No keys found")
      let resultDict: [String: Any] = [
        "keys": []
      ]
      resolve(resultDict)
      
    default:
      let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
      handleError(biometricsError, reject: reject)
    }
  }
  
  @objc
  public func validateKeyIntegrity(_ keyAlias: NSString?,
                            resolver resolve: @escaping PromiseResolveBlock,
                            rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("validateKeyIntegrity called with keyAlias: \(keyAlias ?? "default")")
    
    let keyTag = getKeyAlias(keyAlias as String?)

    switch MLDSAKey.find(keyTag) {
    case .found(let key):
      validateMLDSAKeyIntegrity(key, keyTag: keyTag, resolve: resolve)
      return
    case .failed(let failure):
      resolve([
        "valid": false,
        "keyExists": failure.itemExists,
        "integrityChecks": [
          "keyFormatValid": false,
          "keyAccessible": false,
          "signatureTestPassed": false,
          "hardwareBacked": false
        ],
        "error": failure.error.errorInfo.message
      ])
      return
    case .notFound:
      break
    }
    
    // Try to find the key - first with Secure Enclave (for EC keys), then without (for RSA keys)
    var result: CFTypeRef?
    var status: OSStatus
    
    // First try with Secure Enclave (for EC keys)
    let secureEnclaveQuery = createKeychainQuery(
      keyTag: keyTag,
      includeSecureEnclave: true,
      returnRef: true,
      returnAttributes: true
    )
    
    status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)
    
    // If not found with Secure Enclave, try without (for RSA keys)
    if status == errSecItemNotFound {
      let regularQuery = createKeychainQuery(
        keyTag: keyTag,
        includeSecureEnclave: false,
        returnRef: true,
        returnAttributes: true
      )
      
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }
    var integrityResult: [String: Any] = [
      "valid": false,
      "keyExists": false,
      "integrityChecks": [
        "keyFormatValid": false,
        "keyAccessible": false,
        "signatureTestPassed": false,
        "hardwareBacked": false
      ]
    ]
    
    guard status == errSecSuccess else {
      if status == errSecItemNotFound {
        ReactNativeBiometricDebug.debugLog("validateKeyIntegrity - Key not found")
        resolve(integrityResult)
      } else {
        let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
        ReactNativeBiometricDebug.debugLog("validateKeyIntegrity failed - Keychain error: \(biometricsError.errorInfo.message)")
        integrityResult["error"] = biometricsError.errorInfo.message
        resolve(integrityResult)
      }
      return
    }
    
    guard let keyItem = result as? [String: Any],
          let keyRefValue = keyItem[kSecValueRef as String] else {
      ReactNativeBiometricDebug.debugLog("validateKeyIntegrity failed - Invalid key reference")
      integrityResult["error"] = ReactNativeBiometricsError.invalidKeyReference.errorInfo.message
      resolve(integrityResult)
      return
    }
    
    // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
    let keyRef = keyRefValue as! SecKey
    
    integrityResult["keyExists"] = true
    
    // Check key attributes
    let keyAttributes = SecKeyCopyAttributes(keyRef) as? [String: Any] ?? [:]
    let keySize = keyAttributes[kSecAttrKeySizeInBits as String] as? Int ?? 0
    let keyType = keyAttributes[kSecAttrKeyType as String] as? String ?? "Unknown"
    let isHardwareBacked = keyAttributes[kSecAttrTokenID as String] != nil
    
    integrityResult["keyAttributes"] = [
      "algorithm": keyType == kSecAttrKeyTypeRSA as String ? "RSA" : "EC",
      "keySize": keySize,
      "securityLevel": isHardwareBacked ? "Hardware" : "Software"
    ]
    
    var checks = integrityResult["integrityChecks"] as! [String: Any]
    
    // Check if key format is valid
    checks["keyFormatValid"] = true
    checks["keyAccessible"] = true
    checks["hardwareBacked"] = isHardwareBacked

    if hasBiometricDomainStateChanged(for: keyTag) {
      checks["keyAccessible"] = false
      integrityResult["integrityChecks"] = checks
      integrityResult["error"] = ReactNativeBiometricsError.biometryCurrentSetChanged.errorInfo.message
      ReactNativeBiometricDebug.debugLog("validateKeyIntegrity - Biometric enrollment change detected for keyTag: \(keyTag)")
      resolve(integrityResult)
      return
    }
    
    // Perform signature test
    let testData = "integrity_test_data".data(using: .utf8)!
    let algorithm = getSignatureAlgorithm(for: keyRef)

    let performSignatureTest = {
      // Directly attempt signature creation; Secure Enclave will prompt as needed
      var error: Unmanaged<CFError>?
      if let signature = SecKeyCreateSignature(keyRef, algorithm, testData as CFData, &error) {
        // Verify the signature with public key
        if let publicKey = SecKeyCopyPublicKey(keyRef) {
          let isValid = SecKeyVerifySignature(publicKey, algorithm, testData as CFData, signature, &error)
          checks["signatureTestPassed"] = isValid

          if isValid {
            integrityResult["valid"] = true
          }
        } else {
          ReactNativeBiometricDebug.debugLog("validateKeyIntegrity - Public key extraction failed for verification.")
          checks["signatureTestPassed"] = false
          integrityResult["error"] = ReactNativeBiometricsError.publicKeyExtractionFailed.errorInfo.message
        }
      } else {
        let biometricsError: ReactNativeBiometricsError
        if let cfError = error?.takeRetainedValue() {
          // Map common auth-related errors
          let errorCode = CFErrorGetCode(cfError)
          if errorCode == errSecUserCanceled {
            biometricsError = .userCancel
          } else if errorCode == errSecAuthFailed {
            biometricsError = .authenticationFailed
          } else if errorCode == TKError.Code.corruptedData.rawValue {
            biometricsError = .keyAccessFailed
          } else {
            biometricsError = .signatureCreationFailed
          }
          ReactNativeBiometricDebug.debugLog("validateKeyIntegrity - Signature test failed: \(cfError.localizedDescription)")
        } else {
          biometricsError = .signatureCreationFailed
          ReactNativeBiometricDebug.debugLog("validateKeyIntegrity - Signature test failed: Unknown error")
        }
        checks["signatureTestPassed"] = false
        integrityResult["error"] = biometricsError.errorInfo.message
      }

      integrityResult["integrityChecks"] = checks
      ReactNativeBiometricDebug.debugLog("validateKeyIntegrity completed")
      resolve(integrityResult)
    }

    // On simulator, Secure Enclave is unavailable so SecKeyCreateSignature won't trigger a biometric prompt.
    // Show one explicitly before the signature test, using the policy that matches the key's access control.
    #if targetEnvironment(simulator)
    let derivedPolicy: LAPolicy
    if let acValue = keyItem[kSecAttrAccessControl as String] {
      derivedPolicy = deriveLAPolicy(from: acValue as! SecAccessControl)
    } else {
      derivedPolicy = .deviceOwnerAuthentication
    }
    let simContext = LAContext()
    var policyError: NSError?
    if simContext.canEvaluatePolicy(derivedPolicy, error: &policyError) {
      simContext.evaluatePolicy(derivedPolicy, localizedReason: "Validate key integrity") { success, authError in
        DispatchQueue.main.async {
          if success {
            performSignatureTest()
          } else {
            let biometricsError: ReactNativeBiometricsError
            if let laError = authError as? LAError {
              biometricsError = ReactNativeBiometricsError.fromLAError(laError)
            } else {
              biometricsError = .authenticationFailed
            }
            integrityResult["error"] = biometricsError.errorInfo.message
            integrityResult["integrityChecks"] = checks
            resolve(integrityResult)
          }
        }
      }
      return
    } else {
      let biometricsError: ReactNativeBiometricsError
      if let laError = policyError as? LAError {
        biometricsError = ReactNativeBiometricsError.fromLAError(laError)
      } else {
        biometricsError = .biometryNotAvailable
      }
      integrityResult["error"] = biometricsError.errorInfo.message
      integrityResult["integrityChecks"] = checks
      resolve(integrityResult)
      return
    }
    #endif
    // Device path (simulators return before #endif)
    performSignatureTest()
  }
  
  private func validateMLDSAKeyIntegrity(_ key: MLDSAKey, keyTag: String, resolve: @escaping PromiseResolveBlock) {
    func finish(accessible: Bool, signatureValid: Bool, error: ReactNativeBiometricsError?) {
      var result: [String: Any] = [
        "valid": signatureValid,
        "keyExists": true,
        "keyAttributes": [
          "algorithm": MLDSAKey.algorithm,
          "keySize": 0,
          "securityLevel": MLDSAKey.isHardwareBacked ? "Hardware" : "Software"
        ],
        "integrityChecks": [
          "keyFormatValid": true,
          "keyAccessible": accessible,
          "signatureTestPassed": signatureValid,
          "hardwareBacked": MLDSAKey.isHardwareBacked
        ]
      ]
      if let error = error {
        result["error"] = error.errorInfo.message
      }
      resolve(result)
    }

    if hasBiometricDomainStateChanged(for: keyTag) {
      finish(accessible: false, signatureValid: false, error: .biometryCurrentSetChanged)
      return
    }

    let testData = Data("integrity_test_data".utf8)
    key.authenticateAndSign(testData, reason: "Validate key integrity") { result in
      switch result {
      case .success(let signature):
        let isValid = (try? key.isValidSignature(signature, for: testData)) ?? false
        finish(accessible: true, signatureValid: isValid, error: isValid ? nil : .signatureVerificationFailed)
      case .failure(let error):
        finish(accessible: true, signatureValid: false, error: error)
      }
    }
  }

  @objc
  public func verifyKeySignature(_ keyAlias: NSString?,
                          data: NSString,
                          promptTitle: NSString?,
                          promptSubtitle: NSString?,
                          cancelButtonText: NSString?,
                          resolver resolve: @escaping PromiseResolveBlock,
                          rejecter reject: @escaping PromiseRejectBlock) {
    verifyKeySignatureWithEncoding(keyAlias, data: data, promptTitle: promptTitle, promptSubtitle: promptSubtitle, cancelButtonText: cancelButtonText, inputEncoding: "utf8", resolver: resolve, rejecter: reject)
  }

  @objc
  public func verifyKeySignatureWithOptions(_ keyAlias: NSString?,
                          data: NSString,
                          promptTitle: NSString?,
                          promptSubtitle: NSString?,
                          cancelButtonText: NSString?,
                          biometricStrength: NSString?,
                          disableDeviceFallback: NSNumber?,
                          inputEncoding: NSString?,
                          resolver resolve: @escaping PromiseResolveBlock,
                          rejecter reject: @escaping PromiseRejectBlock) {
    verifyKeySignatureWithEncoding(keyAlias, data: data, promptTitle: promptTitle, promptSubtitle: promptSubtitle, cancelButtonText: cancelButtonText, inputEncoding: inputEncoding, resolver: resolve, rejecter: reject)
  }

  @objc
  public func verifyKeySignatureWithEncoding(_ keyAlias: NSString?,
                          data: NSString,
                          promptTitle: NSString?,
                          promptSubtitle: NSString?,
                          cancelButtonText: NSString?,
                          inputEncoding: NSString?,
                          resolver resolve: @escaping PromiseResolveBlock,
                          rejecter reject: @escaping PromiseRejectBlock) {
    let encoding = (inputEncoding as String?) ?? "utf8"
    ReactNativeBiometricDebug.debugLog("verifyKeySignature called with keyAlias: \(keyAlias ?? "default"), inputEncoding: \(encoding)")

    let keyTag = getKeyAlias(keyAlias as String?)

    func resolveFailure(_ error: ReactNativeBiometricsError) {
      ReactNativeBiometricDebug.debugLog("verifyKeySignature failed - \(error.errorInfo.message)")
      resolve(["success": false, "error": error.errorInfo.message, "errorCode": error.errorInfo.code, "authType": 0])
    }

    switch MLDSAKey.find(keyTag) {
    case .found(let key):
      guard !hasBiometricDomainStateChanged(for: keyTag) else {
        resolveFailure(.biometryCurrentSetChanged)
        return
      }
      let isBase64 = encoding.lowercased() == "base64"
      guard let message = isBase64 ? Data(base64Encoded: data as String) : Data((data as String).utf8) else {
        resolve(["success": false, "error": "Invalid base64 data", "errorCode": "INVALID_INPUT_ENCODING", "authType": 0])
        return
      }
      key.authenticateAndSign(
        message,
        reason: (promptTitle as String?).flatMap { $0.isEmpty ? nil : $0 } ?? "Authenticate",
        cancelTitle: cancelButtonText as String?
      ) { result in
        switch result {
        case .success(let signature):
          let authType = key.authentication == .none ? 0 : self.currentAuthType()
          resolve(["success": true, "signature": signature.base64EncodedString(), "authType": authType])
        case .failure(let error):
          resolveFailure(error)
        }
      }
      return
    case .failed(let failure):
      resolveFailure(failure.error)
      return
    case .notFound:
      break
    }
    
    // Try to find the key - first with Secure Enclave (for EC keys), then without (for RSA keys)
    var result: CFTypeRef?
    var status: OSStatus
    
    // First try with Secure Enclave (for EC keys)
    let secureEnclaveQuery = createKeychainQuery(
      keyTag: keyTag,
      includeSecureEnclave: true,
      promptTitle: promptTitle,
      cancelButtonText: cancelButtonText,
      returnRef: true
    )
    
    status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)
    
    // If not found with Secure Enclave, try without (for RSA keys)
    if status == errSecItemNotFound {
      let regularQuery = createKeychainQuery(
        keyTag: keyTag,
        includeSecureEnclave: false,
        promptTitle: promptTitle,
        cancelButtonText: cancelButtonText,
        returnRef: true
      )
      
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }
    guard status == errSecSuccess else {
      let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
      ReactNativeBiometricDebug.debugLog("verifyKeySignature failed - \(biometricsError.errorInfo.message)")
      resolve(["success": false, "error": biometricsError.errorInfo.message, "errorCode": biometricsError.errorInfo.code, "authType": 0])
      return
    }

    // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
    let keyRef = result as! SecKey

    if hasBiometricDomainStateChanged(for: keyTag) {
      let biometricsError = ReactNativeBiometricsError.biometryCurrentSetChanged
      ReactNativeBiometricDebug.debugLog("verifyKeySignature failed - \(biometricsError.errorInfo.message)")
      resolve([
        "success": false,
        "error": biometricsError.errorInfo.message,
        "errorCode": biometricsError.errorInfo.code,
        "authType": 0
      ])
      return
    }

    let algorithm = getSignatureAlgorithm(for: keyRef)

    // Decode data based on input encoding
    let dataToSign: Data
    if encoding.lowercased() == "base64" {
      guard let decodedData = Data(base64Encoded: data as String) else {
        ReactNativeBiometricDebug.debugLog("verifyKeySignature failed - Invalid base64 data")
        resolve(["success": false, "error": "Invalid base64 data", "errorCode": "INVALID_INPUT_ENCODING", "authType": 0])
        return
      }
      dataToSign = decodedData
    } else {
      guard let utf8Data = (data as String).data(using: .utf8) else {
        handleError(.dataEncodingFailed, reject: reject)
        return
      }
      dataToSign = utf8Data
    }
    
    let performSign = {
      // SecKeyCreateSignature will automatically handle biometric authentication for Secure Enclave keys
      var error: Unmanaged<CFError>?
      guard let signature = SecKeyCreateSignature(keyRef, algorithm, dataToSign as CFData, &error) else {
        let biometricsError: ReactNativeBiometricsError
        if let cfError = error?.takeRetainedValue() {
          // Check if the error is due to user cancellation or authentication failure
          let errorCode = CFErrorGetCode(cfError)
          if errorCode == errSecUserCanceled {
            biometricsError = ReactNativeBiometricsError.userCancel
          } else if errorCode == errSecAuthFailed {
            biometricsError = ReactNativeBiometricsError.authenticationFailed
          } else if errorCode == TKError.Code.corruptedData.rawValue {
            biometricsError = ReactNativeBiometricsError.keyAccessFailed
          } else {
            biometricsError = ReactNativeBiometricsError.signatureCreationFailed
          }
          ReactNativeBiometricDebug.debugLog("verifyKeySignature failed - \(cfError.localizedDescription)")
        } else {
          biometricsError = ReactNativeBiometricsError.signatureCreationFailed
          ReactNativeBiometricDebug.debugLog("verifyKeySignature failed - Signature creation failed (unknown error)")
        }
        resolve(["success": false, "error": biometricsError.errorInfo.message, "errorCode": biometricsError.errorInfo.code, "authType": 0])
        return
      }

      let signatureBase64 = (signature as Data).base64EncodedString()

      let authType = self.currentAuthType()

      ReactNativeBiometricDebug.debugLog("verifyKeySignature completed successfully")
      resolve(["success": true, "signature": signatureBase64, "authType": authType])
    }

    // On simulator, Secure Enclave is unavailable so SecKeyCreateSignature won't trigger a biometric prompt.
    // Show one explicitly before signing, using the policy that matches the key's access control.
    #if targetEnvironment(simulator)
    let derivedPolicy: LAPolicy = {
      var attrResult: CFTypeRef?
      let attrQuery = createKeychainQuery(keyTag: keyTag, returnAttributes: true)
      let attrStatus = SecItemCopyMatching(attrQuery as CFDictionary, &attrResult)
      if attrStatus == errSecSuccess,
         let attrs = attrResult as? [String: Any],
         let acValue = attrs[kSecAttrAccessControl as String] {
        return deriveLAPolicy(from: acValue as! SecAccessControl)
      }
      return .deviceOwnerAuthentication
    }()
    let simContext = LAContext()
    if let cancel = cancelButtonText as? String {
      simContext.localizedCancelTitle = cancel
    }
    var policyError: NSError?
    if simContext.canEvaluatePolicy(derivedPolicy, error: &policyError) {
      simContext.evaluatePolicy(derivedPolicy, localizedReason: (promptTitle as String?) ?? "Authenticate") { success, authError in
        DispatchQueue.main.async {
          if success {
            performSign()
          } else {
            let biometricsError: ReactNativeBiometricsError
            if let laError = authError as? LAError {
              biometricsError = ReactNativeBiometricsError.fromLAError(laError)
            } else {
              biometricsError = .authenticationFailed
            }
            resolve(["success": false, "error": biometricsError.errorInfo.message, "errorCode": biometricsError.errorInfo.code, "authType": 0])
          }
        }
      }
      return
    } else {
      let biometricsError: ReactNativeBiometricsError
      if let laError = policyError as? LAError {
        biometricsError = ReactNativeBiometricsError.fromLAError(laError)
      } else {
        biometricsError = .biometryNotAvailable
      }
      resolve(["success": false, "error": biometricsError.errorInfo.message, "errorCode": biometricsError.errorInfo.code, "authType": 0])
      return
    }
    #endif
    // Device path (simulators return before #endif)
    performSign()
  }

  private func currentAuthType() -> Int {
    let context = LAContext()
    if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) {
      return getAuthType(from: context)
    }
    // No biometry available but device has credentials (PIN/passcode)
    return context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) ? 1 : 0
  }

  /**
   * Signs data without any user authentication prompt. Only works with keys
   * created with requireAuthentication = false; auth-bound keys resolve with
   * KEY_REQUIRES_AUTHENTICATION instead of prompting.
   */
  @objc
  public func signData(_ options: NSDictionary,
                resolver resolve: @escaping PromiseResolveBlock,
                rejecter reject: @escaping PromiseRejectBlock) {
    let keyAlias = options["keyAlias"] as? String
    let encoding = (options["inputEncoding"] as? String ?? "utf8").lowercased()
    let requestedAlgorithm = options["algorithm"] as? String

    ReactNativeBiometricDebug.debugLog("signData called with keyAlias: \(keyAlias ?? "default"), inputEncoding: \(encoding), algorithm: \(requestedAlgorithm ?? "default")")

    guard let data = options["data"] as? String else {
      resolve(["success": false, "error": "No data provided", "errorCode": "INVALID_INPUT"])
      return
    }

    let keyTag = getKeyAlias(keyAlias)

    switch MLDSAKey.find(keyTag) {
    case .found(let key):
      signData(data, encoding: encoding, algorithm: requestedAlgorithm, with: key, resolve: resolve)
      return
    case .failed(let failure):
      let info = failure.error.errorInfo
      resolve(["success": false, "error": info.message, "errorCode": info.code])
      return
    case .notFound:
      break
    }

    // Try to find the key - first with Secure Enclave (for EC keys), then
    // without (for RSA keys). Interaction is disabled so an auth-gated key
    // errors instead of prompting.
    var result: CFTypeRef?
    var status: OSStatus

    var secureEnclaveQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: true, returnRef: true)
    applyNoInteractionContext(&secureEnclaveQuery)
    status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)

    if status == errSecItemNotFound {
      var regularQuery = createKeychainQuery(keyTag: keyTag, includeSecureEnclave: false, returnRef: true)
      applyNoInteractionContext(&regularQuery)
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }

    guard status == errSecSuccess else {
      if status == errSecItemNotFound {
        resolve(["success": false, "error": "Key not found", "errorCode": "KEY_NOT_FOUND"])
      } else if status == errSecInteractionNotAllowed {
        resolve(["success": false, "error": "Key requires user authentication. Use signWithOptions() instead.", "errorCode": "KEY_REQUIRES_AUTHENTICATION"])
      } else {
        let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
        ReactNativeBiometricDebug.debugLog("signData failed - \(biometricsError.errorInfo.message)")
        resolve(["success": false, "error": biometricsError.errorInfo.message, "errorCode": biometricsError.errorInfo.code])
      }
      return
    }

    // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
    let keyRef = result as! SecKey

    let algorithm: SecKeyAlgorithm
    switch resolveSignatureAlgorithm(for: keyRef, requested: requestedAlgorithm) {
    case .algorithm(let resolved):
      algorithm = resolved
    case .invalid(let message):
      ReactNativeBiometricDebug.debugLog("signData failed - \(message)")
      resolve(["success": false, "error": message, "errorCode": "INVALID_ALGORITHM"])
      return
    }

    guard SecKeyIsAlgorithmSupported(keyRef, .sign, algorithm) else {
      ReactNativeBiometricDebug.debugLog("signData failed - Key does not support the requested algorithm")
      resolve(["success": false, "error": "Key does not support the requested algorithm", "errorCode": "UNSUPPORTED_ALGORITHM"])
      return
    }

    // Decode data based on input encoding
    let dataToSign: Data
    if encoding == "base64" {
      guard let decodedData = Data(base64Encoded: data) else {
        ReactNativeBiometricDebug.debugLog("signData failed - Invalid base64 data")
        resolve(["success": false, "error": "Invalid base64 data", "errorCode": "INVALID_INPUT_ENCODING"])
        return
      }
      dataToSign = decodedData
    } else {
      guard let utf8Data = data.data(using: .utf8) else {
        handleError(.dataEncodingFailed, reject: reject)
        return
      }
      dataToSign = utf8Data
    }

    var error: Unmanaged<CFError>?
    guard let signature = SecKeyCreateSignature(keyRef, algorithm, dataToSign as CFData, &error) else {
      if let cfError = error?.takeRetainedValue() {
        ReactNativeBiometricDebug.debugLog("signData failed - \(cfError.localizedDescription)")
        let errorCode = CFErrorGetCode(cfError)
        // An auth-gated key that survived the no-interaction lookup still
        // fails here rather than prompting, because the no-UI context from
        // the lookup governs the key's authorization.
        if errorCode == Int(errSecInteractionNotAllowed) || (cfError as Error) is LAError {
          resolve(["success": false, "error": "Key requires user authentication. Use signWithOptions() instead.", "errorCode": "KEY_REQUIRES_AUTHENTICATION"])
          return
        }
      } else {
        ReactNativeBiometricDebug.debugLog("signData failed - Signature creation failed (unknown error)")
      }
      let biometricsError = ReactNativeBiometricsError.signatureCreationFailed
      resolve(["success": false, "error": biometricsError.errorInfo.message, "errorCode": biometricsError.errorInfo.code])
      return
    }

    ReactNativeBiometricDebug.debugLog("signData completed successfully")
    resolve(["success": true, "signature": (signature as Data).base64EncodedString()])
  }

  private func signData(_ data: String,
                        encoding: String,
                        algorithm: String?,
                        with key: MLDSAKey,
                        resolve: @escaping PromiseResolveBlock) {
    guard key.authentication == .none else {
      resolve(["success": false, "error": "Key requires user authentication. Use signWithOptions() instead.", "errorCode": "KEY_REQUIRES_AUTHENTICATION"])
      return
    }
    guard algorithm == nil || algorithm == MLDSAKey.algorithm else {
      resolve(["success": false, "error": "Algorithm \(algorithm ?? "") does not match the key type", "errorCode": "INVALID_ALGORITHM"])
      return
    }
    guard let message = encoding == "base64" ? Data(base64Encoded: data) : Data(data.utf8) else {
      resolve(["success": false, "error": "Invalid base64 data", "errorCode": "INVALID_INPUT_ENCODING"])
      return
    }
    key.authenticateAndSign(message, reason: "") { result in
      switch result {
      case .success(let signature):
        resolve(["success": true, "signature": signature.base64EncodedString()])
      case .failure(let error):
        resolve(["success": false, "error": error.errorInfo.message, "errorCode": error.errorInfo.code])
      }
    }
  }

  @objc
  public func validateSignature(_ keyAlias: NSString?,
                         data: NSString,
                         signature: NSString,
                         resolver resolve: @escaping PromiseResolveBlock,
                         rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("validateSignature called with keyAlias: \(keyAlias ?? "default")")
    
    // Enhanced input validation
    let dataString = data as String
    let signatureString = signature as String
    
    guard !dataString.isEmpty else {
      ReactNativeBiometricDebug.debugLog("validateSignature failed - Empty data provided")
      resolve(["valid": false, "error": "Empty data provided"])
      return
    }
    
    guard !signatureString.isEmpty else {
      ReactNativeBiometricDebug.debugLog("validateSignature failed - Empty signature provided")
      resolve(["valid": false, "error": "Empty signature provided"])
      return
    }
    
    let keyTag = getKeyAlias(keyAlias as String?)

    switch MLDSAKey.find(keyTag) {
    case .found(let key):
      guard let signatureData = Data(base64Encoded: signatureString) else {
        resolve(["valid": false, "error": "Invalid base64 signature format"])
        return
      }
      do {
        resolve(["valid": try key.isValidSignature(signatureData, for: Data(dataString.utf8))])
      } catch {
        resolve(["valid": false, "error": ReactNativeBiometricsError.signatureVerificationFailed.errorInfo.message])
      }
      return
    case .failed(let failure):
      resolve(["valid": false, "error": failure.error.errorInfo.message])
      return
    case .notFound:
      break
    }
    
    // Try to find the key - first with Secure Enclave (for EC keys), then without (for RSA keys)
    var result: CFTypeRef?
    var status: OSStatus
    
    // First try with Secure Enclave (for EC keys)
    let secureEnclaveQuery = createKeychainQuery(
      keyTag: keyTag,
      includeSecureEnclave: true,
      returnRef: true
    )
    
    status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)
    
    // If not found with Secure Enclave, try without (for RSA keys)
    if status == errSecItemNotFound {
      let regularQuery = createKeychainQuery(
        keyTag: keyTag,
        includeSecureEnclave: false,
        returnRef: true
      )
      
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }
    guard status == errSecSuccess else {
      let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
      ReactNativeBiometricDebug.debugLog("validateSignature failed - \(biometricsError.errorInfo.message)")
      resolve(["valid": false, "error": biometricsError.errorInfo.message])
      return
    }
    
    // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
    let keyRef = result as! SecKey
    
    guard let publicKey = SecKeyCopyPublicKey(keyRef) else {
      ReactNativeBiometricDebug.debugLog("validateSignature failed - Could not extract public key")
      resolve(["valid": false, "error": "Could not extract public key"])
      return
    }
    
    // Enhanced signature validation with detailed error context
    guard let signatureData = Data(base64Encoded: signatureString) else {
      ReactNativeBiometricDebug.debugLog("validateSignature failed - Invalid base64 signature format. Length: \(signatureString.count), First 20 chars: \(String(signatureString.prefix(20)))")
      resolve(["valid": false, "error": "Invalid base64 signature format"])
      return
    }
    
    guard let dataToVerify = dataString.data(using: .utf8) else {
      resolve(["valid": false, "error": "Data encoding failed"])
      return
    }
    var error: Unmanaged<CFError>?
    
    // Use the appropriate signature algorithm based on key type
    let algorithm = getSignatureAlgorithm(for: keyRef)
    
    let isValid = SecKeyVerifySignature(publicKey, algorithm, dataToVerify as CFData, signatureData as CFData, &error)
    
    if let cfError = error?.takeRetainedValue() {
      let biometricsError = ReactNativeBiometricsError.signatureVerificationFailed
      ReactNativeBiometricDebug.debugLog("validateSignature failed - \(cfError.localizedDescription)")
      resolve(["valid": false, "error": biometricsError.errorInfo.message])
    } else {
      ReactNativeBiometricDebug.debugLog("validateSignature completed - valid: \(isValid)")
      resolve(["valid": isValid])
    }
  }
  
  @objc
  public func sha256(_ data: NSString,
              inputEncoding: NSString?,
              resolver resolve: @escaping PromiseResolveBlock,
              rejecter reject: @escaping PromiseRejectBlock) {
    let encoding = (inputEncoding as String?) ?? "utf8"

    let dataBytes: Data
    if encoding.lowercased() == "base64" {
      guard let decoded = Data(base64Encoded: data as String) else {
        resolve(["hash": "", "error": "Invalid base64 data"])
        return
      }
      dataBytes = decoded
    } else {
      guard let utf8Data = (data as String).data(using: .utf8) else {
        resolve(["hash": "", "error": "UTF-8 encoding failed"])
        return
      }
      dataBytes = utf8Data
    }

    let hash = SHA256.hash(data: dataBytes)
    let hashData = Data(hash)
    resolve(["hash": hashData.base64EncodedString()])
  }

  @objc
  public func getKeyAttributes(_ keyAlias: NSString?,
                        resolver resolve: @escaping PromiseResolveBlock,
                        rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("getKeyAttributes called with keyAlias: \(keyAlias ?? "default")")
    
    let keyTag = getKeyAlias(keyAlias as String?)

    switch MLDSAKey.find(keyTag) {
    case .found(let key):
      resolve([
        "exists": true,
        "attributes": [
          "algorithm": MLDSAKey.algorithm,
          "keySize": 0,
          "purposes": ["sign", "verify"],
          "digests": [String](),
          "padding": [String](),
          "securityLevel": MLDSAKey.isHardwareBacked ? "Hardware" : "Software",
          "hardwareBacked": MLDSAKey.isHardwareBacked,
          "userAuthenticationRequired": key.authentication != .none
        ] as [String: Any]
      ])
      return
    case .failed(let failure):
      if case .keychain(errSecInteractionNotAllowed) = failure {
        resolve(["exists": true])
        return
      }
      let info = failure.error.errorInfo
      resolve(["exists": failure.itemExists, "error": info.message, "errorCode": info.code])
      return
    case .notFound:
      break
    }
    // Try to find the key - first with Secure Enclave (for EC keys), then without (for RSA keys)
    var result: CFTypeRef?
    var status: OSStatus
    
    // First try with Secure Enclave (for EC keys)
    var secureEnclaveQuery = createKeychainQuery(
      keyTag: keyTag,
      includeSecureEnclave: true,
      returnRef: true,
      returnAttributes: true
    )
    applyNoInteractionContext(&secureEnclaveQuery)
    
    status = SecItemCopyMatching(secureEnclaveQuery as CFDictionary, &result)
    
    // If not found with Secure Enclave, try without (for RSA keys)
    if status == errSecItemNotFound {
      var regularQuery = createKeychainQuery(
        keyTag: keyTag,
        includeSecureEnclave: false,
        returnRef: true,
        returnAttributes: true
      )
      applyNoInteractionContext(&regularQuery)
      
      status = SecItemCopyMatching(regularQuery as CFDictionary, &result)
    }
    guard status == errSecSuccess else {
      if status == errSecItemNotFound {
        ReactNativeBiometricDebug.debugLog("getKeyAttributes - Key not found")
        resolve(["exists": false])
      } else if status == errSecInteractionNotAllowed {
        ReactNativeBiometricDebug.debugLog("getKeyAttributes - Key exists but authentication required (UI disabled)")
        resolve([
          "exists": true,
          "attributes": [
            "userAuthenticationRequired": true
          ]
        ])
      } else {
        let biometricsError = ReactNativeBiometricsError.fromOSStatus(status)
        ReactNativeBiometricDebug.debugLog("getKeyAttributes failed - \(biometricsError.errorInfo.message)")
        resolve(["exists": false, "error": biometricsError.errorInfo.message, "errorCode": biometricsError.errorInfo.code])
      }
      return
    }
    
    guard let keyItem = result as? [String: Any],
          let keyRefValue = keyItem[kSecValueRef as String] else {
      ReactNativeBiometricDebug.debugLog("getKeyAttributes failed - Invalid key reference")
      handleErrorWithResult(.invalidKeyReference, resolve: resolve)
      return
    }
    
    // Force cast SecKey since conditional downcast to CoreFoundation types always succeeds
    let keyRef = keyRefValue as! SecKey
    
    let keyAttributes = SecKeyCopyAttributes(keyRef) as? [String: Any] ?? [:]
    let keySize = keyAttributes[kSecAttrKeySizeInBits as String] as? Int ?? 0
    let keyType = keyAttributes[kSecAttrKeyType as String] as? String ?? "Unknown"
    let isHardwareBacked = keyAttributes[kSecAttrTokenID as String] != nil

    // Default key purposes for biometric keys (sign and verify)
    let keyPurposes = ["sign", "verify"]

    // A key without an access control (no-auth RSA / simulator keys) never
    // requires user authentication. A key with one usually does — except the
    // no-auth Secure Enclave ACL, which carries only .privateKeyUsage.
    let accessControlValue =
      keyItem[kSecAttrAccessControl as String] ?? keyAttributes[kSecAttrAccessControl as String]
    var userAuthenticationRequired = accessControlValue != nil
    if let accessControlValue = accessControlValue,
       let noAuthReference = SecAccessControlCreateWithFlags(
         kCFAllocatorDefault,
         kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
         [.privateKeyUsage],
         nil
       ),
       CFEqual(accessControlValue as! SecAccessControl, noAuthReference) {
      userAuthenticationRequired = false
    }

    let attributes: [String: Any] = [
      "algorithm": keyType == kSecAttrKeyTypeRSA as String ? "RSA" : "EC",
      "keySize": keySize,
      "purposes": keyPurposes,
      "digests": ["SHA256"],
      "padding": ["PKCS1"],
      "securityLevel": isHardwareBacked ? "Hardware" : "Software",
      "hardwareBacked": isHardwareBacked,
      "userAuthenticationRequired": userAuthenticationRequired
    ]
    
    ReactNativeBiometricDebug.debugLog("getKeyAttributes completed successfully")
    resolve(["exists": true, "attributes": attributes])
  }
  
  @objc
  public func getSupportedKeyTypes(_ resolver: @escaping PromiseResolveBlock,
                                rejecter reject: @escaping PromiseRejectBlock) {
    // Creating the test key takes time, so it stays off the queue the modules share.
    DispatchQueue.global(qos: .userInitiated).async {
      let keyTypes = supportedKeyTypes()
      ReactNativeBiometricDebug.debugLog("getSupportedKeyTypes completed: \(keyTypes)")
      resolver(keyTypes)
    }
  }

  @objc
  public func getDeviceIntegrityStatus(_ resolver: @escaping PromiseResolveBlock,
                                rejecter reject: @escaping PromiseRejectBlock) {
    ReactNativeBiometricDebug.debugLog("getDeviceIntegrityStatus called")

    // The global function from Utils.swift; includes a localhost port probe,
    // so stay off the main thread.
    DispatchQueue.global(qos: .userInitiated).async {
      let integrityStatus = buildDeviceIntegrityStatus()
      ReactNativeBiometricDebug.debugLog("Device integrity check completed - isCompromised: \(integrityStatus["isCompromised"] as? Bool ?? false)")
      resolver(integrityStatus)
    }
  }

  // MARK: - Biometric Change Detection

  private func setupBiometricChangeDetection() {
    // Listen for app becoming active to check for biometric changes
    biometricChangeObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.didBecomeActiveNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.checkForBiometricChanges()
    }
  }

  private func getCurrentBiometricState() -> BiometricState {
    let context = LAContext()
    var error: NSError?
    let available = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)

    var biometryType: String = "None"
    var enrolledCount = 0
    var domainState: Data?

    if available {
      if #available(iOS 11.0, *) {
        switch context.biometryType {
        case .faceID:
          biometryType = "FaceID"
        case .touchID:
          biometryType = "TouchID"
        default:
          if #available(iOS 17.0, *), context.biometryType == .opticID {
            biometryType = "OpticID"
          } else {
            biometryType = "Biometrics"
          }
        }
      } else {
        biometryType = "Biometrics"
      }

      // Capture domain state for enrollment change detection
      // This changes whenever biometric enrollments are added/removed
      domainState = context.evaluatedPolicyDomainState

      // Set enrolledCount to 1 if available (actual count not exposed by iOS)
      enrolledCount = 1
    }

    return BiometricState(
      available: available,
      biometryType: biometryType,
      enrolledCount: enrolledCount,
      domainState: domainState
    )
  }

  private func checkForBiometricChanges() {
    let currentState = getCurrentBiometricState()

    guard let lastState = lastBiometricState else {
      lastBiometricState = currentState
      ReactNativeBiometricDebug.debugLog("Initial biometric state recorded")
      return
    }

    var changeType: String?

    // Detect changes with priority order
    if lastState.available != currentState.available {
      // Availability changed (biometrics enabled/disabled)
      changeType = currentState.available ? "BIOMETRIC_ENABLED" : "BIOMETRIC_DISABLED"
    } else if lastState.biometryType != currentState.biometryType {
      // Hardware type changed (e.g., device replacement)
      changeType = "HARDWARE_UNAVAILABLE"
    } else if lastState.domainState != currentState.domainState {
      // Domain state changed - this detects enrollment changes
      // (fingerprints/faces added or removed)
      changeType = "ENROLLMENT_CHANGED"
      ReactNativeBiometricDebug.debugLog("Domain state changed - enrollment modification detected")
    }

    if let changeType = changeType {
      let event: [String: Any] = [
        "timestamp": Date().timeIntervalSince1970 * 1000,
        "changeType": changeType,
        "biometryType": currentState.biometryType,
        "available": currentState.available,
        "enrolled": currentState.enrolledCount > 0
      ]

      onBiometricChange?(event)
      lastBiometricState = currentState
      ReactNativeBiometricDebug.debugLog("Biometric state changed: \(changeType)")
    }
  }
}
