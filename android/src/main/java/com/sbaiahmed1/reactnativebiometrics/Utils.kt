package com.sbaiahmed1.reactnativebiometrics

import android.content.Context
import android.os.Build
import android.security.keystore.KeyInfo
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.interfaces.ECKey
import java.security.interfaces.RSAKey
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Utility functions for React Native Biometrics Android implementation
 */
object BiometricUtils {

    /**
     * Generates a key alias based on custom alias or configured alias
     */
    fun generateKeyAlias(customAlias: String?, configuredKeyAlias: String?, context: Context): String {
        return customAlias ?: configuredKeyAlias ?: generateDefaultKeyAlias(context)
    }

    /**
     * Generates app-specific default key alias
     */
    fun generateDefaultKeyAlias(context: Context): String {
        val packageName = context.packageName
        return "$packageName.ReactNativeBiometricsKey"
    }

    /**
     * Creates KeyGenParameterSpec for biometric key generation with authentication requirements
     */
    fun createKeyGenParameterSpec(keyAlias: String, biometricStrength: String? = null): KeyGenParameterSpec {
        val builder = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
        )
            .setDigests(KeyProperties.DIGEST_SHA256)
            .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1)
            .setKeySize(2048)

        // Only require authentication if biometric strength is specified
        if (biometricStrength != null) {
            builder.setUserAuthenticationRequired(true)
                .setUserAuthenticationValidityDurationSeconds(-1) // Require auth for every use
        }

        return builder.build()
    }

    /**
     * Checks if StrongBox Keymaster is available on the device.
     */
    fun isStrongBoxAvailable(context: Context): Boolean {
        return context.packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_STRONGBOX_KEYSTORE)
    }

    const val ML_DSA_65 = "ML-DSA-65"

    val KEY_TYPES = linkedMapOf(
        "ec256" to KeyProperties.KEY_ALGORITHM_EC,
        "rsa2048" to KeyProperties.KEY_ALGORITHM_RSA,
        "mldsa65" to ML_DSA_65
    )

    // Measured levels by algorithm. They do not change while the app runs.
    private val probedLevels = ConcurrentHashMap<String, String>()

    /**
     * Returns the key types createKeys can create on this device, each with the
     * security level a new key gets by default.
     */
    fun getSupportedKeyTypes(context: Context): List<Pair<String, String>> {
        // FEATURE_HARDWARE_KEYSTORE proves nothing: the emulator declares it with software keys.
        val strongBox = isStrongBoxAvailable(context)
        return KEY_TYPES.mapNotNull { (keyType, algorithm) ->
            // StrongBox does not support ML-DSA.
            val level = if (strongBox && algorithm != ML_DSA_65) "StrongBox" else getProbedLevel(algorithm)
            level?.let { keyType to it }
        }
    }

    /**
     * Whether Keystore can create ML-DSA-65 keys, which needs Android 17 and
     * a Keystore implementation that supports them.
     */
    fun isMlDsaSupported(): Boolean = getProbedLevel(ML_DSA_65) != null

    /** Tells an unsupported key type from a Keystore that fails for every type. */
    fun isKeystoreWorking(): Boolean = probeSecurityLevel(KeyProperties.KEY_ALGORITHM_EC) != null

    private fun getProbedLevel(algorithm: String): String? {
        if (algorithm == ML_DSA_65 && android.os.Build.VERSION.SDK_INT < 37) {
            return null
        }
        return probedLevels[algorithm] ?: probeSecurityLevel(algorithm)?.also { probedLevels[algorithm] = it }
    }

    /**
     * The algorithm name reported to JS. Keystore names the ML-DSA family
     * only, and ML-DSA-65 is the one variant the library creates.
     */
    fun getAlgorithmName(key: java.security.Key): String {
        return if (isMlDsa(key)) ML_DSA_65 else key.algorithm
    }

    fun isMlDsa(key: java.security.Key): Boolean = key.algorithm.startsWith("ML-DSA", ignoreCase = true)

    /**
     * Generates a temporary key to read its security level. Returns null when
     * the device cannot generate one.
     */
    private fun probeSecurityLevel(algorithm: String): String? {
        val alias = newProbeAlias()
        return try {
            val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
            // ML-DSA takes neither a key size nor a digest.
            if (algorithm != ML_DSA_65) {
                spec.setKeySize(if (algorithm == KeyProperties.KEY_ALGORITHM_RSA) 2048 else 256)
                    .setDigests(KeyProperties.DIGEST_SHA256)
            }
            val generator = KeyPairGenerator.getInstance(algorithm, "AndroidKeyStore")
            generator.initialize(spec.build())
            isHardwareBacked(generator.generateKeyPair().private)
        } catch (e: Exception) {
            null
        } finally {
            deleteProbeKey(alias)
        }
    }

    fun newProbeAlias(): String = "ReactNativeBiometricsProbe.${UUID.randomUUID()}"

    fun deleteProbeKey(alias: String) {
        try {
            KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(alias)
        } catch (e: Exception) {
            // Nothing to delete when the key was never generated.
        }
    }

    /**
     * Encodes arbitrary byte array to Base64 string with NO_WRAP flag
     */
    fun encodeBase64(bytes: ByteArray): String {
        return Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    /**
     * Decodes Base64 string to byte array with NO_WRAP flag
     */
    fun decodeBase64(base64String: String): ByteArray {
        return Base64.decode(base64String, Base64.NO_WRAP)
    }

    /**
     * Result of biometric authenticator fallback logic
     */
    data class BiometricAuthenticatorResult(
        val authenticator: Int,
        val fallbackUsed: Boolean,
        val actualStrength: String,
        val isAvailable: Boolean
    )

    fun getKeyAuthenticator(context: Context, privateKey: java.security.Key): BiometricAuthenticatorResult {
        val biometricManager = BiometricManager.from(context)
        
        // Default: Strong Biometrics
        var requiredAuthenticator = BiometricManager.Authenticators.BIOMETRIC_STRONG

        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                val factory = KeyFactory.getInstance(privateKey.algorithm, "AndroidKeyStore")
                val keyInfo = factory.getKeySpec(privateKey, KeyInfo::class.java)
                val authTypes = keyInfo.userAuthenticationType
                
                // Reset the default; build strictly from flags
                var authenticatorMask = 0

                if ((authTypes and KeyProperties.AUTH_BIOMETRIC_STRONG) != 0) {
                    authenticatorMask = authenticatorMask or BiometricManager.Authenticators.BIOMETRIC_STRONG
                }
                
                if ((authTypes and KeyProperties.AUTH_DEVICE_CREDENTIAL) != 0) {
                    authenticatorMask = authenticatorMask or BiometricManager.Authenticators.DEVICE_CREDENTIAL
                }

                // If mask is 0 (no auth required), use the default
                if (authenticatorMask != 0) {
                    requiredAuthenticator = authenticatorMask
                }
            }
        } catch (e: Exception) {
            debugLog(context, "getKeyAuthenticator failed - default to BIOMETRIC_STRONG: ${e.message}")
        }

        val status = biometricManager.canAuthenticate(requiredAuthenticator)
        val isAvailable = status == BiometricManager.BIOMETRIC_SUCCESS

        val actualStrength = when {
            !isAvailable -> "unavailable"
            (requiredAuthenticator and BiometricManager.Authenticators.DEVICE_CREDENTIAL) == 0 -> "strong_and_device_credentials"
            else -> "strong_or_device_credential"
        }

        return BiometricAuthenticatorResult(
            authenticator = requiredAuthenticator,
            fallbackUsed = false, // Determined at auth time by the caller (cryptoObject null check)
            actualStrength = actualStrength,
            isAvailable = isAvailable
        )
    }

    /**
     * Determines the appropriate biometric authenticator with automatic fallback from strong to weak.
     *
     * If BIOMETRIC_STRONG is requested but not available, automatically falls back to BIOMETRIC_WEAK.
     *
     * @param context The application context
     * @param requestedStrength The requested biometric strength ("strong" or "weak")
     * @return BiometricAuthenticatorResult containing the final authenticator, fallback status, and actual strength
     */
    fun determineAuthenticator(context: Context, requestedStrength: String?): BiometricAuthenticatorResult {
        val biometricManager = BiometricManager.from(context)

        val requestedAuthenticator = when (requestedStrength?.lowercase()) {
            "weak" -> BiometricManager.Authenticators.BIOMETRIC_WEAK
            "strong", null -> BiometricManager.Authenticators.BIOMETRIC_STRONG
            else -> BiometricManager.Authenticators.BIOMETRIC_STRONG
        }

        var authenticator = requestedAuthenticator
        var fallbackUsed = false
        var status = biometricManager.canAuthenticate(authenticator)

        // Implement fallback logic: if strong biometrics is requested but not available, try weak
        if (requestedAuthenticator == BiometricManager.Authenticators.BIOMETRIC_STRONG &&
            status != BiometricManager.BIOMETRIC_SUCCESS) {
            authenticator = BiometricManager.Authenticators.BIOMETRIC_WEAK
            val fallbackStatus = biometricManager.canAuthenticate(authenticator)

            if (fallbackStatus == BiometricManager.BIOMETRIC_SUCCESS) {
                status = fallbackStatus
                fallbackUsed = true
            } else {
                // Fallback failed, revert to original authenticator
                authenticator = requestedAuthenticator
            }
        }

        // Determine actual strength based on availability status
        val isAvailable = status == BiometricManager.BIOMETRIC_SUCCESS
        val actualStrength = when {
            !isAvailable -> "unavailable"
            authenticator == BiometricManager.Authenticators.BIOMETRIC_WEAK -> "weak"
            else -> "strong"
        }

        return BiometricAuthenticatorResult(authenticator, fallbackUsed, actualStrength, isAvailable)
    }

    /**
     * Gets biometric capabilities for the device
     */
    fun getBiometricCapabilities(context: Context): WritableArray {
        val capabilities = Arguments.createArray()
        val biometricManager = BiometricManager.from(context)

        when (biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)) {
            BiometricManager.BIOMETRIC_SUCCESS -> {
                capabilities.pushString("Fingerprint")
                // Note: Android doesn't distinguish between different biometric types in BiometricManager
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    capabilities.pushString("Face")
                    capabilities.pushString("Iris")
                }
            }
            else -> capabilities.pushString("None")
        }

        return capabilities
    }

    /**
     * Gets security level of the device
     */
    fun getSecurityLevel(context: Context): String {
        return if (isSecureHardware(context)) {
            "SecureHardware"
        } else {
            "Software"
        }
    }

    /**
     * Checks if keyguard is secure
     */
    fun isKeyguardSecure(context: Context): Boolean {
        val keyguardManager = context.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
        return keyguardManager.isKeyguardSecure
    }

    /**
     * Checks if keyguard is secure
     */
    fun isDeviceSecure(context: Context): Boolean {
        val keyguardManager = context.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
        return keyguardManager.isDeviceSecure
    }

    /**
     * Gets enrolled biometrics
     */
    fun getEnrolledBiometrics(context: Context): WritableArray {
        val enrolled = Arguments.createArray()
        val biometricManager = BiometricManager.from(context)

        when (biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)) {
            BiometricManager.BIOMETRIC_SUCCESS -> {
                enrolled.pushString("Biometric")
            }
        }

        return enrolled
    }

    /**
     * Checks if device has secure hardware for biometrics
     */
    fun isSecureHardware(context: Context): Boolean {
        return try {
            val biometricManager = BiometricManager.from(context)
            biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED
        } catch (e: Exception) {
            false
        }
    }

    /**
     * Gets key size for different key types
     */
    fun getKeySize(key: java.security.Key): Int {
        return when (key.algorithm) {
            "RSA" -> {
                try {
                    val rsaKey = key as RSAKey
                    rsaKey.modulus.bitLength()
                } catch (e: Exception) {
                    2048 // Default RSA key size
                }
            }
            "EC" -> {
                try {
                    val ecKey = key as ECKey
                    ecKey.params.order.bitLength()
                } catch (e: Exception) {
                    256 // Default EC key size
                }
            }
            else -> 0
        }
    }

    /**
     * Checks if key is hardware-backed
     */
    fun isHardwareBacked(key: java.security.Key): String {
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
            // If we can't determine, assume software-backed
            "Software"
        }
    }

    /**
     * Creates BiometricPrompt.PromptInfo for authentication
     */
    fun createBiometricPromptInfo(
        title: String,
        subtitle: String,
        description: String? = null,
        cancelLabel: String = "Cancel",
        allowDeviceCredentials: Boolean = false,
        disableDeviceFallback: Boolean = false
    ): BiometricPrompt.PromptInfo {
        val authenticators = if (allowDeviceCredentials && !disableDeviceFallback) {
            BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        } else {
            BiometricManager.Authenticators.BIOMETRIC_STRONG
        }

        val promptInfoBuilder = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setAllowedAuthenticators(authenticators)

        if (description != null) {
            promptInfoBuilder.setDescription(description)
        }

        if (!allowDeviceCredentials || disableDeviceFallback) {
            promptInfoBuilder.setNegativeButtonText(cancelLabel)
        }

        return promptInfoBuilder.build()
    }

    /**
     * Creates a map of key attributes including authentication requirements
     */
    fun createKeyAttributesMap(privateKey: java.security.Key): WritableMap {
        val attributes = Arguments.createMap()
        attributes.putString("algorithm", privateKey.algorithm)
        attributes.putInt("keySize", getKeySize(privateKey))

        val purposes = Arguments.createArray()
        purposes.pushString("SIGN")
        purposes.pushString("VERIFY")
        attributes.putArray("purposes", purposes)

        val digests = Arguments.createArray()
        digests.pushString("SHA256")
        attributes.putArray("digests", digests)

        val padding = Arguments.createArray()
        padding.pushString("PKCS1")
        attributes.putArray("padding", padding)

        val backingType = isHardwareBacked(privateKey)
        attributes.putString("securityLevel", if (backingType != "Software") "Hardware" else "Software")
        attributes.putBoolean("hardwareBacked", backingType != "Software")

        // Check if the key actually requires user authentication
        val requiresAuth = try {
            val keyFactory = java.security.KeyFactory.getInstance(privateKey.algorithm, "AndroidKeyStore")
            val keyInfo = keyFactory.getKeySpec(privateKey, android.security.keystore.KeyInfo::class.java)
            keyInfo.isUserAuthenticationRequired
        } catch (e: Exception) {
            // If we can't determine, assume it doesn't require auth
            false
        }
        attributes.putBoolean("userAuthenticationRequired", requiresAuth)

        return attributes
    }

    /**
     * Checks if debug mode is enabled
     */
    fun isDebugModeEnabled(context: Context): Boolean {
        val sharedPrefs = context.getSharedPreferences("ReactNativeBiometrics", Context.MODE_PRIVATE)
        return sharedPrefs.getBoolean("debugMode", false)
    }

    /**
     * Debug logging utility
     */
    fun debugLog(context: Context, message: String) {
        if (isDebugModeEnabled(context)) {
            android.util.Log.d("ReactNativeBiometrics Debug", message)
        }
    }

    /**
     * Loads Android KeyStore
     */
    fun loadKeyStore(): KeyStore {
        val keyStore = KeyStore.getInstance("AndroidKeyStore")
        keyStore.load(null)
        return keyStore
    }

    /**
     * Validates input data for signature operations
     */
    fun validateSignatureInput(data: String, signature: String? = null): String? {
        if (data.isEmpty()) {
            return "Empty data provided"
        }

        if (signature != null && signature.isEmpty()) {
            return "Empty signature provided"
        }

        return null
    }

    /**
     * Gets the appropriate signature algorithm for a given key
     */
    fun getSignatureAlgorithm(key: java.security.Key): String {
        return when {
            key is RSAKey -> "SHA256withRSA"
            key is ECKey -> "SHA256withECDSA"
            isMlDsa(key) -> ML_DSA_65
            else -> "SHA256withRSA" // Default fallback
        }
    }

    private val RSA_SIGNATURE_ALGORITHMS = setOf("SHA256withRSA", "SHA512withRSA")
    private val EC_SIGNATURE_ALGORITHMS = setOf("SHA256withECDSA", "SHA512withECDSA")

    /**
     * Resolves the signature algorithm for a key, honoring an optional caller
     * request. Falls back to the SHA-256 default for the key type when no
     * algorithm is requested.
     * @throws IllegalArgumentException when the requested algorithm is unknown
     * or does not match the key type
     */
    fun resolveSignatureAlgorithm(key: java.security.Key, requested: String?): String {
        if (requested == null) {
            return getSignatureAlgorithm(key)
        }
        val supported = RSA_SIGNATURE_ALGORITHMS + EC_SIGNATURE_ALGORITHMS + ML_DSA_65
        if (requested !in supported) {
            throw IllegalArgumentException("Unsupported algorithm: $requested. Supported: ${supported.joinToString(", ")}")
        }
        val matchesKeyType = when {
            key is RSAKey -> requested in RSA_SIGNATURE_ALGORITHMS
            key is ECKey -> requested in EC_SIGNATURE_ALGORITHMS
            isMlDsa(key) -> requested == ML_DSA_65
            else -> requested in RSA_SIGNATURE_ALGORITHMS
        }
        if (!matchesKeyType) {
            throw IllegalArgumentException("Algorithm $requested does not match the key type (${key.algorithm})")
        }
        return requested
    }

    /**
     * Checks if the device is rooted
     * This performs multiple checks to detect root access
     */
    fun isDeviceRooted(context: Context): Boolean {
        return checkRootMethod1() || checkRootMethod2() || checkRootMethod3(context)
    }

    /**
     * Check for common root binaries
     */
    private fun checkRootMethod1(): Boolean {
        val rootPaths = arrayOf(
            "/system/app/Superuser.apk",
            "/sbin/su",
            "/system/bin/su",
            "/system/xbin/su",
            "/data/local/xbin/su",
            "/data/local/bin/su",
            "/system/sd/xbin/su",
            "/system/bin/failsafe/su",
            "/data/local/su",
            "/su/bin/su",
            "/system/etc/init.d/99SuperSUDaemon",
            "/dev/com.koushikdutta.superuser.daemon/",
            "/system/xbin/daemonsu"
        )

        for (path in rootPaths) {
            if (java.io.File(path).exists()) {
                return true
            }
        }
        return false
    }

    /**
     * Check for dangerous properties
     */
    private fun checkRootMethod2(): Boolean {
        val dangerousProps = mapOf(
            "ro.debuggable" to "1",
            "ro.secure" to "0"
        )

        for ((prop, value) in dangerousProps) {
            try {
                val process = Runtime.getRuntime().exec("getprop $prop")
                val reader = java.io.BufferedReader(java.io.InputStreamReader(process.inputStream))
                val result = reader.readLine()
                if (result != null && result == value) {
                    return true
                }
            } catch (e: Exception) {
                // Ignore exceptions
            }
        }
        return false
    }

    /**
     * Check for root management apps
     */
    private fun checkRootMethod3(context: Context): Boolean {
        val rootApps = arrayOf(
            "com.noshufou.android.su",
            "com.noshufou.android.su.elite",
            "eu.chainfire.supersu",
            "com.koushikdutta.superuser",
            "com.thirdparty.superuser",
            "com.yellowes.su",
            "com.koushikdutta.rommanager",
            "com.koushikdutta.rommanager.license",
            "com.dimonvideo.luckypatcher",
            "com.chelpus.lackypatch",
            "com.ramdroid.appquarantine",
            "com.ramdroid.appquarantinepro",
            "com.devadvance.rootcloak",
            "com.devadvance.rootcloakplus",
            "de.robv.android.xposed.installer",
            "com.saurik.substrate",
            "com.zachspong.temprootremovejb",
            "com.amphoras.hidemyroot",
            "com.amphoras.hidemyrootadfree",
            "com.formyhm.hiderootPremium",
            "com.formyhm.hideroot"
        )

        val packageManager = context.packageManager
        for (packageName in rootApps) {
            try {
                packageManager.getPackageInfo(packageName, 0)
                return true
            } catch (e: Exception) {
                // Package not found, continue
            }
        }
        return false
    }

    /**
     * Detects an active Frida instrumentation session (server artifacts on disk,
     * frida libraries mapped into this process, or the default frida-server port
     * listening). Best-effort heuristics: an attacker who already controls the
     * runtime can hook these checks themselves, so treat a negative result as
     * "nothing detected", not proof of integrity.
     */
    fun detectFrida(): Boolean {
        return checkFridaArtifacts() || checkProcMaps(FRIDA_IMAGES) || checkFridaPort()
    }

    /**
     * Instrumentation image names, matched against the file name of a mapped
     * library. Deliberately more specific than the framework name: a bare
     * "frida" or "substrate" would also match an app whose own package
     * directory, APK path, or bundled library contains that word, and a single
     * match forces riskLevel HIGH.
     */
    private val FRIDA_IMAGES = listOf("frida-agent", "frida-gadget", "fridagadget", "libfrida")
    private val XPOSED_IMAGES = listOf("libxposed", "xposedbridge", "liblspd", "libriru", "libsubstrate")

    /**
     * Detects an active Xposed-family hooking framework (Xposed, EdXposed,
     * LSPosed, Substrate) in this process via class-load probes, stack-trace
     * inspection, and mapped libraries.
     */
    fun detectXposed(): Boolean {
        return checkXposedClasses() ||
            checkXposedStackTrace() ||
            checkProcMaps(XPOSED_IMAGES)
    }

    /**
     * Checks whether a debugger is currently attached to this process
     */
    fun isDebuggerAttached(): Boolean {
        return android.os.Debug.isDebuggerConnected() || android.os.Debug.waitingForDebugger()
    }

    /**
     * Check for frida-server binaries in their common drop locations
     */
    private fun checkFridaArtifacts(): Boolean {
        val fridaPaths = arrayOf(
            "/data/local/tmp/frida-server",
            "/data/local/tmp/re.frida.server",
            "/data/local/tmp/frida-gadget.so"
        )
        return fridaPaths.any { java.io.File(it).exists() }
    }

    /**
     * Probe the default frida-server port on localhost.
     * Requires android.permission.INTERNET in the host app; without it the
     * SecurityException is swallowed and the probe reports nothing detected.
     * Blocks up to 300ms — callers must stay off the UI/module thread.
     */
    private fun checkFridaPort(): Boolean {
        return try {
            java.net.Socket().use { socket ->
                socket.connect(java.net.InetSocketAddress("127.0.0.1", 27042), 300)
                true
            }
        } catch (e: Exception) {
            false
        }
    }

    /**
     * Scan the libraries mapped into this process for instrumentation
     * frameworks. Matches the mapped file's name only, never its directory
     * path, so an app whose own package directory contains one of these words
     * is not flagged. The app's own mappings are still scanned on purpose: a
     * repackaged APK carries the Frida gadget in its own lib directory, which
     * is the usual injection route on an unrooted device.
     */
    private fun checkProcMaps(needles: List<String>): Boolean {
        return try {
            java.io.File("/proc/self/maps").useLines { lines ->
                lines.any { line ->
                    val image = mappedImageName(line) ?: return@any false
                    needles.any { image.contains(it, ignoreCase = true) }
                }
            }
        } catch (e: Exception) {
            false
        }
    }

    /**
     * Extracts the file name from a /proc/self/maps entry, or null for
     * anonymous mappings and pseudo-paths such as [stack]. No field preceding
     * the pathname (address range, perms, offset, device, inode) contains a
     * slash, so the first one starts the path.
     */
    private fun mappedImageName(line: String): String? {
        val pathStart = line.indexOf('/')
        if (pathStart < 0) return null
        return line.substring(pathStart).substringAfterLast('/')
    }

    /**
     * Check whether Xposed runtime classes are loadable in this process
     */
    private fun checkXposedClasses(): Boolean {
        val hookClasses = arrayOf(
            "de.robv.android.xposed.XposedBridge",
            "de.robv.android.xposed.XC_MethodHook"
        )
        return hookClasses.any { className ->
            try {
                ClassLoader.getSystemClassLoader().loadClass(className)
                true
            } catch (e: Exception) {
                false
            }
        }
    }

    /**
     * Look for hooking-framework frames in the main thread's stack. With Xposed
     * active the main thread bottoms out in XposedBridge.main instead of
     * ZygoteInit.main. Inspects the main thread explicitly rather than the
     * current one, because the integrity check runs on a background thread whose
     * stack an injected framework would never appear in.
     */
    private fun checkXposedStackTrace(): Boolean {
        return try {
            android.os.Looper.getMainLooper().thread.stackTrace.any { frame ->
                frame.className.startsWith("de.robv.android.xposed") ||
                    frame.className.startsWith("com.saurik.substrate")
            }
        } catch (e: Exception) {
            false
        }
    }

    /**
     * Checks if the device is compromised (rooted, hooked, or has security issues)
     */
    fun isDeviceCompromised(context: Context): Boolean {
        return isDeviceRooted(context) ||
            detectFrida() ||
            detectXposed() ||
            !isKeyguardSecure(context) ||
            !isSecureHardware(context)
    }

    /**
     * Gets device integrity status.
     * Performs blocking I/O (getprop, /proc reads, a localhost port probe) —
     * call from a background thread.
     */
    fun getDeviceIntegrityStatus(context: Context): WritableMap {
        val status = Arguments.createMap()
        val isRooted = isDeviceRooted(context)
        val isKeyguardSecure = isKeyguardSecure(context)
        val hasSecureHardware = isSecureHardware(context)
        val fridaDetected = detectFrida()
        val xposedDetected = detectXposed()
        val hasRuntimeHooks = fridaDetected || xposedDetected

        status.putBoolean("isRooted", isRooted)
        status.putBoolean("isKeyguardSecure", isKeyguardSecure)
        status.putBoolean("hasSecureHardware", hasSecureHardware)
        status.putBoolean("hasRuntimeHooks", hasRuntimeHooks)
        // Informational only: debuggers are routine in development, so this does
        // not feed isCompromised/riskLevel.
        status.putBoolean("isDebuggerAttached", isDebuggerAttached())
        val hookDetails = Arguments.createMap()
        hookDetails.putBoolean("fridaDetected", fridaDetected)
        hookDetails.putBoolean("xposedDetected", xposedDetected)
        status.putMap("runtimeHookDetails", hookDetails)
        status.putBoolean("isCompromised", isRooted || hasRuntimeHooks || !isKeyguardSecure || !hasSecureHardware)
        status.putString("riskLevel", when {
            isRooted || hasRuntimeHooks -> "HIGH"
            !isKeyguardSecure -> "MEDIUM"
            !hasSecureHardware -> "LOW"
            else -> "NONE"
        })

        return status
    }
}
