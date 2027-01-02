internal import Foundation
internal import NitroModules

extension AnyJSON {
  /// The core resolves with dictionaries, arrays, strings and booleans, which JSONSerialization can all write.
  init(core value: Any) throws {
    self.init(data: try JSONSerialization.data(withJSONObject: value, options: .fragmentsAllowed))
  }

  /// Options for the core, which reads a missing key as "not set".
  var dictionary: NSDictionary {
    return (try? JSONSerialization.jsonObject(with: data)) as? NSDictionary ?? [:]
  }
}
