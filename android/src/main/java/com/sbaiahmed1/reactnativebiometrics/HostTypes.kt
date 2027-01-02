package com.sbaiahmed1.reactnativebiometrics

import android.app.Activity

// Framework types of the shared core, which both packages compile. Must not import com.facebook.react.

interface BiometricHost {
  val currentActivity: Activity?

  fun addLifecycleEventListener(listener: LifecycleEventListener)

  fun removeLifecycleEventListener(listener: LifecycleEventListener)
}

interface LifecycleEventListener {
  fun onHostResume()

  fun onHostPause()

  fun onHostDestroy()
}

interface Promise {
  fun resolve(value: Any?)

  fun reject(code: String, message: String?, throwable: Throwable?)
}

open class ReadableMap(protected val values: MutableMap<String, Any?> = LinkedHashMap()) {
  fun hasKey(name: String) = values.containsKey(name)

  fun isNull(name: String) = values[name] == null

  fun getString(name: String) = values[name] as String?

  fun getBoolean(name: String) = values[name] as Boolean

  fun getMap(name: String) = values[name] as ReadableMap?

  /** Plain Kotlin maps and lists, all the way down. */
  fun toHashMap(): HashMap<String, Any?> =
    HashMap(
      values.mapValues { (_, value) ->
        when (value) {
          is ReadableMap -> value.toHashMap()
          is WritableArray -> value.toArrayList()
          else -> value
        }
      }
    )
}

class WritableMap : ReadableMap() {
  fun putString(key: String, value: String?) {
    values[key] = value
  }

  fun putBoolean(key: String, value: Boolean) {
    values[key] = value
  }

  fun putInt(key: String, value: Int) {
    values[key] = value
  }

  fun putLong(key: String, value: Long) {
    values[key] = value
  }

  fun putDouble(key: String, value: Double) {
    values[key] = value
  }

  fun putMap(key: String, value: ReadableMap?) {
    values[key] = value
  }

  fun putArray(key: String, value: WritableArray?) {
    values[key] = value
  }
}

class WritableArray {
  private val items = ArrayList<Any?>()

  fun size() = items.size

  fun pushString(value: String?) {
    items.add(value)
  }

  fun pushMap(value: ReadableMap?) {
    items.add(value)
  }

  fun toArrayList(): ArrayList<Any?> = ArrayList(items.map { if (it is ReadableMap) it.toHashMap() else it })
}

object Arguments {
  fun createMap() = WritableMap()

  fun createArray() = WritableArray()
}
