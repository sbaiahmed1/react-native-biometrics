import CryptoKit
import Foundation
import LocalAuthentication
import Security

/// An ML-DSA-65 key as the Keychain stores it. CryptoKit has no SecKey for this
/// key type, so the library keeps the encrypted key it returns.
struct MLDSAKey: Codable {
  enum Authentication: String, Codable {
    case none
    case biometrics
    case biometricsOrPasscode
  }

  static let keyType = "mldsa65"
  static let algorithm = "ML-DSA-65"

  /// The private key, encrypted by the Secure Enclave that created it.
  let representation: Data
  let rawPublicKey: Data
  let authentication: Authentication

  /// The simulator emulates the Secure Enclave in software.
  static var isHardwareBacked: Bool {
    #if targetEnvironment(simulator)
    return false
    #else
    return true
    #endif
  }

  /// SHA-256 of the public key, which identifies one generation of a key.
  var fingerprint: Data {
    return Data(SHA256.hash(data: rawPublicKey))
  }

  /// The public key as base64 X.509 SubjectPublicKeyInfo DER (RFC 9881).
  var publicKeySPKIBase64: String {
    let algorithmIdentifier: [UInt8] = [
      0x30, 0x0B,  // SEQUENCE, length 11
      0x06, 0x09,  // OID, length 9
      0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x03, 0x12  // 2.16.840.1.101.3.4.3.18 (id-ml-dsa-65)
    ]
    return encodeSPKI(algorithmIdentifier: algorithmIdentifier, publicKey: rawPublicKey).base64EncodedString()
  }
}

// MARK: - Secure Enclave

extension MLDSAKey {
  private static let supportLock = NSLock()
  private static var knownSupport: Bool?

  /// Whether this device can create the key. Creates one and does not store it.
  /// The answer is remembered, except for a failure that can be temporary.
  static var isSupported: Bool {
    supportLock.lock()
    defer { supportLock.unlock() }
    if let knownSupport = knownSupport {
      return knownSupport
    }
    do {
      _ = try create(authentication: .none, useBiometryCurrentSet: false)
      knownSupport = true
      return true
    } catch ReactNativeBiometricsError.keyTypeNotSupported {
      knownSupport = false
      return false
    } catch {
      return false
    }
  }

  /// Creates a key in the Secure Enclave without storing it. Throws
  /// `keyTypeNotSupported` when the OS or the device has no ML-DSA.
  static func create(authentication: Authentication, useBiometryCurrentSet: Bool) throws -> MLDSAKey {
    // Swift 6.2 ships with Xcode 26, the first with ML-DSA in CryptoKit.
    #if compiler(>=6.2)
    guard #available(iOS 26.0, *), SecureEnclave.isAvailable else {
      throw ReactNativeBiometricsError.keyTypeNotSupported
    }
    guard let accessControl = accessControl(for: authentication, useBiometryCurrentSet: useBiometryCurrentSet) else {
      throw ReactNativeBiometricsError.accessControlCreationFailed
    }
    let privateKey: SecureEnclave.MLDSA65.PrivateKey
    do {
      privateKey = try SecureEnclave.MLDSA65.PrivateKey(accessControl: accessControl)
    } catch {
      // Only a Secure Enclave that still creates EC keys shows that ML-DSA itself is missing.
      if (try? SecureEnclave.MLDSA65.PrivateKey()) == nil, (try? SecureEnclave.P256.Signing.PrivateKey()) != nil {
        throw ReactNativeBiometricsError.keyTypeNotSupported
      }
      throw error
    }
    return MLDSAKey(
      representation: privateKey.dataRepresentation,
      rawPublicKey: privateKey.publicKey.rawRepresentation,
      authentication: authentication
    )
    #else
    throw ReactNativeBiometricsError.keyTypeNotSupported
    #endif
  }

  /// Signs with a context that is already authenticated when the key needs it.
  func sign(_ data: Data, context: LAContext) throws -> Data {
    #if compiler(>=6.2)
    guard #available(iOS 26.0, *) else {
      throw ReactNativeBiometricsError.keyTypeNotSupported
    }
    let privateKey = try SecureEnclave.MLDSA65.PrivateKey(
      dataRepresentation: representation,
      authenticationContext: context
    )
    return try privateKey.signature(for: data)
    #else
    throw ReactNativeBiometricsError.keyTypeNotSupported
    #endif
  }

  func isValidSignature(_ signature: Data, for data: Data) throws -> Bool {
    #if compiler(>=6.2)
    guard #available(iOS 26.0, *) else {
      throw ReactNativeBiometricsError.keyTypeNotSupported
    }
    return try MLDSA65.PublicKey(rawRepresentation: rawPublicKey).isValidSignature(signature, for: data)
    #else
    throw ReactNativeBiometricsError.keyTypeNotSupported
    #endif
  }

  /// Shows the prompt the key needs, if any, and then signs.
  func authenticateAndSign(
    _ data: Data,
    reason: String,
    cancelTitle: String? = nil,
    completion: @escaping (Result<Data, ReactNativeBiometricsError>) -> Void
  ) {
    let context = LAContext()
    let finish = {
      completion(Result { try self.sign(data, context: context) }.mapError(Self.biometricsError))
    }

    let policy: LAPolicy
    switch authentication {
    case .none:
      context.interactionNotAllowed = true
      finish()
      return
    case .biometrics:
      policy = .deviceOwnerAuthenticationWithBiometrics
      context.localizedFallbackTitle = ""
    case .biometricsOrPasscode:
      policy = .deviceOwnerAuthentication
    }

    context.localizedCancelTitle = cancelTitle
    context.evaluatePolicy(policy, localizedReason: reason) { success, error in
      if success {
        finish()
      } else {
        completion(.failure(error.map(Self.biometricsError) ?? .authenticationFailed))
      }
    }
  }

  private static func biometricsError(_ error: Error) -> ReactNativeBiometricsError {
    ReactNativeBiometricDebug.debugLog("ML-DSA operation failed - \(error)")
    if let biometricsError = error as? ReactNativeBiometricsError {
      return biometricsError
    }
    if let laError = error as? LAError {
      return .fromLAError(laError)
    }
    return .signatureCreationFailed
  }

  private static func accessControl(
    for authentication: Authentication,
    useBiometryCurrentSet: Bool
  ) -> SecAccessControl? {
    var flags: SecAccessControlCreateFlags = .privateKeyUsage
    // The simulator refuses keys that need authentication, so there only the prompt protects them.
    #if !targetEnvironment(simulator)
    switch authentication {
    case .none:
      break
    case .biometrics:
      flags.insert(useBiometryCurrentSet ? .biometryCurrentSet : .biometryAny)
    case .biometricsOrPasscode:
      flags.insert(.userPresence)
    }
    #endif
    return SecAccessControlCreateWithFlags(kCFAllocatorDefault, accessibility(for: authentication), flags, nil)
  }

  private static func accessibility(for authentication: Authentication) -> CFString {
    return authentication == .none
      ? kSecAttrAccessibleWhenUnlockedThisDeviceOnly
      : kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly
  }
}

