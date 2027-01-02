package com.margelo.nitro.sbaiahmed.biometrics

import android.app.Activity
import android.os.Handler
import android.os.Looper
import androidx.biometric.internal.BiometricFragment
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import com.margelo.nitro.renderer.ActivityAttachment
import com.margelo.nitro.renderer.AndroidHost
import com.sbaiahmed1.reactnativebiometrics.BiometricHost
import com.sbaiahmed1.reactnativebiometrics.LifecycleEventListener
import java.util.concurrent.ConcurrentHashMap

/** Runs the shared core on NitroUI. React Native's counterpart is ReactNativeHost.kt. */
internal object NitroUIHost : BiometricHost, ActivityAttachment {
  // BiometricPrompt finds its fragment by this tag.
  private const val PROMPT_TAG = "androidx.biometric.internal.BiometricFragment"

  private val mainThread = Handler(Looper.getMainLooper())
  private var isPromptRecreated = false
  private val observers = ConcurrentHashMap<LifecycleEventListener, DefaultLifecycleObserver>()

  // AndroidHost.activity throws while no Activity is attached. The core treats null as "no Activity".
  override val currentActivity: Activity?
    get() = runCatching { AndroidHost.activity }.getOrNull()

  override fun onActivityDetached() {
    val activity = AndroidHost.activity
    // By class, because a destroyed fragment has lost its tag.
    val hasPrompt = activity.supportFragmentManager.fragments.any { it is BiometricFragment }
    isPromptRecreated = hasPrompt && activity.isChangingConfigurations
  }

  // NitroActivity does not restore fragments, and an open prompt delivers its result through this one.
  override fun onActivityAttached(activity: FragmentActivity) {
    if (!isPromptRecreated) return
    isPromptRecreated = false
    val prompt = BiometricFragment.newInstance(true)
    activity.supportFragmentManager.beginTransaction().add(prompt, PROMPT_TAG).commitAllowingStateLoss()
  }

  override fun addLifecycleEventListener(listener: LifecycleEventListener) {
    val observer =
      object : DefaultLifecycleObserver {
        override fun onResume(owner: LifecycleOwner) = listener.onHostResume()
      }
    if (observers.putIfAbsent(listener, observer) != null) return
    mainThread.post { ProcessLifecycleOwner.get().lifecycle.addObserver(observer) }
  }

  override fun removeLifecycleEventListener(listener: LifecycleEventListener) {
    val observer = observers.remove(listener) ?: return
    mainThread.post { ProcessLifecycleOwner.get().lifecycle.removeObserver(observer) }
  }
}
