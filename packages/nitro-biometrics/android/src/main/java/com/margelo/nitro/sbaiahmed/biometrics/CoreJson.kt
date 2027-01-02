package com.margelo.nitro.sbaiahmed.biometrics

import com.margelo.nitro.core.AnyJSON
import com.sbaiahmed1.reactnativebiometrics.ReadableMap
import com.sbaiahmed1.reactnativebiometrics.WritableArray
import org.json.JSONArray
import org.json.JSONObject

/** The JSON of a value the core resolved with. */
internal fun toAnyJSON(value: Any) =
  AnyJSON(
    when (value) {
      is ReadableMap -> JSONObject(value.toHashMap()).toString()
      is WritableArray -> JSONArray(value.toArrayList()).toString()
      is String -> JSONObject.quote(value)
      is Boolean -> value.toString()
      else -> throw IllegalArgumentException("The core resolved with a ${value.javaClass.name}. Teach toAnyJSON about it.")
    }
  )

internal fun AnyJSON.toReadableMap(): ReadableMap {
  val json = JSONObject(stringRepresentation)
  val values = LinkedHashMap<String, Any?>()
  for (key in json.keys()) values[key] = if (json.isNull(key)) null else json.get(key)
  return ReadableMap(values)
}