// MARK: - Keychain

extension MLDSAKey {
  enum Lookup {
    case found(MLDSAKey)
    case notFound
    /// The Keychain could not return the key. It exists when the status is
    /// `errSecInteractionNotAllowed`, which the Keychain reports on a locked device.
    case failed(OSStatus)

    /// Why `failIfExists` stops a creation, or nil when the lookup found no key.
    var existenceError: ReactNativeBiometricsError? {
      switch self {
      case .notFound: return nil
      case .found, .failed(errSecDecode): return .keyAlreadyExists
      case .failed(let status): return MLDSAKey.existenceError(status)
      }
    }
  }

  /// The same answer for the status of a Keychain lookup.
  static func existenceError(_ status: OSStatus) -> ReactNativeBiometricsError? {
    switch status {
    case errSecItemNotFound:
      return nil
    case errSecSuccess, errSecInteractionNotAllowed:
      return .keyAlreadyExists
    default:
      return .fromOSStatus(status)
    }
  }

  static func lookupError(_ status: OSStatus) -> ReactNativeBiometricsError {
    return status == errSecDecode ? .invalidKeyReference : .fromOSStatus(status)
  }

  private static func keychainQuery(for keyTag: String) -> [String: Any] {
    return [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "ReactNativeBiometricsMLDSA65",
      kSecAttrAccount as String: keyTag
    ]
  }

  /// Finds the key without a prompt.
  static func find(_ keyTag: String) -> Lookup {
    var query = keychainQuery(for: keyTag)
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne

    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    switch status {
    case errSecSuccess:
      guard let data = result as? Data,
            let key = try? PropertyListDecoder().decode(MLDSAKey.self, from: data) else {
        return .failed(errSecDecode)
      }
      return .found(key)
    case errSecItemNotFound:
      return .notFound
    default:
      // errSecDecode is kept for an item that is there but holds no readable key.
      return .failed(status == errSecDecode ? errSecInternalComponent : status)
    }
  }

  /// Stores the key. With `replacing` false, the Keychain refuses a tag that
  /// already has an ML-DSA key with `errSecDuplicateItem`.
  func store(as keyTag: String, replacing: Bool = true) -> OSStatus {
    let encoder = PropertyListEncoder()
    encoder.outputFormat = .binary
    guard let data = try? encoder.encode(self) else {
      return errSecParam
    }
    let query = Self.keychainQuery(for: keyTag)
    let values: [String: Any] = [
      kSecValueData as String: data,
      kSecAttrAccessible as String: Self.accessibility(for: authentication)
    ]
    if replacing {
      let status = SecItemUpdate(query as CFDictionary, values as CFDictionary)
      guard status == errSecItemNotFound else {
        return status
      }
    }
    return SecItemAdd(query.merging(values) { _, new in new } as CFDictionary, nil)
  }

  /// Deletes the key. Succeeds when there is none.
  static func delete(_ keyTag: String) -> OSStatus {
    let status = SecItemDelete(keychainQuery(for: keyTag) as CFDictionary)
    return status == errSecItemNotFound ? errSecSuccess : status
  }
}
