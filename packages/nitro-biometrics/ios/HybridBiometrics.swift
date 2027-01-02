internal import Foundation
internal import NitroModules
internal import os
internal import SbaiBiometricsCore

/// Forwards every call to the core shared with the React Native package.
final class HybridBiometrics: HybridBiometricsSpec {
  // NitroUI calls in on the main thread, and SecKeyCreateSignature blocks until the user answers the prompt.
  private static let queue = DispatchQueue(label: "com.sbaiahmed1.biometrics")

  private let core = ReactNativeBiometricsImpl()
  // Only used on the main thread: JavaScript runs there, and the core reports changes there.
  private var listeners: [Int: any Callback<AnyJSON, Void>] = [:]
  private var nextListenerID = 0

  override init() throws {
    try super.init()
    core.onBiometricChange = { [weak self] event in
      guard let self, let json = try? AnyJSON(core: event) else { return }
      for listener in self.listeners.values { listener(json) }
    }
  }

  // iOS has a single biometric strength, so the core does not take one here or in simplePrompt.
  func isSensorAvailable(biometricStrength: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.isSensorAvailable($0, rejecter: $1) }
  }

  func simplePrompt(promptMessage: String, biometricStrength: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.simplePrompt(promptMessage as NSString, resolver: $0, rejecter: $1) }
  }

  func authenticateWithOptions(options: AnyJSON) throws -> any Promise<NativeReply> {
    return reply { [core] in core.authenticateWithOptions(options.dictionary, resolver: $0, rejecter: $1) }
  }

  func getSupportedKeyTypes() throws -> any Promise<NativeReply> {
    return reply { [core] in core.getSupportedKeyTypes($0, rejecter: $1) }
  }

  func createKeysWithOptions(options: AnyJSON) throws -> any Promise<NativeReply> {
    return reply { [core] in core.createKeysWithOptions(options.dictionary, resolver: $0, rejecter: $1) }
  }

  func getPublicKey(keyAlias: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.getPublicKey(keyAlias as NSString?, resolver: $0, rejecter: $1) }
  }

  func deleteKeys(keyAlias: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.deleteKeys(keyAlias as NSString?, resolver: $0, rejecter: $1) }
  }

  func getAllKeys(customAlias: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.getAllKeys(customAlias as NSString?, resolver: $0, rejecter: $1) }
  }

  func isKeyValid(keyAlias: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.isKeyValid(keyAlias as NSString?, resolver: $0, rejecter: $1) }
  }

  func getKeyAttributes(keyAlias: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.getKeyAttributes(keyAlias as NSString?, resolver: $0, rejecter: $1) }
  }

  func validateKeyIntegrity(keyAlias: String?) throws -> any Promise<NativeReply> {
    return reply { [core] in core.validateKeyIntegrity(keyAlias as NSString?, resolver: $0, rejecter: $1) }
  }

  func configureKeyAlias(keyAlias: String) throws -> any Promise<NativeReply> {
    return reply { [core] in core.configureKeyAlias(keyAlias as NSString, resolver: $0, rejecter: $1) }
  }

  func getDefaultKeyAlias() throws -> any Promise<NativeReply> {
    return reply { [core] in core.getDefaultKeyAlias($0, rejecter: $1) }
  }

  func signData(options: AnyJSON) throws -> any Promise<NativeReply> {
    return reply { [core] in core.signData(options.dictionary, resolver: $0, rejecter: $1) }
  }

  func signWithPrompt(
    keyAlias: String?,
    data: String,
    promptTitle: String?,
    promptSubtitle: String?,
    cancelButtonText: String?,
    biometricStrength: String?,
    disableDeviceFallback: Bool,
    inputEncoding: String
  ) throws -> any Promise<NativeReply> {
    return reply { [core] in
      core.verifyKeySignatureWithOptions(
        keyAlias as NSString?,
        data: data as NSString,
        promptTitle: promptTitle as NSString?,
        promptSubtitle: promptSubtitle as NSString?,
        cancelButtonText: cancelButtonText as NSString?,
        biometricStrength: biometricStrength as NSString?,
        disableDeviceFallback: NSNumber(value: disableDeviceFallback),
        inputEncoding: inputEncoding as NSString,
        resolver: $0,
        rejecter: $1
      )
    }
  }

  func validateSignature(keyAlias: String, data: String, signature: String) throws -> any Promise<NativeReply> {
    return reply { [core] in
      core.validateSignature(
        keyAlias as NSString,
        data: data as NSString,
        signature: signature as NSString,
        resolver: $0,
        rejecter: $1
      )
    }
  }

  func sha256(data: String, inputEncoding: String) throws -> any Promise<NativeReply> {
    return reply { [core] in
      core.sha256(data as NSString, inputEncoding: inputEncoding as NSString, resolver: $0, rejecter: $1)
    }
  }

  func getDiagnosticInfo() throws -> any Promise<NativeReply> {
    return reply { [core] in core.getDiagnosticInfo($0, rejecter: $1) }
  }

  func runBiometricTest() throws -> any Promise<NativeReply> {
    return reply { [core] in core.runBiometricTest($0, rejecter: $1) }
  }

  func setDebugMode(enabled: Bool) throws -> any Promise<NativeReply> {
    return reply { [core] in core.setDebugMode(enabled, resolver: $0, rejecter: $1) }
  }

  func getDeviceIntegrityStatus() throws -> any Promise<NativeReply> {
    return reply { [core] in core.getDeviceIntegrityStatus($0, rejecter: $1) }
  }

  func startBiometricChangeDetection() throws -> any Promise<NativeReply> {
    return reply { [core] in core.startBiometricChangeDetection($0, rejecter: $1) }
  }

  func stopBiometricChangeDetection() throws -> any Promise<NativeReply> {
    return reply { [core] in core.stopBiometricChangeDetection($0, rejecter: $1) }
  }

  func addOnBiometricChangeListener(listener: any Callback<AnyJSON, Void>) throws -> Subscription {
    let id = nextListenerID
    nextListenerID += 1
    listeners[id] = listener
    return Subscription(remove: .native { [weak self] in
      self?.listeners[id] = nil
    })
  }

  /// Runs `call` on the core's queue and answers JavaScript with whatever the core resolves or rejects with.
  private func reply(
    _ call: @escaping (@escaping PromiseResolveBlock, @escaping PromiseRejectBlock) -> Void
  ) -> any Promise<NativeReply> {
    let promise: any Promise<NativeReply> = .pending()
    // Settling a Nitro promise twice aborts a debug build. React Native ignores it.
    let isSettled = OSAllocatedUnfairLock(initialState: false)
    let settle = { (action: () -> Void) in
      let isFirst = isSettled.withLock { settled in
        defer { settled = true }
        return !settled
      }
      if isFirst { action() }
    }
    Self.queue.async {
      call(
        { value in
          do {
            let json = try value.map { try AnyJSON(core: $0) }
            settle { promise.resolve(result: NativeReply(value: json, error: nil)) }
          } catch {
            settle { promise.reject(error: error) }
          }
        },
        { code, message, _ in
          let code = code ?? "UNKNOWN_ERROR"
          let error = NativeError(code: code, message: message ?? code)
          settle { promise.resolve(result: NativeReply(value: nil, error: error)) }
        }
      )
    }
    return promise
  }
}
