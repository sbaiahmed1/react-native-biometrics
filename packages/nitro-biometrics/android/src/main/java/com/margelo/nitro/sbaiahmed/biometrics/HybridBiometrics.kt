package com.margelo.nitro.sbaiahmed.biometrics

import com.margelo.nitro.core.AnyJSON
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.invoke
import com.margelo.nitro.renderer.AndroidHost
import com.sbaiahmed1.reactnativebiometrics.Promise
import com.sbaiahmed1.reactnativebiometrics.ReactNativeBiometricsSharedImpl
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import com.margelo.nitro.core.Promise as NitroPromise

/** Forwards every call to the core shared with the React Native package. */
class HybridBiometrics : HybridBiometricsSpec() {
  private val core = ReactNativeBiometricsSharedImpl(AndroidHost.context.applicationContext, NitroUIHost)
  private val listeners = CopyOnWriteArrayList<Callback<(event: AnyJSON) -> Unit>>()

  init {
    AndroidHost.register(NitroUIHost)
    // A reload creates a new instance without telling the old one.
    val previous = current.getAndSet(core)
    if (previous != null) thread.execute { previous.stopBiometricChangeDetection() }
    core.setBiometricChangeListener { event ->
      val json = toAnyJSON(event)
      for (listener in listeners) listener(json)
    }
  }

  override fun isSensorAvailable(biometricStrength: String?) = reply { core.isSensorAvailable(biometricStrength, it) }

  override fun simplePrompt(promptMessage: String, biometricStrength: String?) =
    reply { core.simplePrompt(promptMessage, "Cancel", biometricStrength, it) }

  override fun authenticateWithOptions(options: AnyJSON) = reply { core.authenticateWithOptions(options.toReadableMap(), it) }

  override fun getSupportedKeyTypes() = reply { core.getSupportedKeyTypes(it) }

  override fun createKeysWithOptions(options: AnyJSON) = reply { core.createKeysWithOptions(options.toReadableMap(), it) }

  override fun getPublicKey(keyAlias: String?) = reply { core.getPublicKey(keyAlias, it) }

  override fun deleteKeys(keyAlias: String?) = reply { core.deleteKeys(keyAlias, it) }

  override fun getAllKeys(customAlias: String?) = reply { core.getAllKeys(customAlias, it) }

  override fun isKeyValid(keyAlias: String?) = reply { core.isKeyValid(keyAlias, it) }

  override fun getKeyAttributes(keyAlias: String?) = reply { core.getKeyAttributes(keyAlias, it) }

  override fun validateKeyIntegrity(keyAlias: String?) = reply { core.validateKeyIntegrity(keyAlias, it) }

  override fun configureKeyAlias(keyAlias: String) = reply { core.configureKeyAlias(keyAlias, it) }

  override fun getDefaultKeyAlias() = reply { core.getDefaultKeyAlias(it) }

  override fun signData(options: AnyJSON) = reply { core.signData(options.toReadableMap(), it) }

  override fun signWithPrompt(
    keyAlias: String?,
    data: String,
    promptTitle: String?,
    promptSubtitle: String?,
    cancelButtonText: String?,
    biometricStrength: String?,
    disableDeviceFallback: Boolean,
    inputEncoding: String,
  ) = reply {
    core.verifyKeySignature(
      keyAlias,
      data,
      promptTitle,
      promptSubtitle,
      cancelButtonText,
      biometricStrength,
      disableDeviceFallback,
      inputEncoding,
      it,
    )
  }

  override fun validateSignature(keyAlias: String, data: String, signature: String) =
    reply { core.validateSignature(keyAlias, data, signature, it) }

  override fun sha256(data: String, inputEncoding: String) = reply { core.sha256(data, inputEncoding, it) }

  override fun getDiagnosticInfo() = reply { core.getDiagnosticInfo(it) }

  override fun runBiometricTest() = reply { core.runBiometricTest(it) }

  override fun setDebugMode(enabled: Boolean) = reply { core.setDebugMode(enabled, it) }

  override fun getDeviceIntegrityStatus() = reply { core.getDeviceIntegrityStatus(it) }

  override fun startBiometricChangeDetection() =
    reply {
      core.startBiometricChangeDetection()
      it.resolve(null)
    }

  override fun stopBiometricChangeDetection() =
    reply {
      core.stopBiometricChangeDetection()
      it.resolve(null)
    }

  override fun addOnBiometricChangeListener(listener: Callback<(event: AnyJSON) -> Unit>): Subscription {
    listeners.add(listener)
    return Subscription(
      Callback.native {
        listeners.remove(listener)
        Unit
      }
    )
  }

  /** Runs [call] on the core's thread and answers JavaScript with whatever the core settles its promise with. */
  private fun reply(call: (Promise) -> Unit): NitroPromise<NativeReply> {
    val result = NitroPromise<NativeReply>()
    // Settling a Nitro promise twice aborts a debug build. React Native ignores it.
    val isSettled = AtomicBoolean()
    val promise =
      object : Promise {
        override fun resolve(value: Any?) {
          // A prompt settles on the main thread, outside the catch below.
          val json = runCatching { value?.let { toAnyJSON(it) } }
          if (!isSettled.compareAndSet(false, true)) return
          json.fold({ result.resolve(NativeReply(it, null)) }, { result.reject(it) })
        }

        override fun reject(code: String, message: String?, throwable: Throwable?) {
          if (isSettled.compareAndSet(false, true)) result.resolve(NativeReply(null, NativeError(code, message ?: code)))
        }
      }
    thread.execute {
      try {
        call(promise)
      } catch (error: Throwable) {
        if (isSettled.compareAndSet(false, true)) result.reject(error)
      }
    }
    return result
  }

  companion object : HybridBiometricsSpec.Companion {
    private val current = AtomicReference<ReactNativeBiometricsSharedImpl?>()

    // NitroUI calls in on the main thread, where a slow Keystore operation would freeze the app.
    private val thread = Executors.newSingleThreadExecutor { Thread(it, "biometrics") }

    override fun constructor() = HybridBiometrics()
  }
}
