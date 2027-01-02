package com.sbaiahmed1.reactnativebiometrics

import android.app.Activity
import com.facebook.react.bridge.ReactApplicationContext
import java.util.concurrent.ConcurrentHashMap
import com.facebook.react.bridge.Arguments as ReactArguments
import com.facebook.react.bridge.LifecycleEventListener as ReactLifecycleEventListener
import com.facebook.react.bridge.Promise as ReactPromise
import com.facebook.react.bridge.ReadableMap as ReactReadableMap
import com.facebook.react.bridge.WritableMap as ReactWritableMap

/** Runs the shared core on React Native. */
internal class ReactNativeHost(private val context: ReactApplicationContext) : BiometricHost {
  private val listeners = ConcurrentHashMap<LifecycleEventListener, ReactLifecycleEventListener>()

  override val currentActivity: Activity?
    get() = context.currentActivity

  override fun addLifecycleEventListener(listener: LifecycleEventListener) {
    val reactListener =
      object : ReactLifecycleEventListener {
        override fun onHostResume() = listener.onHostResume()

        override fun onHostPause() = listener.onHostPause()

        override fun onHostDestroy() = listener.onHostDestroy()
      }
    // Adding a listener twice has no effect, as in React Native.
    if (listeners.putIfAbsent(listener, reactListener) == null) context.addLifecycleEventListener(reactListener)
  }

  override fun removeLifecycleEventListener(listener: LifecycleEventListener) {
    listeners.remove(listener)?.let { context.removeLifecycleEventListener(it) }
  }
}

internal fun ReactPromise.toCore(): Promise {
  val promise = this
  return object : Promise {
    override fun resolve(value: Any?) =
      promise.resolve(
        when (value) {
          is ReadableMap -> value.toReact()
          is WritableArray -> ReactArguments.makeNativeArray(value.toArrayList())
          else -> value
        }
      )

    override fun reject(code: String, message: String?, throwable: Throwable?) = promise.reject(code, message, throwable)
  }
}

internal fun ReactReadableMap.toCore() = ReadableMap(toHashMap())

internal fun ReadableMap.toReact(): ReactWritableMap = ReactArguments.makeNativeMap(toHashMap())
