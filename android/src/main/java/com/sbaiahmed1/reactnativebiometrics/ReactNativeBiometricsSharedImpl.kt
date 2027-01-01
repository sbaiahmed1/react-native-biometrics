package com.sbaiahmed1.reactnativebiometrics

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.bridge.LifecycleEventListener
import java.io.IOException
import java.security.InvalidAlgorithmParameterException
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.KeyStoreException
import java.security.NoSuchAlgorithmException
import java.security.NoSuchProviderException
import java.security.Signature
import java.security.UnrecoverableKeyException
import java.security.cert.CertificateException
import java.security.MessageDigest
import java.security.interfaces.RSAPublicKey
import androidx.core.content.edit

/**
 * Shared implementation for ReactNativeBiometrics that contains all the core logic.
 * The TurboModule in ReactNativeBiometricsModule delegates every call here.
 */
class ReactNativeBiometricsSharedImpl(private val context: ReactApplicationContext) {

  companion object {
    const val DEFAULT_KEY_ALIAS = "biometric_key"
    const val PREFS_NAME = "ReactNativeBiometricsPrefs"
    const val KEY_ALIAS_PREF = "keyAlias"

    // On some OEM builds (observed on Motorola and Xiaomi devices) the Keystore auth token
    // produced by a successful BiometricPrompt authentication is delivered asynchronously and
    // may not have reached Keystore when onAuthenticationSucceeded fires, so an immediate
    // sign() aborts the CryptoObject-bound operation with KEY_USER_NOT_AUTHENTICATED (-26)
    // even though the user genuinely authenticated.
    // See https://issuetracker.google.com/issues/129937212
    const val AUTH_TOKEN_PROPAGATION_DELAY_MS = 150L
    const val SIGN_RETRY_DELAY_MS = 250L

    // Lets StrongBox finish tearing down the dropped operation before the second prompt begins a new one.
    const val REPROMPT_DELAY_MS = 500L

    // Message of the UnrecoverableKeyException that KeyStore.getKey() throws for a
    // permanently invalidated key (AndroidKeyStoreProvider.loadAndroidKeyStoreKeyFromKeystore).
    const val KEY_INVALIDATED_ON_LOAD_MESSAGE = "User changed or deleted their auth credentials"
  }

  // Data class for biometric state tracking
  private data class BiometricState(
    val available: Boolean,
    val enrolled: Boolean,
    val biometryType: String,
    val keyCount: Int,
    val statusCode: Int
  ) {
    // Declared in the body so it is not part of equals(): two snapshots taken
    // at different times must compare equal when nothing else changed.
    val timestamp: Long = System.currentTimeMillis()

    fun toWritableMap(): WritableMap {
      val map = Arguments.createMap()
      map.putBoolean("available", available)
      map.putBoolean("enrolled", enrolled)
      map.putString("biometryType", biometryType)
      map.putInt("keyCount", keyCount)
      map.putInt("statusCode", statusCode)
      map.putLong("timestamp", timestamp)
      return map
    }
  }

  // Biometric change detection
  private var biometricChangeListener: ((WritableMap) -> Unit)? = null
  private var isDetectionActive = false
  private var lastBiometricState: BiometricState? = null

  // Lifecycle listener for detecting when app resumes (similar to iOS approach)
  private val lifecycleListener = object : LifecycleEventListener {
    override fun onHostResume() {
      // Check for biometric changes when app comes to foreground
      debugLog("onHostResume called - isDetectionActive: $isDetectionActive")

      if (isDetectionActive) {
        debugLog("App resumed - checking for biometric changes")
        checkForBiometricChanges()
      }
    }

    override fun onHostPause() {
      // No action needed on pause
      debugLog("onHostPause called")
    }

    override fun onHostDestroy() {
      // Cleanup on destroy
      debugLog("onHostDestroy called")
      stopBiometricChangeDetection()
    }
  }

  private var configuredKeyAlias: String? = null

  private fun getKeyAlias(keyAlias: String? = null): String {
    return keyAlias ?: configuredKeyAlias ?: run {
      val sharedPrefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      sharedPrefs.getString(KEY_ALIAS_PREF, DEFAULT_KEY_ALIAS) ?: DEFAULT_KEY_ALIAS
    }
  }

  private fun createSignatureErrorResult(message: String, code: String): WritableMap {
    val errorResult = Arguments.createMap()
    errorResult.putBoolean("success", false)
    errorResult.putString("error", message)
    errorResult.putString("errorCode", code)
    errorResult.putInt("authType", 0)
    return errorResult
  }

  private fun isUserNotAuthenticatedError(error: Throwable): Boolean {
    return generateSequence(error) { it.cause }.any {
      it is android.security.keystore.UserNotAuthenticatedException ||
        it.message?.contains("user not authenticated", ignoreCase = true) == true
    }
  }

  private fun isInvalidOperationHandleError(error: Throwable): Boolean {
    return generateSequence(error) { it.cause }.any {
      it.message?.contains("INVALID_OPERATION_HANDLE") == true ||
        it.message?.contains("invalid operation handle", ignoreCase = true) == true
    }
  }

  private fun mapBiometricPromptErrorCode(errorCode: Int): String {
    return when (errorCode) {
      BiometricPrompt.ERROR_USER_CANCELED -> "USER_CANCELED"
      BiometricPrompt.ERROR_NEGATIVE_BUTTON -> "USER_CANCELED"
      BiometricPrompt.ERROR_HW_UNAVAILABLE -> "BIOMETRIC_UNAVAILABLE"
      BiometricPrompt.ERROR_UNABLE_TO_PROCESS -> "BIOMETRIC_ERROR"
      BiometricPrompt.ERROR_TIMEOUT -> "BIOMETRIC_TIMEOUT"
      BiometricPrompt.ERROR_NO_SPACE -> "BIOMETRIC_ERROR"
      BiometricPrompt.ERROR_CANCELED -> "SYSTEM_CANCELED"
      BiometricPrompt.ERROR_LOCKOUT -> "BIOMETRIC_LOCKOUT"
      BiometricPrompt.ERROR_VENDOR -> "BIOMETRIC_ERROR"
      BiometricPrompt.ERROR_LOCKOUT_PERMANENT -> "BIOMETRIC_LOCKOUT_PERMANENT"
      BiometricPrompt.ERROR_NO_BIOMETRICS -> "NO_BIOMETRICS_ENROLLED"
      BiometricPrompt.ERROR_HW_NOT_PRESENT -> "NO_BIOMETRIC_HARDWARE"
      BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL -> "NO_DEVICE_CREDENTIAL"
      else -> "BIOMETRIC_ERROR"
    }
  }

  fun isSensorAvailable(promise: Promise) {
    debugLog("isSensorAvailable called")
    isSensorAvailable(null, promise)
  }

  fun isSensorAvailable(biometricStrength: String?, promise: Promise) {
    debugLog("isSensorAvailable called with biometricStrength: $biometricStrength")
    try {
      val biometricManager = BiometricManager.from(context)
      val result = Arguments.createMap()

      // Use shared helper to determine authenticator with fallback logic
      val authResult = BiometricUtils.determineAuthenticator(context, biometricStrength)
      val authenticator = authResult.authenticator
      val status = biometricManager.canAuthenticate(authenticator)

      debugLog("Biometric status: $status for authenticator: $authenticator")
      if (authResult.fallbackUsed) {
        debugLog("Fallback to weak biometrics was used")
        result.putString("fallbackUsed", "weak")
      }

      when (status) {
        BiometricManager.BIOMETRIC_SUCCESS -> {
          debugLog("Biometric authentication available")
          result.putBoolean("available", true)
          result.putString("biometryType", "Biometrics")
          result.putString("biometricStrength", authResult.actualStrength)
        }
        BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> {
          debugLog("No biometric hardware available")
          result.putBoolean("available", false)
          result.putString("error", "No biometric hardware available")
          result.putString("errorCode", "BiometricErrorNoHardware")
        }
        BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE -> {
          debugLog("Biometric hardware unavailable")
          result.putBoolean("available", false)
          result.putString("error", "Biometric hardware unavailable")
          result.putString("errorCode", "BiometricErrorHwUnavailable")
        }
        BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> {
          debugLog("No biometric credentials enrolled")
          result.putBoolean("available", false)
          result.putString("error", "No biometric credentials enrolled")
          result.putString("errorCode", "BiometricErrorNoneEnrolled")
        }
        BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED -> {
          debugLog("Security update required")
          result.putBoolean("available", false)
          result.putString("error", "Security update required")
          result.putString("errorCode", "BiometricErrorSecurityUpdateRequired")
        }
        BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED -> {
          debugLog("Biometric authentication unsupported")
          result.putBoolean("available", false)
          result.putString("error", "Biometric authentication unsupported")
          result.putString("errorCode", "BiometricErrorUnsupported")
        }
        BiometricManager.BIOMETRIC_STATUS_UNKNOWN -> {
          debugLog("Biometric status unknown")
          result.putBoolean("available", false)
          result.putString("error", "Biometric status unknown")
          result.putString("errorCode", "BiometricStatusUnknown")
        }
        else -> {
          debugLog("Unknown biometric status: $status")
          result.putBoolean("available", false)
          result.putString("error", "Unknown biometric status")
          result.putString("errorCode", "BiometricStatusUnknown")
        }
      }

      result.putBoolean("isDeviceSecure", BiometricUtils.isDeviceSecure(context))
      debugLog("isSensorAvailable result: ${result.toHashMap()}")
      promise.resolve(result)
    } catch (e: Exception) {
      debugLog("Error in isSensorAvailable: ${e.message}")
      promise.reject("BIOMETRIC_ERROR", "Error checking biometric availability: ${e.message}", e)
    }
  }

  fun simplePrompt(promptMessage: String, promise: Promise) {
    simplePrompt(promptMessage, "Cancel", promise)
  }

  fun simplePrompt(promptMessage: String, cancelButtonText: String, promise: Promise) {
    // Delegate to the new implementation with default (strong) strength
    simplePrompt(promptMessage, cancelButtonText, null, promise)
  }

  fun simplePrompt(
    promptMessage: String,
    cancelButtonText: String,
    biometricStrength: String?,
    promise: Promise
  ) {
    debugLog(
      "simplePrompt called with message: $promptMessage, cancelButton: $cancelButtonText, strength: ${biometricStrength ?: "strong"}"
    )
    val biometricManager = BiometricManager.from(context)
    val executor = ContextCompat.getMainExecutor(context)

    val requestedAuthenticator = when (biometricStrength?.lowercase()) {
      "weak" -> BiometricManager.Authenticators.BIOMETRIC_WEAK
      "strong" -> BiometricManager.Authenticators.BIOMETRIC_STRONG
      else -> BiometricManager.Authenticators.BIOMETRIC_STRONG
    }

    val biometricStatus = biometricManager.canAuthenticate(requestedAuthenticator)
    debugLog("simplePrompt - Biometric status for requested strength: $biometricStatus")

    val authenticators = if (biometricStatus == BiometricManager.BIOMETRIC_SUCCESS) {
      if (requestedAuthenticator == BiometricManager.Authenticators.BIOMETRIC_WEAK) {
        debugLog("simplePrompt - Using BIOMETRIC_WEAK authenticator")
        BiometricManager.Authenticators.BIOMETRIC_WEAK
      } else {
        debugLog("simplePrompt - Using BIOMETRIC_STRONG authenticator")
        BiometricManager.Authenticators.BIOMETRIC_STRONG
      }
    } else {
      debugLog("simplePrompt - Using DEVICE_CREDENTIAL fallback")
      // Check API level for device credential support
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
        BiometricManager.Authenticators.DEVICE_CREDENTIAL
      } else {
         // On API < 30, we use BIOMETRIC_WEAK | DEVICE_CREDENTIAL to allow credential fallback
         // since pure DEVICE_CREDENTIAL might not be fully supported in all contexts
         BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
      }
    }

    val promptInfoBuilder = BiometricPrompt.PromptInfo.Builder()
      .setTitle(promptMessage)
      .setAllowedAuthenticators(authenticators)

    // Negative button is only allowed when DEVICE_CREDENTIAL is NOT used
    val includesDeviceCredential = (authenticators and BiometricManager.Authenticators.DEVICE_CREDENTIAL) != 0
    if (!includesDeviceCredential) {
      promptInfoBuilder.setNegativeButtonText(cancelButtonText)
    }

    val promptInfo = promptInfoBuilder.build()

    val callback = object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(authResult: BiometricPrompt.AuthenticationResult) {
        debugLog("simplePrompt authentication succeeded")
        val successResult = Arguments.createMap()
        successResult.putBoolean("success", true)
        promise.resolve(successResult)
      }

      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        debugLog("simplePrompt authentication error: $errorCode - $errString")

        val mappedErrorCode = mapBiometricPromptErrorCode(errorCode)

        promise.reject(mappedErrorCode, errString.toString(), null)
      }

      override fun onAuthenticationFailed() {
        debugLog("simplePrompt authentication failed - allowing retry")
      }
    }

    Handler(Looper.getMainLooper()).post {
      val activity = context.currentActivity as? androidx.fragment.app.FragmentActivity
      if (activity != null && !activity.isFinishing && !activity.isDestroyed) {
        try {
          val biometricPrompt = BiometricPrompt(activity, executor, callback)
          biometricPrompt.authenticate(promptInfo)
        } catch (e: Exception) {
          debugLog("simplePrompt failed to show biometric prompt: ${e.message}")
          promise.reject("PROMPT_ERROR", "Failed to show biometric prompt: ${e.message}", e)
        }
      } else {
        debugLog("simplePrompt failed - Activity not available or in invalid state")
        promise.reject("ACTIVITY_ERROR", "Activity not available or in invalid state", null)
      }
    }
  }

  fun createKeys(keyAlias: String?, promise: Promise) {
    createKeysWithType(keyAlias, null, null, false, false, promise)
  }

  fun createKeysWithType(keyAlias: String?, keyType: String?, biometricStrength: String?, allowDeviceCredentials: Boolean, failIfExists: Boolean, promise: Promise) {
    createKeysInternal(keyAlias, keyType, biometricStrength, allowDeviceCredentials, failIfExists, requireAuthentication = true, preferStrongBox = true, promise = promise)
  }

  fun createKeysWithOptions(options: ReadableMap, promise: Promise) {
    val keyAlias = if (options.hasKey("keyAlias")) options.getString("keyAlias") else null
    val keyType = if (options.hasKey("keyType")) options.getString("keyType") else null
    val requireAuthentication = if (options.hasKey("requireAuthentication")) options.getBoolean("requireAuthentication") else true
    val biometricStrength = if (options.hasKey("biometricStrength")) options.getString("biometricStrength") else null
    val allowDeviceCredentials = if (options.hasKey("allowDeviceCredentials")) options.getBoolean("allowDeviceCredentials") else false
    val failIfExists = if (options.hasKey("failIfExists")) options.getBoolean("failIfExists") else false
    val preferStrongBox = if (options.hasKey("useStrongBox") && !options.isNull("useStrongBox")) options.getBoolean("useStrongBox") else true
    createKeysInternal(keyAlias, keyType, biometricStrength, allowDeviceCredentials, failIfExists, requireAuthentication, preferStrongBox, promise)
  }

  private fun createKeysInternal(keyAlias: String?, keyType: String?, biometricStrength: String?, allowDeviceCredentials: Boolean, failIfExists: Boolean, requireAuthentication: Boolean, preferStrongBox: Boolean, promise: Promise) {
    val actualKeyAlias = getKeyAlias(keyAlias)
    val actualKeyType = keyType?.lowercase() ?: "rsa2048"
    val requestedStrength = biometricStrength ?: "strong"
    debugLog("createKeys called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias, keyType: $actualKeyType, biometricStrength: $requestedStrength, allowDeviceCredentials: $allowDeviceCredentials, requireAuthentication: $requireAuthentication, useStrongBox: $preferStrongBox")

    if (biometricStrength != null && biometricStrength.lowercase() !in setOf("weak", "strong")) {
      debugLog("createKeys failed - Invalid biometricStrength: $biometricStrength")
      promise.reject("CREATE_KEYS_ERROR", "Invalid biometricStrength: $biometricStrength. Supported values: weak, strong", null)
      return
    }

    if (requireAuthentication && allowDeviceCredentials && android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.R) {
      debugLog("createKeys failed - allowDeviceCredentials requires Android API 30+")
      promise.reject("CREATE_KEYS_ERROR", "allowDeviceCredentials requires Android API 30+", null)
      return
    }

    try {
      // Check if key already exists
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      val keyExists = keyStore.containsAlias(actualKeyAlias)
      if (keyExists && failIfExists) {
        debugLog("createKeys failed - Key with alias '$actualKeyAlias' already exists")
        promise.reject("KEY_ALREADY_EXISTS", "Key with alias '$actualKeyAlias' already exists", null)
        return
      }

      // Refuse before deleting, so the existing key survives an unsupported type.
      if (actualKeyType !in BiometricUtils.KEY_TYPES) {
        debugLog("createKeys failed - Unsupported key type: $actualKeyType")
        promise.reject("CREATE_KEYS_ERROR", "Unsupported key type: $actualKeyType. Supported types: rsa2048, ec256, mldsa65", null)
        return
      }
      if (actualKeyType == "mldsa65" && !BiometricUtils.isMlDsaSupported()) {
        if (!BiometricUtils.isKeystoreWorking()) {
          debugLog("createKeys failed - Keystore cannot create any key now")
          promise.reject("CREATE_KEYS_ERROR", "Keystore cannot create a key now", null)
          return
        }
        debugLog("createKeys failed - No ML-DSA support on this device")
        promise.reject("KEY_TYPE_NOT_SUPPORTED", "This device cannot create a key of this type", null)
        return
      }

      // Fails here, before the delete, when no biometric is enrolled.
      val mlDsaGenerator = if (actualKeyType == "mldsa65") {
        try {
          prepareMlDsaGenerator(actualKeyAlias, requireAuthentication, allowDeviceCredentials)
        } catch (e: InvalidAlgorithmParameterException) {
          val messages = listOfNotNull(e.message, e.cause?.message)
          if (messages.none { it.contains("At least one biometric must be enrolled") }) {
            throw e
          }
          promise.reject("CREATE_KEYS_ERROR", "At least one biometric must be enrolled", null)
          return
        }
      } else {
        null
      }

      if (keyExists && actualKeyType == "mldsa65") {
        rehearseMlDsaCreation(requireAuthentication, allowDeviceCredentials)
      }

      if (keyExists) {
        debugLog("Key already exists, deleting existing key")
        keyStore.deleteEntry(actualKeyAlias)
      }

      // Generate new key pair based on key type
      when (actualKeyType) {
        "rsa2048" -> {
          val keyPairGenerator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore")
          val strongBoxAvailable = BiometricUtils.isStrongBoxAvailable(context)
          val useStrongBox = preferStrongBox && strongBoxAvailable
          debugLog("StrongBox available: $strongBoxAvailable, requested: $preferStrongBox, using: $useStrongBox")

          fun buildRsaSpec(strongBox: Boolean): KeyGenParameterSpec {
            val builder = KeyGenParameterSpec.Builder(
              actualKeyAlias,
              KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
            )
              .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1)
              .setKeySize(2048)

            // StrongBox is only mandated to support SHA-256; listing SHA-512 there
            // could fail generation and silently demote the key to TEE via the
            // fallback below.
            if (strongBox) {
              builder.setDigests(KeyProperties.DIGEST_SHA256)
            } else {
              builder.setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA512)
            }

            if (requireAuthentication) {
              builder.setUserAuthenticationRequired(true)
              if (allowDeviceCredentials) {
                builder.setUserAuthenticationParameters(
                  0, // require auth for every use
                  KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL
                )

              } else {
                builder.setUserAuthenticationValidityDurationSeconds(-1) // Biometric only
              }
            }

            if (strongBox) {
              builder.setIsStrongBoxBacked(true)
            }

            return builder.build()
          }

          try {
            val keyPair = if (useStrongBox) {
              try {
                keyPairGenerator.initialize(buildRsaSpec(true))
                debugLog("Attempting RSA key generation with StrongBox")
                keyPairGenerator.generateKeyPair()
              } catch (e: Exception) {
                when {
                  e is android.security.keystore.StrongBoxUnavailableException ||
                  e.cause is android.security.keystore.StrongBoxUnavailableException ->
                    debugLog("StrongBox unavailable for RSA 2048, falling back to TEE: $e")
                  else ->
                    debugLog("StrongBox failed unexpectedly for RSA 2048, falling back to TEE: $e")
                }
                keyPairGenerator.initialize(buildRsaSpec(false))
                keyPairGenerator.generateKeyPair()
              }
            } else {
              keyPairGenerator.initialize(buildRsaSpec(false))
              keyPairGenerator.generateKeyPair()
            }

            // Get public key and encode it
            val publicKey = keyPair.public
            val publicKeyBytes = publicKey.encoded
            val publicKeyString = BiometricUtils.encodeBase64(publicKeyBytes)

            val result = Arguments.createMap()
            result.putString("publicKey", publicKeyString)

            debugLog("RSA Keys created successfully with alias: $actualKeyAlias")
            promise.resolve(result)
          } catch (e: java.security.InvalidAlgorithmParameterException) {
            // Check for enrollment error in both exception message and cause
            val message = e.message ?: ""
            val causeMessage = e.cause?.message ?: ""
            val isEnrollmentError = (e.cause is IllegalStateException && causeMessage.contains("At least one biometric must be enrolled")) ||
                                    message.contains("At least one biometric must be enrolled")

            // Handle case where enrollment is missing despite checks
            if (isEnrollmentError) {
              promise.reject("CREATE_KEYS_ERROR", "At least one biometric must be enrolled", null)
            } else {
              throw e
            }
          }
        }

        "ec256" -> {
          val keyPairGenerator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
          val strongBoxAvailable = BiometricUtils.isStrongBoxAvailable(context)
          val useStrongBox = preferStrongBox && strongBoxAvailable
          debugLog("StrongBox available: $strongBoxAvailable, requested: $preferStrongBox, using: $useStrongBox")

          fun buildEcSpec(strongBox: Boolean): KeyGenParameterSpec {
            val builder = KeyGenParameterSpec.Builder(
              actualKeyAlias,
              KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
            )
              .setKeySize(256)

            // StrongBox is only mandated to support SHA-256; listing SHA-512 there
            // could fail generation and silently demote the key to TEE via the
            // fallback below.
            if (strongBox) {
              builder.setDigests(KeyProperties.DIGEST_SHA256)
            } else {
              builder.setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA512)
            }

            if (requireAuthentication) {
              builder.setUserAuthenticationRequired(true)
              if (allowDeviceCredentials) {
                builder.setUserAuthenticationParameters(
                  0, // require auth for every use
                  KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL
                )

              } else {
                builder.setUserAuthenticationValidityDurationSeconds(-1) // Biometric only
              }
            }

            if (strongBox) {
              builder.setIsStrongBoxBacked(true)
            }

            return builder.build()
          }

          try {
            val keyPair = if (useStrongBox) {
              try {
                keyPairGenerator.initialize(buildEcSpec(true))
                debugLog("Attempting EC key generation with StrongBox")
                keyPairGenerator.generateKeyPair()
              } catch (e: Exception) {
                when {
                  e is android.security.keystore.StrongBoxUnavailableException ||
                  e.cause is android.security.keystore.StrongBoxUnavailableException ->
                    debugLog("StrongBox unavailable for EC 256, falling back to TEE: $e")
                  else ->
                    debugLog("StrongBox failed unexpectedly for EC 256, falling back to TEE: $e")
                }
                keyPairGenerator.initialize(buildEcSpec(false))
                keyPairGenerator.generateKeyPair()
              }
            } else {
              keyPairGenerator.initialize(buildEcSpec(false))
              keyPairGenerator.generateKeyPair()
            }

            // Get public key and encode it
            val publicKey = keyPair.public
            val publicKeyBytes = publicKey.encoded
            val publicKeyString = BiometricUtils.encodeBase64(publicKeyBytes)

            val result = Arguments.createMap()
            result.putString("publicKey", publicKeyString)

            debugLog("EC Keys created successfully with alias: $actualKeyAlias")
            promise.resolve(result)
          } catch (e: java.security.InvalidAlgorithmParameterException) {
            // Check for enrollment error in both exception message and cause
            val message = e.message ?: ""
            val causeMessage = e.cause?.message ?: ""
            val isEnrollmentError = (e.cause is IllegalStateException && causeMessage.contains("At least one biometric must be enrolled")) ||
                                    message.contains("At least one biometric must be enrolled")

            // Handle case where enrollment is missing despite checks
            if (isEnrollmentError) {
              promise.reject("CREATE_KEYS_ERROR", "At least one biometric must be enrolled", null)
            } else {
              throw e
            }
          }
        }

        "mldsa65" -> {
          val publicKey = checkNotNull(mlDsaGenerator).generateKeyPair().public
          val result = Arguments.createMap()
          result.putString("publicKey", BiometricUtils.encodeBase64(publicKey.encoded))
          debugLog("ML-DSA keys created successfully with alias: $actualKeyAlias")
          promise.resolve(result)
        }
      }

    } catch (e: NoSuchAlgorithmException) {
      debugLog("createKeys failed - Algorithm not supported: ${e.message}")
      promise.reject("CREATE_KEYS_ERROR", "Algorithm not supported: ${e.message}", e)
    } catch (e: InvalidAlgorithmParameterException) {
      debugLog("createKeys failed - Invalid parameters: ${e.message}")
      promise.reject("CREATE_KEYS_ERROR", "Invalid key parameters: ${e.message}", e)
    } catch (e: NoSuchProviderException) {
      debugLog("createKeys failed - Provider not found: ${e.message}")
      promise.reject("CREATE_KEYS_ERROR", "KeyStore provider not found: ${e.message}", e)
    } catch (e: KeyStoreException) {
      debugLog("createKeys failed - KeyStore error: ${e.message}")
      promise.reject("CREATE_KEYS_ERROR", "KeyStore error: ${e.message}", e)
    } catch (e: CertificateException) {
      debugLog("createKeys failed - Certificate error: ${e.message}")
      promise.reject("CREATE_KEYS_ERROR", "Certificate error: ${e.message}", e)
    } catch (e: IOException) {
      debugLog("createKeys failed - IO error: ${e.message}")
      promise.reject("CREATE_KEYS_ERROR", "IO error: ${e.message}", e)
    } catch (e: Exception) {
      debugLog("createKeys failed - Unexpected error: ${e.message}")
      promise.reject("CREATE_KEYS_ERROR", "Failed to create keys: ${e.message}", e)
    }
  }

  /**
   * Creates and deletes a temporary key with the same settings, and throws when
   * Keystore refuses it. Creating the real key first would not protect the old
   * one, because Keystore deletes the alias when a generation fails.
   */
  private fun rehearseMlDsaCreation(requireAuthentication: Boolean, allowDeviceCredentials: Boolean) {
    val alias = BiometricUtils.newProbeAlias()
    try {
      prepareMlDsaGenerator(alias, requireAuthentication, allowDeviceCredentials).generateKeyPair()
      // A Keystore that cannot delete the temporary key must not touch the old one.
      KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(alias)
    } catch (e: Exception) {
      BiometricUtils.deleteProbeKey(alias)
      throw e
    }
  }

  private fun prepareMlDsaGenerator(alias: String, requireAuthentication: Boolean, allowDeviceCredentials: Boolean): KeyPairGenerator {
    // StrongBox does not support ML-DSA, so useStrongBox has no effect here.
    val builder = KeyGenParameterSpec.Builder(
      alias,
      KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
    )
    if (requireAuthentication) {
      builder.setUserAuthenticationRequired(true)
      if (allowDeviceCredentials) {
        builder.setUserAuthenticationParameters(
          0, // require auth for every use
          KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL
        )
      } else {
        builder.setUserAuthenticationValidityDurationSeconds(-1) // Biometric only
      }
    }
    val generator = KeyPairGenerator.getInstance(BiometricUtils.ML_DSA_65, "AndroidKeyStore")
    generator.initialize(builder.build())
    return generator
  }

  fun deleteKeys(keyAlias: String?, promise: Promise) {
    val actualKeyAlias = getKeyAlias(keyAlias)
    debugLog("deleteKeys called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias")
    try {

      // Access the Android KeyStore
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      // Check if the key exists
      if (keyStore.containsAlias(actualKeyAlias)) {
        // Delete the key
        keyStore.deleteEntry(actualKeyAlias)
        debugLog("Key with alias '$actualKeyAlias' deleted successfully")

        // Verify deletion
        if (!keyStore.containsAlias(actualKeyAlias)) {
          val result = Arguments.createMap()
          result.putBoolean("success", true)
          debugLog("Keys deleted and verified successfully")
          promise.resolve(result)
        } else {
          debugLog("deleteKeys failed - Key still exists after deletion attempt")
          promise.reject("DELETE_KEYS_ERROR", "Key deletion verification failed", null)
        }
      } else {
        // Key doesn't exist, but this is not necessarily an error
        debugLog("No key found with alias '$actualKeyAlias' - nothing to delete")
        val result = Arguments.createMap()
        result.putBoolean("success", true)
        promise.resolve(result)
      }

    } catch (e: KeyStoreException) {
      debugLog("deleteKeys failed - KeyStore error: ${e.message}")
      promise.reject("DELETE_KEYS_ERROR", "KeyStore error: ${e.message}", e)
    } catch (e: CertificateException) {
      debugLog("deleteKeys failed - Certificate error: ${e.message}")
      promise.reject("DELETE_KEYS_ERROR", "Certificate error: ${e.message}", e)
    } catch (e: IOException) {
      debugLog("deleteKeys failed - IO error: ${e.message}")
      promise.reject("DELETE_KEYS_ERROR", "IO error: ${e.message}", e)
    } catch (e: Exception) {
      debugLog("deleteKeys failed - Unexpected error: ${e.message}")
      promise.reject("DELETE_KEYS_ERROR", "Failed to delete keys: ${e.message}", e)
    }
  }

  fun getPublicKey(keyAlias: String?, promise: Promise) {
    val actualKeyAlias = getKeyAlias(keyAlias)
    debugLog("getPublicKey called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias")
    try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      if (!keyStore.containsAlias(actualKeyAlias)) {
        debugLog("getPublicKey failed - No key found with alias '$actualKeyAlias'")
        promise.reject("KEY_NOT_FOUND", "No key found with alias '$actualKeyAlias'", null)
        return
      }

      val publicKey = keyStore.getCertificate(actualKeyAlias)?.publicKey
      if (publicKey == null) {
        debugLog("getPublicKey failed - No certificate for alias '$actualKeyAlias'")
        promise.reject("KEY_NOT_FOUND", "No public key found for alias '$actualKeyAlias'", null)
        return
      }

      val result = Arguments.createMap()
      // PublicKey.encoded is X.509 SubjectPublicKeyInfo DER
      result.putString("publicKey", BiometricUtils.encodeBase64(publicKey.encoded))
      when {
        publicKey is java.security.interfaces.RSAKey -> result.putString("keyType", "rsa2048")
        publicKey is java.security.interfaces.ECKey -> result.putString("keyType", "ec256")
        BiometricUtils.isMlDsa(publicKey) -> result.putString("keyType", "mldsa65")
      }
      debugLog("getPublicKey completed for alias '$actualKeyAlias'")
      promise.resolve(result)
    } catch (e: Exception) {
      debugLog("getPublicKey failed - Unexpected error: ${e.message}")
      promise.reject("GET_PUBLIC_KEY_ERROR", "Failed to get public key: ${e.message}", e)
    }
  }

  /**
   * Reports whether the key can still sign, without showing a prompt. It runs
   * the steps the prompting sign path runs before BiometricPrompt opens:
   * load the key and prepare a signing operation. No signature is returned, and no
   * key is created, replaced or deleted.
   *
   * Resolves false only when recreating the key is the fix: the alias holds no
   * private key, or Keystore reports the key permanently invalidated. Callers
   * drop the user's biometric setup on false, so every other failure rejects
   * with IS_KEY_VALID_ERROR and the caller can retry.
   */
  fun isKeyValid(keyAlias: String?, promise: Promise) {
    val actualKeyAlias = getKeyAlias(keyAlias)
    debugLog("isKeyValid called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias")
    try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      // containsAlias() is not asked first. It answers false for any Keystore
      // error, not only for a missing alias, so a temporary failure would be
      // reported as an invalid key. getKey() returns null for a missing alias
      // and throws for every other failure.
      val key = try {
        keyStore.getKey(actualKeyAlias, null)
      } catch (e: UnrecoverableKeyException) {
        if (!isKeyInvalidatedOnLoad(e)) {
          throw e
        }
        debugLog("isKeyValid - Key '$actualKeyAlias' is permanently invalidated (reported when loading)")
        promise.resolve(false)
        return
      }

      // null: the alias has no entry, or holds only a certificate.
      if (key !is java.security.PrivateKey) {
        debugLog("isKeyValid - No private key under alias '$actualKeyAlias'")
        promise.resolve(false)
        return
      }

      val signature = Signature.getInstance(BiometricUtils.getSignatureAlgorithm(key))
      try {
        // A key that needs authentication for every use gets its operation
        // here and is only checked for authentication when it signs. Keystore
        // compares the key's authenticator ids with the enrolled ones at this
        // point, which is what reveals an invalidated key.
        signature.initSign(key)
      } catch (e: android.security.keystore.KeyPermanentlyInvalidatedException) {
        debugLog("isKeyValid - Key '$actualKeyAlias' is permanently invalidated")
        promise.resolve(false)
        return
      } catch (e: android.security.keystore.UserNotAuthenticatedException) {
        // A key that stays unlocked for a period after authentication, with
        // no recent authentication. It is intact.
        debugLog("isKeyValid - Key '$actualKeyAlias' is usable once the user authenticates")
        promise.resolve(true)
        return
      }
      releaseSigningOperation(signature, key)

      debugLog("isKeyValid - Key '$actualKeyAlias' is usable")
      promise.resolve(true)
    } catch (e: Exception) {
      debugLog("isKeyValid failed - ${e.javaClass.simpleName}: ${e.message}")
      promise.reject("IS_KEY_VALID_ERROR", "Failed to check key validity: ${e.message}", e)
    }
  }

  /**
   * Whether loading the key failed because Keystore invalidated it. The
   * AndroidKeyStore provider rethrows its KeyPermanentlyInvalidatedException
   * as an UnrecoverableKeyException that keeps only the message, so the
   * message is the one thing that tells it apart from other load failures.
   */
  private fun isKeyInvalidatedOnLoad(error: UnrecoverableKeyException): Boolean {
    return error.message == KEY_INVALIDATED_ON_LOAD_MESSAGE ||
      generateSequence<Throwable>(error) { it.cause }.any {
        it is android.security.keystore.KeyPermanentlyInvalidatedException
      }
  }

  /**
   * Ends the Keystore operation that initSign() began. Signature has no
   * close(), and an abandoned operation holds one of the few Keystore
   * operation slots until the object is garbage collected. Initializing again
   * with no key makes the AndroidKeyStore provider abort the operation before
   * it rejects the null key. For ML-DSA the provider rejects the null key
   * first, so there the operation ends by signing no data. The signature is
   * dropped, and a key that needs authentication refuses to make one.
   */
  private fun releaseSigningOperation(signature: Signature, key: java.security.Key) {
    try {
      if (BiometricUtils.isMlDsa(key)) {
        signature.sign()
      } else {
        signature.initSign(null)
      }
    } catch (e: Exception) {
      // Expected: the null key is invalid, or the key needs authentication.
    }
  }

  fun getDiagnosticInfo(promise: Promise) {
    val biometricManager = BiometricManager.from(context)
    val result = Arguments.createMap()

    result.putString("platform", "Android")
    result.putString("osVersion", android.os.Build.VERSION.RELEASE)
    result.putString("deviceModel", "${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}")
    result.putArray("biometricCapabilities", getBiometricCapabilities())
    result.putString("securityLevel", getSecurityLevel())
    result.putBoolean("keyguardSecure", isKeyguardSecure())
    result.putArray("enrolledBiometrics", getEnrolledBiometrics())

    promise.resolve(result)
  }

  fun setDebugMode(enabled: Boolean, promise: Promise) {
    val sharedPrefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    sharedPrefs.edit { putBoolean("debugMode", enabled) }

    if (enabled) {
      android.util.Log.d("ReactNativeBiometrics", "Debug mode enabled")
    } else {
      android.util.Log.d("ReactNativeBiometrics", "Debug mode disabled")
    }

    promise.resolve(null)
  }

  fun configureKeyAlias(keyAlias: String, promise: Promise) {
    debugLog("configureKeyAlias called with: $keyAlias")

    if (keyAlias.isEmpty()) {
      promise.reject("INVALID_KEY_ALIAS", "Key alias cannot be empty", null)
      return
    }

    configuredKeyAlias = keyAlias
    val sharedPrefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    sharedPrefs.edit { putString(KEY_ALIAS_PREF, keyAlias) }

    debugLog("Key alias configured successfully: $keyAlias")
    promise.resolve(null)
  }

  fun getDefaultKeyAlias(promise: Promise) {
    val currentAlias = getKeyAlias()
    debugLog("getDefaultKeyAlias returning: $currentAlias")
    promise.resolve(currentAlias)
  }

  private fun getBiometricCapabilities(): com.facebook.react.bridge.WritableArray {
    val capabilities = Arguments.createArray()
    val biometricManager = BiometricManager.from(context)

    when (biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)) {
      BiometricManager.BIOMETRIC_SUCCESS -> {
        capabilities.pushString("Fingerprint")
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
          capabilities.pushString("Face")
          capabilities.pushString("Iris")
        }
      }
      else -> capabilities.pushString("None")
    }

    return capabilities
  }

  private fun getSecurityLevel(): String {
    return if (isSecureHardware()) {
      "SecureHardware"
    } else {
      "Software"
    }
  }

  private fun isKeyguardSecure(): Boolean {
    val keyguardManager = context.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
    return keyguardManager.isKeyguardSecure
  }

  private fun getEnrolledBiometrics(): com.facebook.react.bridge.WritableArray {
    val enrolled = Arguments.createArray()
    val biometricManager = BiometricManager.from(context)

    when (biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)) {
      BiometricManager.BIOMETRIC_SUCCESS -> {
        enrolled.pushString("Biometric")
      }
    }

    return enrolled
  }

  private fun isSecureHardware(): Boolean {
    return try {
      val biometricManager = BiometricManager.from(context)
      biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED
    } catch (e: Exception) {
      false
    }
  }

  private fun isDebugModeEnabled(): Boolean {
    val sharedPrefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    return sharedPrefs.getBoolean("debugMode", false)
  }

  private fun debugLog(message: String) {
    if (isDebugModeEnabled()) {
      android.util.Log.d("ReactNativeBiometrics Debug", message)
    }
  }

  fun authenticateWithOptions(options: ReadableMap, promise: Promise) {
    debugLog("authenticateWithOptions called with options: ${options.toHashMap()}")
    val executor = ContextCompat.getMainExecutor(context)
    val result = Arguments.createMap()

    val title = if (options.hasKey("title")) options.getString("title") else "Biometric Authentication"
    val subtitle = if (options.hasKey("subtitle")) options.getString("subtitle") else "Please verify your identity"
    val description = if (options.hasKey("description")) options.getString("description") else null
    val cancelLabel = if (options.hasKey("cancelLabel")) options.getString("cancelLabel") else "Cancel"
    val allowDeviceCredentials = if (options.hasKey("allowDeviceCredentials")) options.getBoolean("allowDeviceCredentials") else false
    val disableDeviceFallback = if (options.hasKey("disableDeviceFallback")) options.getBoolean("disableDeviceFallback") else false
    val biometricStrength = if (options.hasKey("biometricStrength")) options.getString("biometricStrength") else null

    debugLog("Authentication options - title: $title, allowDeviceCredentials: $allowDeviceCredentials, disableDeviceFallback: $disableDeviceFallback, biometricStrength: $biometricStrength")

    // Use shared helper to determine authenticator with fallback logic
    val authenticatorResult = BiometricUtils.determineAuthenticator(context, biometricStrength)
    val baseAuthenticator = authenticatorResult.authenticator
    val fallbackUsed = authenticatorResult.fallbackUsed
    val actualStrength = authenticatorResult.actualStrength

    val authenticators = if (allowDeviceCredentials && !disableDeviceFallback) {
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
        baseAuthenticator or BiometricManager.Authenticators.DEVICE_CREDENTIAL
      } else {
        // For API 28-29, we can't combine BIOMETRIC_STRONG with DEVICE_CREDENTIAL in the same way
        // But BIOMETRIC_WEAK | DEVICE_CREDENTIAL is supported
        BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
      }
    } else {
      baseAuthenticator
    }

    debugLog("Using authenticators: $authenticators (base: $baseAuthenticator, fallback used: $fallbackUsed)")

    val promptInfoBuilder = BiometricPrompt.PromptInfo.Builder()
      .setTitle(title!!)
      .setSubtitle(subtitle!!)
      .setAllowedAuthenticators(authenticators)

    if (description != null) {
      promptInfoBuilder.setDescription(description)
    }

    if (!allowDeviceCredentials || disableDeviceFallback) {
      promptInfoBuilder.setNegativeButtonText(cancelLabel!!)
    }

    val promptInfo = promptInfoBuilder.build()

    val callback = object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(authResult: BiometricPrompt.AuthenticationResult) {
        debugLog("authenticateWithOptions authentication succeeded")
        val successResult = Arguments.createMap()
        successResult.putBoolean("success", true)

        // Include information about fallback usage and actual strength used
        if (fallbackUsed) {
          successResult.putString("fallbackUsed", "weak")
        }
        successResult.putString("biometricStrength", actualStrength)

        val authTypeValue = when (authResult.authenticationType) {
          BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL -> 1
          BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC -> 2
          BiometricPrompt.AUTHENTICATION_RESULT_TYPE_UNKNOWN -> -1
          else -> 0
        }
        successResult.putInt("authType", authTypeValue)

        promise.resolve(successResult)
      }

      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        debugLog("authenticateWithOptions authentication error: $errorCode - $errString")

        // Map Android BiometricPrompt error codes to consistent error codes
        val mappedErrorCode = mapBiometricPromptErrorCode(errorCode)

        promise.reject(mappedErrorCode, errString.toString(), null)
      }

      override fun onAuthenticationFailed() {
        debugLog("authenticateWithOptions authentication failed - allowing retry")
        // Do not resolve promise here - this allows the user to retry
        // The promise will only be resolved on success or unrecoverable error
      }
    }

    Handler(Looper.getMainLooper()).post {
      val activity = context.currentActivity as? androidx.fragment.app.FragmentActivity
      if (activity != null && !activity.isFinishing && !activity.isDestroyed) {
        try {
          val biometricPrompt = BiometricPrompt(activity, executor, callback)
          biometricPrompt.authenticate(promptInfo)
        } catch (e: Exception) {
          debugLog("authenticateWithOptions failed to show biometric prompt: ${e.message}")
          promise.reject("PROMPT_ERROR", "Failed to show biometric prompt: ${e.message}", e)
        }
      } else {
        debugLog("authenticateWithOptions - No valid activity available")
        promise.reject("NO_ACTIVITY", "No active activity available for biometric authentication", null)
      }
    }
  }

  fun getAllKeys(customAlias: String? = null, promise: Promise) {
    debugLog("getAllKeys called with customAlias: ${customAlias ?: "null"}")
        try {
          val keyStore = KeyStore.getInstance("AndroidKeyStore")
          keyStore.load(null)

          val keysList = Arguments.createArray()
          val aliases = keyStore.aliases()

          while (aliases.hasMoreElements()) {
            val alias = aliases.nextElement()

            // Filter for our biometric keys
            val shouldIncludeKey = if (customAlias != null) {
              // If customAlias is provided, filter for that specific alias
              alias.equals(getKeyAlias(customAlias))
            } else {
              // Default behavior: check if it contains the default key alias
              alias.equals(getKeyAlias())
            }

            if (shouldIncludeKey) {
              try {
                val keyEntry = keyStore.getEntry(alias, null)
                if (keyEntry is KeyStore.PrivateKeyEntry) {
                  val publicKey = keyEntry.certificate.publicKey
                  val publicKeyBytes = publicKey.encoded
                  val publicKeyString = BiometricUtils.encodeBase64(publicKeyBytes)

                  val keyInfo = Arguments.createMap()
                  keyInfo.putString("alias", alias)
                  keyInfo.putString("publicKey", publicKeyString)
                  // Note: Android KeyStore doesn't provide creation date easily
                  // You could store this separately if needed

                  keysList.pushMap(keyInfo)
                  debugLog("Found key with alias: $alias")
                }
              } catch (e: Exception) {
                debugLog("Error processing key $alias: ${e.message}")
                // Continue with other keys
              }
            }
          }

          val result = Arguments.createMap()
          result.putArray("keys", keysList)

          debugLog("getAllKeys completed successfully, found ${keysList.size()} keys")
          promise.resolve(result)

        } catch (e: KeyStoreException) {
          debugLog("getAllKeys failed - KeyStore error: ${e.message}")
          promise.reject("GET_ALL_KEYS_ERROR", "KeyStore error: ${e.message}", e)
        } catch (e: CertificateException) {
          debugLog("getAllKeys failed - Certificate error: ${e.message}")
          promise.reject("GET_ALL_KEYS_ERROR", "Certificate error: ${e.message}", e)
        } catch (e: IOException) {
          debugLog("getAllKeys failed - IO error: ${e.message}")
          promise.reject("GET_ALL_KEYS_ERROR", "IO error: ${e.message}", e)
        } catch (e: NoSuchAlgorithmException) {
          debugLog("getAllKeys failed - Algorithm error: ${e.message}")
          promise.reject("GET_ALL_KEYS_ERROR", "Algorithm error: ${e.message}", e)
        } catch (e: UnrecoverableKeyException) {
          debugLog("getAllKeys failed - Unrecoverable key error: ${e.message}")
          promise.reject("GET_ALL_KEYS_ERROR", "Unrecoverable key error: ${e.message}", e)
        } catch (e: Exception) {
          debugLog("getAllKeys failed - Unexpected error: ${e.message}")
          promise.reject("GET_ALL_KEYS_ERROR", "Failed to get all keys: ${e.message}", e)
        }
  }

  fun validateKeyIntegrity(keyAlias: String?, promise: Promise) {
      debugLog("validateKeyIntegrity called with keyAlias: ${keyAlias ?: "default"}")

      val actualKeyAlias = getKeyAlias(keyAlias)
      val result = Arguments.createMap()
      val integrityChecks = Arguments.createMap()

      result.putBoolean("valid", false)
      result.putBoolean("keyExists", false)
      integrityChecks.putBoolean("keyFormatValid", false)
      integrityChecks.putBoolean("keyAccessible", false)
      integrityChecks.putBoolean("signatureTestPassed", false)
      integrityChecks.putBoolean("hardwareBacked", false)

      try {
        val keyStore = KeyStore.getInstance("AndroidKeyStore")
        keyStore.load(null)

        if (!keyStore.containsAlias(actualKeyAlias)) {
          debugLog("validateKeyIntegrity - Key not found")
          result.putMap("integrityChecks", integrityChecks)
          promise.resolve(result)
          return
        }

        result.putBoolean("keyExists", true)

        val keyEntry = keyStore.getEntry(actualKeyAlias, null)
        if (keyEntry !is KeyStore.PrivateKeyEntry) {
          debugLog("validateKeyIntegrity - Invalid key type")
          result.putString("error", "Invalid key type")
          result.putMap("integrityChecks", integrityChecks)
          promise.resolve(result)
          return
        }

        val privateKey = keyEntry.privateKey
        val publicKey = keyEntry.certificate.publicKey

        // Check key attributes
        val keyAttributes = Arguments.createMap()
        keyAttributes.putString("algorithm", BiometricUtils.getAlgorithmName(privateKey))
        keyAttributes.putInt("keySize", BiometricUtils.getKeySize(publicKey))
        val backingType = this.isHardwareBacked(privateKey)
        keyAttributes.putString("securityLevel", if (backingType != "Software") "Hardware" else "Software")
        result.putMap("keyAttributes", keyAttributes)

        // Update integrity checks
        integrityChecks.putBoolean("keyFormatValid", true)
        integrityChecks.putBoolean("keyAccessible", true)
        integrityChecks.putBoolean("hardwareBacked", backingType != "Software")
        // Do not expose strongBoxBacked if we can't distinguish hardware security used
        if (backingType != "Hardware") {
          integrityChecks.putBoolean("strongBoxBacked", backingType == "StrongBox")
        }

        // Check if the key requires user authentication
        val requiresAuth = try {
          val keyFactory = java.security.KeyFactory.getInstance(privateKey.algorithm, "AndroidKeyStore")
          val keyInfo = keyFactory.getKeySpec(privateKey, android.security.keystore.KeyInfo::class.java)
          keyInfo.isUserAuthenticationRequired
        } catch (e: Exception) {
          false
        }

        // If the key doesn't require authentication, we can test it directly
        if (!requiresAuth) {
          debugLog("validateKeyIntegrity - Key doesn't require authentication, testing directly")
          try {
            val testSignature = java.security.Signature.getInstance(BiometricUtils.getSignatureAlgorithm(privateKey))
            testSignature.initSign(privateKey)

            val testData = "integrity_test_data".toByteArray()
            testSignature.update(testData)
            val signatureBytes = testSignature.sign()

            // Verify the signature
            val verifySignature = java.security.Signature.getInstance(BiometricUtils.getSignatureAlgorithm(publicKey))
            verifySignature.initVerify(publicKey)
            verifySignature.update(testData)
            val isValid = verifySignature.verify(signatureBytes)

            integrityChecks.putBoolean("signatureTestPassed", isValid)
            result.putBoolean("valid", isValid)
            result.putMap("integrityChecks", integrityChecks)
            debugLog("validateKeyIntegrity completed without authentication - valid: $isValid")
            promise.resolve(result)
            return
          } catch (e: Exception) {
            debugLog("validateKeyIntegrity - Direct signature test failed: ${e.message}")
            integrityChecks.putBoolean("signatureTestPassed", false)
            result.putString("error", "Signature test failed: ${e.message}")
            result.putMap("integrityChecks", integrityChecks)
            promise.resolve(result)
            return
          }
        }

        // For authentication-required keys, we need biometric authentication before signature test
        debugLog("validateKeyIntegrity - Key requires authentication, proceeding with biometric prompt")
        val executor = ContextCompat.getMainExecutor(context)
        val biometricManager = BiometricManager.from(context)

        // Use shared helper to determine authenticator from the key's actual auth requirements
        val authenticatorResult = BiometricUtils.getKeyAuthenticator(context, privateKey)
        val authenticators = authenticatorResult.authenticator

        val biometricStatus = biometricManager.canAuthenticate(authenticators)
        if (biometricStatus != BiometricManager.BIOMETRIC_SUCCESS) {
          debugLog("validateKeyIntegrity - Authentication not available: $biometricStatus for authenticator: $authenticators")
          result.putString("error", "Authentication not available for this key")
          result.putMap("integrityChecks", integrityChecks)
          promise.resolve(result)
          return
        }

        debugLog("validateKeyIntegrity - Using authenticator: $authenticators")

        val promptInfoBuilder = BiometricPrompt.PromptInfo.Builder()
          .setTitle("Authenticate to test key integrity")
          .setSubtitle("Please verify your identity to test the key")
          .setAllowedAuthenticators(authenticators)

        if ((authenticators and BiometricManager.Authenticators.DEVICE_CREDENTIAL) == 0) {
          promptInfoBuilder.setNegativeButtonText("Cancel")
        }

        val promptInfo = promptInfoBuilder.build()

        // Create the signature instance for the first prompt's CryptoObject
        val initialSignature = java.security.Signature.getInstance(BiometricUtils.getSignatureAlgorithm(privateKey))
        initialSignature.initSign(privateKey)

        val activity = context.currentActivity as? FragmentActivity
        if (activity == null || activity.isFinishing || activity.isDestroyed) {
          debugLog("validateKeyIntegrity failed - No valid activity available")
          result.putString("error", "No valid activity available for biometric authentication")
          result.putMap("integrityChecks", integrityChecks)
          promise.resolve(result)
          return
        }

        fun promptAndTest(testSignature: java.security.Signature, allowReprompt: Boolean) {
          val biometricPrompt = BiometricPrompt(activity, executor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(authResult: BiometricPrompt.AuthenticationResult) {
              debugLog("validateKeyIntegrity - Authentication succeeded, performing signature test")

              try {
                // Use the authenticated signature from the CryptoObject
                val authenticatedSignature = authResult.cryptoObject?.signature
                if (authenticatedSignature == null) {
                  debugLog("validateKeyIntegrity - No authenticated signature available")
                  integrityChecks.putBoolean("signatureTestPassed", false)
                  val errorResult = Arguments.createMap()
                  errorResult.putString("error", "No authenticated signature available")
                  errorResult.putMap("integrityChecks", integrityChecks)
                  promise.resolve(errorResult)
                  return
                }

                val testData = "integrity_test_data".toByteArray()
                authenticatedSignature.update(testData)
                val signatureBytes = authenticatedSignature.sign()

                // Verify the signature
                val verifySignature = java.security.Signature.getInstance(BiometricUtils.getSignatureAlgorithm(publicKey))
                verifySignature.initVerify(publicKey)
                verifySignature.update(testData)
                val isValid = verifySignature.verify(signatureBytes)

                integrityChecks.putBoolean("signatureTestPassed", isValid)

                val successResult = Arguments.createMap()

                successResult.putBoolean("valid", isValid)
                successResult.putBoolean("keyExists", true)
                successResult.putMap("keyAttributes", result.getMap("keyAttributes"))
                successResult.putMap("integrityChecks", integrityChecks)
                debugLog("validateKeyIntegrity completed - valid: ${isValid}")
                promise.resolve(successResult)

              } catch (e: Exception) {
                if (allowReprompt && isInvalidOperationHandleError(e)) {
                  // Keystore drops the operation if the prompt stays open too long (seen with StrongBox keys).
                  debugLog("validateKeyIntegrity - INVALID_OPERATION_HANDLE after successful auth, prompting again with a fresh signature")
                  Handler(Looper.getMainLooper()).postDelayed({
                    try {
                      val repromptSignature = java.security.Signature.getInstance(BiometricUtils.getSignatureAlgorithm(privateKey))
                      repromptSignature.initSign(privateKey)
                      promptAndTest(repromptSignature, allowReprompt = false)
                    } catch (repromptError: Exception) {
                      debugLog("validateKeyIntegrity - Second prompt could not start: ${repromptError.message}")
                      integrityChecks.putBoolean("signatureTestPassed", false)
                      val errorResult = Arguments.createMap()
                      errorResult.putMap("integrityChecks", integrityChecks)
                      promise.resolve(errorResult)
                    }
                  }, REPROMPT_DELAY_MS)
                  return
                }

                debugLog("validateKeyIntegrity - Signature test failed: ${e.message}")
                integrityChecks.putBoolean("signatureTestPassed", false)
                val errorResult = Arguments.createMap()
                errorResult.putMap("integrityChecks", integrityChecks)
                promise.resolve(errorResult)
              }
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
              debugLog("validateKeyIntegrity - Authentication error: $errorCode - $errString")
              integrityChecks.putBoolean("signatureTestPassed", false)
              val errorResult = Arguments.createMap()
              errorResult.putString("error", "Authentication failed: $errString")
              errorResult.putMap("integrityChecks", integrityChecks)
              promise.resolve(errorResult)
            }

            override fun onAuthenticationFailed() {
              debugLog("validateKeyIntegrity - Authentication failed - allowing retry")
              // Do not resolve promise here - this allows the user to retry
              // The promise will only be resolved on success or unrecoverable error
            }
          })

          biometricPrompt.authenticate(promptInfo, BiometricPrompt.CryptoObject(testSignature))
        }

        // Show biometric prompt on main thread with CryptoObject
        Handler(Looper.getMainLooper()).post {
          try {
            promptAndTest(initialSignature, allowReprompt = true)
          } catch (e: Exception) {
            debugLog("validateKeyIntegrity failed to show biometric prompt: ${e.message}")
            result.putString("error", "Failed to show biometric prompt: ${e.message}")
            result.putMap("integrityChecks", integrityChecks)
            promise.resolve(result)
          }
        }

      } catch (e: Exception) {
        debugLog("validateKeyIntegrity failed - ${e.message}")
        result.putString("error", e.message)
        result.putMap("integrityChecks", integrityChecks)
        promise.resolve(result)
      }
  }

  fun verifyKeySignature(keyAlias: String?, data: String, promptTitle: String?, promptSubtitle: String?, cancelButtonText: String?, promise: Promise) {
    verifyKeySignature(keyAlias, data, promptTitle, promptSubtitle, cancelButtonText, null, false, "utf8", promise)
  }

  fun verifyKeySignature(keyAlias: String?, data: String, promptTitle: String?, promptSubtitle: String?, cancelButtonText: String?, biometricStrength: String?, promise: Promise) {
    verifyKeySignature(keyAlias, data, promptTitle, promptSubtitle, cancelButtonText, biometricStrength, false, "utf8", promise)
  }

  fun verifyKeySignature(keyAlias: String?, data: String, promptTitle: String?, promptSubtitle: String?, cancelButtonText: String?, biometricStrength: String?, disableDeviceFallback: Boolean, promise: Promise) {
    verifyKeySignature(keyAlias, data, promptTitle, promptSubtitle, cancelButtonText, biometricStrength, disableDeviceFallback, "utf8", promise)
  }

  /**
   * Converts input data to bytes based on the specified encoding.
   * @param data The input data string
   * @param inputEncoding Either "utf8" or "base64"
   * @return ByteArray of the data, or null if decoding fails
   */
  private fun decodeInputData(data: String, inputEncoding: String): ByteArray? {
    return when (inputEncoding.lowercase()) {
      "base64" -> {
        try {
          BiometricUtils.decodeBase64(data)
        } catch (e: Exception) {
          debugLog("Failed to decode base64 data: ${e.message}")
          null
        }
      }
      else -> data.toByteArray(Charsets.UTF_8)
    }
  }

  /**
   * Signs data without any user authentication prompt. Only works with keys
   * created with requireAuthentication = false; auth-bound keys resolve with
   * KEY_REQUIRES_AUTHENTICATION instead of prompting.
   */
  fun signData(options: ReadableMap, promise: Promise) {
    val keyAlias = if (options.hasKey("keyAlias")) options.getString("keyAlias") else null
    val data = if (options.hasKey("data")) options.getString("data") else null
    val inputEncoding = (if (options.hasKey("inputEncoding")) options.getString("inputEncoding") else null) ?: "utf8"
    val requestedAlgorithm = if (options.hasKey("algorithm")) options.getString("algorithm") else null
    val actualKeyAlias = getKeyAlias(keyAlias)
    debugLog("signData called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias, inputEncoding: $inputEncoding, algorithm: ${requestedAlgorithm ?: "default"}")

    if (data == null) {
      promise.resolve(createSignatureErrorResult("No data provided", "INVALID_INPUT"))
      return
    }

    val dataBytes = decodeInputData(data, inputEncoding)
    if (dataBytes == null) {
      promise.resolve(createSignatureErrorResult("Invalid base64 data", "INVALID_INPUT_ENCODING"))
      return
    }

    try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      if (!keyStore.containsAlias(actualKeyAlias)) {
        promise.resolve(createSignatureErrorResult("Key not found", "KEY_NOT_FOUND"))
        return
      }

      val keyEntry = keyStore.getEntry(actualKeyAlias, null)
      if (keyEntry !is KeyStore.PrivateKeyEntry) {
        promise.resolve(createSignatureErrorResult("Invalid key type", "INVALID_KEY_TYPE"))
        return
      }

      val privateKey = keyEntry.privateKey

      val requiresAuth = try {
        val keyFactory = java.security.KeyFactory.getInstance(privateKey.algorithm, "AndroidKeyStore")
        val keyInfo = keyFactory.getKeySpec(privateKey, android.security.keystore.KeyInfo::class.java)
        keyInfo.isUserAuthenticationRequired
      } catch (e: Exception) {
        false
      }

      if (requiresAuth) {
        debugLog("signData failed - Key requires user authentication")
        promise.resolve(createSignatureErrorResult("Key requires user authentication. Use signWithOptions() instead.", "KEY_REQUIRES_AUTHENTICATION"))
        return
      }

      val algorithm = try {
        BiometricUtils.resolveSignatureAlgorithm(privateKey, requestedAlgorithm)
      } catch (e: IllegalArgumentException) {
        debugLog("signData failed - ${e.message}")
        promise.resolve(createSignatureErrorResult(e.message ?: "Invalid algorithm", "INVALID_ALGORITHM"))
        return
      }

      try {
        val signature = Signature.getInstance(algorithm)
        signature.initSign(privateKey)
        signature.update(dataBytes)
        val signatureBytes = signature.sign()

        val result = Arguments.createMap()
        result.putBoolean("success", true)
        result.putString("signature", BiometricUtils.encodeBase64(signatureBytes))
        debugLog("signData completed with $algorithm")
        promise.resolve(result)
      } catch (e: java.security.InvalidKeyException) {
        // Keystore rejects digests the key was not minted with (pre-SHA512 or
        // StrongBox keys) at initSign time.
        debugLog("signData failed - Key does not support $algorithm: ${e.message}")
        promise.resolve(createSignatureErrorResult("Key does not support $algorithm: ${e.message}", "UNSUPPORTED_ALGORITHM"))
      } catch (e: Exception) {
        debugLog("signData failed - Signing failed: ${e.message}")
        promise.resolve(createSignatureErrorResult("Signing failed: ${e.message ?: "Unknown error"}", "SIGNATURE_CREATION_FAILED"))
      }
    } catch (e: Exception) {
      debugLog("signData failed - Unexpected error: ${e.message}")
      promise.resolve(createSignatureErrorResult("Signing failed: ${e.message ?: "Unknown error"}", "SIGNATURE_CREATION_FAILED"))
    }
  }

  fun verifyKeySignature(keyAlias: String?, data: String, promptTitle: String?, promptSubtitle: String?, cancelButtonText: String?, biometricStrength: String?, disableDeviceFallback: Boolean, inputEncoding: String, promise: Promise) {
    val actualKeyAlias = getKeyAlias(keyAlias)
    debugLog("verifyKeySignature called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias, biometricStrength: ${biometricStrength ?: "strong"}, disableDeviceFallback: $disableDeviceFallback, inputEncoding: $inputEncoding")

    // Decode input data based on encoding
    val dataBytes = decodeInputData(data, inputEncoding)
    if (dataBytes == null) {
      promise.resolve(createSignatureErrorResult("Invalid base64 data", "INVALID_INPUT_ENCODING"))
      return
    }

    try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      if (!keyStore.containsAlias(actualKeyAlias)) {
        promise.resolve(createSignatureErrorResult("Key not found", "KEY_NOT_FOUND"))
        return
      }

      val keyEntry = keyStore.getEntry(actualKeyAlias, null)
      if (keyEntry !is KeyStore.PrivateKeyEntry) {
        promise.resolve(createSignatureErrorResult("Invalid key type", "INVALID_KEY_TYPE"))
        return
      }

      val privateKey = keyEntry.privateKey

      // Check if the key requires user authentication
      val requiresAuth = try {
        val keyFactory = java.security.KeyFactory.getInstance(privateKey.algorithm, "AndroidKeyStore")
        val keyInfo = keyFactory.getKeySpec(privateKey, android.security.keystore.KeyInfo::class.java)
        keyInfo.isUserAuthenticationRequired
      } catch (e: Exception) {
        false
      }

      // If the key doesn't require authentication, we can sign directly
      if (!requiresAuth) {
        debugLog("verifyKeySignature - Key doesn't require authentication, signing directly")
        try {
          val signature = Signature.getInstance(BiometricUtils.getSignatureAlgorithm(privateKey))
          signature.initSign(privateKey)
          signature.update(dataBytes)
          val signatureBytes = signature.sign()
          val signatureString = BiometricUtils.encodeBase64(signatureBytes)

          val result = Arguments.createMap()
          result.putBoolean("success", true)
          result.putString("signature", signatureString)
          result.putInt("authType", 0)
          debugLog("verifyKeySignature completed without authentication")
          promise.resolve(result)
          return
        } catch (e: Exception) {
          debugLog("verifyKeySignature - Direct signing failed: ${e.message}")
          val message = "Signing failed: ${e.message ?: "Unknown error"}"
          promise.resolve(createSignatureErrorResult(message, "SIGNATURE_CREATION_FAILED"))
          return
        }
      }

      // For authentication-required keys, we need biometric authentication before signing
      debugLog("verifyKeySignature - Key requires authentication, proceeding with biometric prompt")

      // Create signature instance and initialize it with the private key
      val initialSignature = Signature.getInstance(BiometricUtils.getSignatureAlgorithm(privateKey))
      initialSignature.initSign(privateKey)

      // For authentication-required keys, we need biometric authentication before signing
      val executor = ContextCompat.getMainExecutor(context)
      val biometricManager = BiometricManager.from(context)

      // Use shared helper to determine authenticator with fallback logic
      val authenticatorResult = BiometricUtils.getKeyAuthenticator(context, privateKey)

      // Start from what the key actually requires (may be BIOMETRIC_STRONG, DEVICE_CREDENTIAL, or both).
      var authenticators = authenticatorResult.authenticator

      // If the caller wants biometric-only, strip DEVICE_CREDENTIAL from the mask.
      // This lets the user enforce biometric without changing the key's base requirements.
      if (disableDeviceFallback) {
        authenticators = authenticators and BiometricManager.Authenticators.DEVICE_CREDENTIAL.inv()
        if (authenticators == 0) {
          // Key only supports DEVICE_CREDENTIAL but caller requires biometric-only — impossible to satisfy.
          debugLog("verifyKeySignature - Key only supports device credential but biometric-only is required")
          promise.resolve(
            createSignatureErrorResult(
              "Key only supports device credential but biometric-only is required",
              "BIOMETRIC_NOT_AVAILABLE"
            )
          )
          return
        }
      }

      val biometricStatus = biometricManager.canAuthenticate(authenticators)
      if (biometricStatus != BiometricManager.BIOMETRIC_SUCCESS) {
        debugLog("verifyKeySignature - Authentication not available: $biometricStatus for authenticator: $authenticators")
        promise.resolve(
          createSignatureErrorResult(
            "Authentication not available for this key",
            "BIOMETRIC_NOT_AVAILABLE"
          )
        )
        return
      }

      debugLog("verifyKeySignature - Using authenticator: $authenticators")

      val promptInfoBuilder = BiometricPrompt.PromptInfo.Builder()
        .setTitle(promptTitle ?: "Authenticate to sign data")
        .setSubtitle(promptSubtitle ?: "Please verify your identity to generate signature")
        .setAllowedAuthenticators(authenticators)

      if ((authenticators and BiometricManager.Authenticators.DEVICE_CREDENTIAL) == 0) {
        promptInfoBuilder.setNegativeButtonText(cancelButtonText ?: "Cancel")
      }

      val promptInfo = promptInfoBuilder.build()

      val activity = context.currentActivity as? FragmentActivity
      if (activity == null || activity.isFinishing || activity.isDestroyed) {
        debugLog("verifyKeySignature failed - No valid activity available")
        promise.resolve(
          createSignatureErrorResult(
            "No valid activity available for biometric authentication",
            "ACTIVITY_NOT_AVAILABLE"
          )
        )
        return
      }

      fun promptAndSign(signature: Signature, allowReprompt: Boolean) {
        val biometricPrompt = BiometricPrompt(activity, executor, object : BiometricPrompt.AuthenticationCallback() {
          override fun onAuthenticationSucceeded(authResult: BiometricPrompt.AuthenticationResult) {
            debugLog("verifyKeySignature - Authentication succeeded, generating signature")

            // Prefer the signature bound to the authentication result. On API 30+ the
            // CryptoObject is returned even for device-credential authentication; a null
            // signature only means the platform did not bind the CryptoObject, in which
            // case the pre-initialized signature is the best remaining option.
            val cryptoSignature = authResult.cryptoObject?.signature
            val authenticatedSignature = cryptoSignature ?: signature

            // CryptoObject presence does not indicate how the user authenticated —
            // classify device-credential usage from the reported authentication type.
            val usedDeviceCredential = authResult.authenticationType ==
              BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL

            if (cryptoSignature == null) {
              debugLog("verifyKeySignature - CryptoObject not bound to result, signing with pre-initialized signature")
            }

            fun resolveSuccess(signatureBytes: ByteArray) {
              val signatureString = BiometricUtils.encodeBase64(signatureBytes)

              val result = Arguments.createMap()
              result.putBoolean("success", true)
              result.putString("signature", signatureString)
              result.putBoolean("fallbackUsed", usedDeviceCredential)
              result.putString("biometricStrength", if (usedDeviceCredential) "device_credential" else authenticatorResult.actualStrength)

              val authTypeValue = when (authResult.authenticationType) {
                BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL -> 1
                BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC -> 2
                BiometricPrompt.AUTHENTICATION_RESULT_TYPE_UNKNOWN -> -1
                else -> 0
              }
              result.putInt("authType", authTypeValue)

              debugLog("verifyKeySignature completed successfully (deviceCredential=$usedDeviceCredential)")
              promise.resolve(result)
            }

            val mainHandler = Handler(Looper.getMainLooper())

            // Delay the first sign() slightly so a late-delivered auth token can reach Keystore
            // before the CryptoObject-bound operation is finished (see companion constants).
            // The delay is hidden by the prompt dismissal animation.
            mainHandler.postDelayed({
              try {
                authenticatedSignature.update(dataBytes)
                resolveSuccess(authenticatedSignature.sign())
              } catch (e: Exception) {
                if (isInvalidOperationHandleError(e)) {
                  if (!allowReprompt) {
                    debugLog("verifyKeySignature - INVALID_OPERATION_HANDLE again after the second prompt")
                    val message = "Failed to generate signature: ${e.message ?: "Unknown error"}"
                    promise.resolve(createSignatureErrorResult(message, "SIGNATURE_OPERATION_EXPIRED"))
                    return@postDelayed
                  }

                  // Keystore drops the operation if the prompt stays open too long (seen with StrongBox keys).
                  debugLog("verifyKeySignature - INVALID_OPERATION_HANDLE after successful auth, prompting again with a fresh signature")
                  mainHandler.postDelayed({
                    try {
                      val repromptSignature = Signature.getInstance(BiometricUtils.getSignatureAlgorithm(privateKey))
                      repromptSignature.initSign(privateKey)
                      promptAndSign(repromptSignature, allowReprompt = false)
                    } catch (repromptError: Exception) {
                      debugLog("verifyKeySignature - Second prompt could not start: ${repromptError.message}")
                      val message = "Failed to generate signature: ${repromptError.message ?: "Unknown error"}"
                      promise.resolve(createSignatureErrorResult(message, "SIGNATURE_CREATION_FAILED"))
                    }
                  }, REPROMPT_DELAY_MS)
                  return@postDelayed
                }

                if (!isUserNotAuthenticatedError(e)) {
                  debugLog("verifyKeySignature - Signature generation failed: ${e.message}")
                  val message = "Failed to generate signature: ${e.message ?: "Unknown error"}"
                  promise.resolve(createSignatureErrorResult(message, "SIGNATURE_CREATION_FAILED"))
                  return@postDelayed
                }

                // A failed sign() aborts the bound Keystore operation, so it cannot be reused.
                // Retry once on a freshly initialized Signature after another short delay — by
                // then the auth token is registered, and Keystore implementations that validate
                // by recent authentication (rather than strict per-operation challenge) accept it.
                debugLog("verifyKeySignature - KEY_USER_NOT_AUTHENTICATED after successful auth, retrying with fresh signature")
                mainHandler.postDelayed({
                  try {
                    val retrySignature = Signature.getInstance(BiometricUtils.getSignatureAlgorithm(privateKey))
                    retrySignature.initSign(privateKey)
                    retrySignature.update(dataBytes)
                    resolveSuccess(retrySignature.sign())
                  } catch (retryError: Exception) {
                    debugLog("verifyKeySignature - Retry after KEY_USER_NOT_AUTHENTICATED failed: ${retryError.message}")
                    val code = if (isUserNotAuthenticatedError(retryError)) "KEY_USER_NOT_AUTHENTICATED" else "SIGNATURE_CREATION_FAILED"
                    val message = "Failed to generate signature: ${retryError.message ?: "Unknown error"}"
                    promise.resolve(createSignatureErrorResult(message, code))
                  }
                }, SIGN_RETRY_DELAY_MS)
              }
            }, AUTH_TOKEN_PROPAGATION_DELAY_MS)
          }

          override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
            debugLog("verifyKeySignature - Authentication error: $errorCode - $errString")
            val mappedErrorCode = mapBiometricPromptErrorCode(errorCode)
            val message = "Authentication failed: $errString"
            promise.resolve(createSignatureErrorResult(message, mappedErrorCode))
          }

          override fun onAuthenticationFailed() {
            debugLog("verifyKeySignature - Authentication failed - allowing retry")
            // Do not resolve promise here - this allows the user to retry
            // The promise will only be resolved on success or unrecoverable error
          }
        })

        biometricPrompt.authenticate(promptInfo, BiometricPrompt.CryptoObject(signature))
      }

      // Show biometric prompt on main thread with CryptoObject
      Handler(Looper.getMainLooper()).post {
        try {
          promptAndSign(initialSignature, allowReprompt = true)
        } catch (e: Exception) {
          debugLog("verifyKeySignature failed to show biometric prompt: ${e.message}")
          val message = "Failed to show biometric prompt: ${e.message ?: "Unknown error"}"
          promise.resolve(createSignatureErrorResult(message, "PROMPT_ERROR"))
        }
      }

    } catch (e: Exception) {
      debugLog("verifyKeySignature failed - ${e.message}")
      val message = "Failed to verify signature: ${e.message ?: "Unknown error"}"
      promise.resolve(createSignatureErrorResult(message, "SIGNATURE_CREATION_FAILED"))
    }
  }

  fun validateSignature(keyAlias: String?, data: String, signature: String, promise: Promise) {
    val actualKeyAlias = getKeyAlias(keyAlias)
    debugLog("validateSignature called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias")

    try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      if (!keyStore.containsAlias(actualKeyAlias)) {
        val errorResult = Arguments.createMap()
        errorResult.putBoolean("valid", false)
        errorResult.putString("error", "Key not found")
        promise.resolve(errorResult)
        return
      }

      val publicKey = keyStore.getCertificate(actualKeyAlias).publicKey
      val signatureInstance = Signature.getInstance(BiometricUtils.getSignatureAlgorithm(publicKey))
      signatureInstance.initVerify(publicKey)
      signatureInstance.update(data.toByteArray())

      val signatureBytes = BiometricUtils.decodeBase64(signature)
      val isValid = signatureInstance.verify(signatureBytes)

      val result = Arguments.createMap()
      result.putBoolean("valid", isValid)
      promise.resolve(result)

    } catch (e: Exception) {
      debugLog("validateSignature failed - ${e.message}")
      val errorResult = Arguments.createMap()
      errorResult.putBoolean("valid", false)
      errorResult.putString("error", "Failed to validate signature: ${e.message}")
      promise.resolve(errorResult)
    }
  }

  fun sha256(data: String, inputEncoding: String?, promise: Promise) {
    try {
      val encoding = inputEncoding ?: "utf8"
      val dataBytes = decodeInputData(data, encoding)
      if (dataBytes == null) {
        promise.resolve(Arguments.createMap().apply {
          putString("hash", "")
          putString("error", "Invalid base64 data")
        })
        return
      }

      val digest = MessageDigest.getInstance("SHA-256")
      val hashBytes = digest.digest(dataBytes)
      val hashBase64 = BiometricUtils.encodeBase64(hashBytes)

      promise.resolve(Arguments.createMap().apply {
        putString("hash", hashBase64)
      })
    } catch (e: Exception) {
      promise.resolve(Arguments.createMap().apply {
        putString("hash", "")
        putString("error", e.message ?: "SHA256 failed")
      })
    }
  }

  fun getKeyAttributes(keyAlias: String?, promise: Promise) {
    val actualKeyAlias = getKeyAlias(keyAlias)
    debugLog("getKeyAttributes called with keyAlias: ${keyAlias ?: "default"}, using: $actualKeyAlias")

    try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      if (!keyStore.containsAlias(actualKeyAlias)) {
        val result = Arguments.createMap()
        result.putBoolean("exists", false)
        promise.resolve(result)
        return
      }

      val certificate = keyStore.getCertificate(actualKeyAlias)
      val publicKey = certificate.publicKey

      val attributes = Arguments.createMap()
      attributes.putString("algorithm", BiometricUtils.getAlgorithmName(publicKey))
      attributes.putString("format", publicKey.format)

      // Check if the key actually requires user authentication
      val requiresAuth = try {
        val privateKey = keyStore.getKey(actualKeyAlias, null) as java.security.PrivateKey
        val keyFactory = java.security.KeyFactory.getInstance(privateKey.algorithm, "AndroidKeyStore")
        val keyInfo = keyFactory.getKeySpec(privateKey, android.security.keystore.KeyInfo::class.java)
        keyInfo.isUserAuthenticationRequired
      } catch (e: Exception) {
        // If we can't determine, assume it doesn't require auth
        false
      }
      attributes.putBoolean("userAuthenticationRequired", requiresAuth)

      attributes.putString("securityLevel", "Hardware")
      attributes.putBoolean("hardwareBacked", true)

      // Add default values for required fields
      val purposes = Arguments.createArray()
      purposes.pushString("sign")
      purposes.pushString("verify")
      attributes.putArray("purposes", purposes)

      // ML-DSA has no separate digest, padding or key size.
      val isMlDsa = BiometricUtils.isMlDsa(publicKey)
      val digests = Arguments.createArray()
      val padding = Arguments.createArray()
      if (!isMlDsa) {
        digests.pushString("SHA256")
        padding.pushString("PKCS1")
      }
      attributes.putArray("digests", digests)
      attributes.putArray("padding", padding)

      if (publicKey is RSAPublicKey) {
        attributes.putInt("keySize", publicKey.modulus.bitLength())
      } else if (isMlDsa) {
        attributes.putInt("keySize", 0)
      }

      val result = Arguments.createMap()
      result.putBoolean("exists", true)
      result.putMap("attributes", attributes)
      promise.resolve(result)

    } catch (e: Exception) {
      debugLog("getKeyAttributes failed - ${e.message}")
      val result = Arguments.createMap()
      result.putBoolean("exists", false)
      result.putString("error", "Failed to get key attributes: ${e.message}")
      promise.resolve(result)
    }
  }

  fun runBiometricTest(promise: Promise) {
    runBiometricTest("strong", promise)
  }

  fun runBiometricTest(biometricStrength: String?, promise: Promise) {
    debugLog("runBiometricTest called")

    val biometricManager = BiometricManager.from(context)
    val result = Arguments.createMap()
    val results = Arguments.createMap()
    val errors = Arguments.createArray()
    val warnings = Arguments.createArray()

    // Test sensor availability based on requested strength
    val requestedStrength = biometricStrength ?: "strong"
    val authenticator = if (requestedStrength == "weak") {
      BiometricManager.Authenticators.BIOMETRIC_WEAK
    } else {
      BiometricManager.Authenticators.BIOMETRIC_STRONG
    }

    val canAuthenticateRequested = biometricManager.canAuthenticate(authenticator)
    val sensorAvailable = canAuthenticateRequested == BiometricManager.BIOMETRIC_SUCCESS
    results.putBoolean("sensorAvailable", sensorAvailable)
    results.putString("testedStrength", requestedStrength)

    if (!sensorAvailable) {
      when (canAuthenticateRequested) {
        BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE ->
          errors.pushString("No biometric hardware available")
        BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE ->
          errors.pushString("Biometric hardware unavailable")
        BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ->
          warnings.pushString("No biometrics enrolled")
        BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED ->
          errors.pushString("Security update required")
        BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED ->
          errors.pushString("Biometric authentication unsupported")
        BiometricManager.BIOMETRIC_STATUS_UNKNOWN ->
          warnings.pushString("Biometric status unknown")
      }
    }

    // Test authentication capability
    val canAuthenticateAny = biometricManager.canAuthenticate(
      BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
    )
    results.putBoolean("canAuthenticate", canAuthenticateAny == BiometricManager.BIOMETRIC_SUCCESS)

    // Check hardware detection
    val hardwareDetected = canAuthenticateRequested != BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE
    results.putBoolean("hardwareDetected", hardwareDetected)

    // Check enrolled biometrics
    val hasEnrolledBiometrics = canAuthenticateRequested != BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED
    results.putBoolean("hasEnrolledBiometrics", hasEnrolledBiometrics)

    // Check secure hardware
    val secureHardware = isSecureHardware()
    results.putBoolean("secureHardware", secureHardware)

    result.putBoolean("success", errors.size() == 0)
    result.putMap("results", results)
    result.putArray("errors", errors)
    result.putArray("warnings", warnings)

    promise.resolve(result)
  }
    private fun isHardwareBacked(key: java.security.Key): String {
    return try {
      val factory = java.security.KeyFactory.getInstance(key.algorithm, "AndroidKeyStore")
      val keyInfo = factory.getKeySpec(key, android.security.keystore.KeyInfo::class.java)
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
        when (keyInfo.securityLevel) {
          android.security.keystore.KeyProperties.SECURITY_LEVEL_STRONGBOX -> "StrongBox"
          android.security.keystore.KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT -> "TEE"
          else -> "Software"
        }
      } else {
        @Suppress("DEPRECATION")
        if (keyInfo.isInsideSecureHardware) "Hardware" else "Software"
      }
    } catch (e: Exception) {
      debugLog("Unexpected error determining isHardwareBacked: $e")
      "Software"
    }
  }

  fun getSupportedKeyTypes(promise: Promise) {
    debugLog("getSupportedKeyTypes called")

    // May generate test keys, which is slow, so keep it off the RN module thread.
    Thread {
      try {
        val keyTypes = Arguments.createArray()
        for ((keyType, securityLevel) in BiometricUtils.getSupportedKeyTypes(context)) {
          debugLog("getSupportedKeyTypes - $keyType: $securityLevel")
          val entry = Arguments.createMap()
          entry.putString("keyType", keyType)
          entry.putString("securityLevel", securityLevel)
          entry.putBoolean("hardwareBacked", securityLevel != "Software")
          keyTypes.pushMap(entry)
        }
        promise.resolve(keyTypes)
      } catch (e: Exception) {
        debugLog("getSupportedKeyTypes failed - ${e.message}")
        promise.reject("GET_SUPPORTED_KEY_TYPES_ERROR", "Failed to get supported key types: ${e.message}", e)
      }
    }.start()
  }

  fun getDeviceIntegrityStatus(promise: Promise) {
    debugLog("getDeviceIntegrityStatus called")

    // The integrity checks block on getprop, /proc reads, and a localhost port
    // probe (up to 300ms), so they must not run on the RN module thread.
    Thread {
      try {
        val integrityStatus = BiometricUtils.getDeviceIntegrityStatus(context)
        debugLog("Device integrity check completed - isCompromised: ${integrityStatus.getBoolean("isCompromised")}")
        promise.resolve(integrityStatus)
      } catch (e: Exception) {
        debugLog("getDeviceIntegrityStatus failed - ${e.message}")
        val errorResult = Arguments.createMap()
        errorResult.putBoolean("isRooted", false)
        errorResult.putBoolean("isKeyguardSecure", false)
        errorResult.putBoolean("hasSecureHardware", false)
        errorResult.putBoolean("isCompromised", true)
        errorResult.putString("riskLevel", "UNKNOWN")
        errorResult.putString("error", "Failed to check device integrity: ${e.message}")
        promise.resolve(errorResult)
      }
    }.start()
  }

  // Biometric change detection methods
  fun setBiometricChangeListener(listener: (WritableMap) -> Unit) {
    biometricChangeListener = listener
  }

  fun startBiometricChangeDetection() {
    if (!isDetectionActive) {
      isDetectionActive = true
      lastBiometricState = getCurrentBiometricState()
      context.addLifecycleEventListener(lifecycleListener)
      debugLog("Started biometric change detection with lifecycle listener")
    }
  }

  fun stopBiometricChangeDetection() {
    if (isDetectionActive) {
      isDetectionActive = false
      context.removeLifecycleEventListener(lifecycleListener)
      lastBiometricState = null
      debugLog("Stopped biometric change detection")
    }
  }

  private fun getCurrentBiometricState(): BiometricState {
    val biometricManager = BiometricManager.from(context)

    // Get biometric authentication status
    val canAuthenticateResult = biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)

    val (available, biometryType, enrolled) = when (canAuthenticateResult) {
      BiometricManager.BIOMETRIC_SUCCESS -> Triple(true, "Biometrics", true)
      BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> Triple(false, "None", false)
      BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE -> Triple(false, "Unavailable", false)
      BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> Triple(true, "Biometrics", false)
      else -> Triple(false, "Unknown", false)
    }

    // Count biometric-protected keys as a proxy for biometric state
    // This helps detect when biometrics are re-enrolled (which invalidates crypto keys)
    val keyCount = try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore")
      keyStore.load(null)

      var biometricKeyCount = 0
      val aliases = keyStore.aliases()
      while (aliases.hasMoreElements()) {
        val alias = aliases.nextElement()
        try {
          val entry = keyStore.getEntry(alias, null)
          if (entry is KeyStore.PrivateKeyEntry) {
            biometricKeyCount++
          }
        } catch (e: Exception) {
          // Key might be inaccessible, which could indicate biometric change
        }
      }
      biometricKeyCount
    } catch (e: Exception) {
      debugLog("Error getting keystore info: ${e.message}")
      -1
    }

    return BiometricState(
      available = available,
      enrolled = enrolled,
      biometryType = biometryType,
      keyCount = keyCount,
      statusCode = canAuthenticateResult
    )
  }

  private fun checkForBiometricChanges() {
    try {
      val currentState = getCurrentBiometricState()
      val lastState = lastBiometricState

      // If this is the first check, just save the state without emitting an event
      if (lastState == null) {
        lastBiometricState = currentState
        debugLog("Initial biometric state recorded")
        return
      }

      // Check for changes using data class equality
      if (currentState != lastState) {
        val changeType = when {
          !lastState.available && currentState.available -> "BIOMETRIC_ENABLED"
          lastState.available && !currentState.available -> "BIOMETRIC_DISABLED"
          lastState.biometryType != currentState.biometryType -> "HARDWARE_UNAVAILABLE"
          lastState.enrolled != currentState.enrolled -> "ENROLLMENT_CHANGED"
          lastState.keyCount != currentState.keyCount -> "ENROLLMENT_CHANGED"
          else -> "STATE_CHANGED"
        }

        // Create event map with timestamp and change info
        val changeEvent = Arguments.createMap().apply {
          putDouble("timestamp", currentState.timestamp.toDouble())
          putString("biometryType", currentState.biometryType)
          putBoolean("available", currentState.available)
          putBoolean("enrolled", currentState.enrolled)
          putString("changeType", changeType)
        }

        lastBiometricState = currentState
        biometricChangeListener?.invoke(changeEvent)
        debugLog("Biometric state changed: $changeType")
      } else {
        debugLog("No change detected")
      }
    } catch (e: Exception) {
      debugLog("Error checking biometric changes: ${e.message}")
    }
  }
}
