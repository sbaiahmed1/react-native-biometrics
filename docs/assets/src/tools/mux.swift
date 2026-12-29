import AVFoundation
// mux <video.mp4> <audio> <out.mp4> [passthrough]: with `passthrough`, the audio must be AAC already.

// The film is written to a file of its own, which a failed run removes.
var unfinished: URL?
func fail(_ message: String) -> Never {
  if let unfinished { try? FileManager.default.removeItem(at: unfinished) }
  FileHandle.standardError.write(Data("mux: \(message)\n".utf8))
  exit(1)
}
let a = CommandLine.arguments
guard a.count == 4 || (a.count == 5 && a[4] == "passthrough") else {
  fail("usage: mux <video.mp4> <audio> <out.mp4> [passthrough]")
}
let video = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let audio = AVURLAsset(url: URL(fileURLWithPath: a[2]))
let mix = AVMutableComposition()
let range = CMTimeRange(start: .zero, duration: video.duration)
guard let picture = video.tracks(withMediaType: .video).first else { fail("no video track in \(a[1])") }
guard let sound = audio.tracks(withMediaType: .audio).first else { fail("no audio track in \(a[2])") }
guard let v = mix.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
  let s = mix.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
else { fail("could not make the two tracks") }
do {
  try v.insertTimeRange(range, of: picture, at: .zero)
  try s.insertTimeRange(range, of: sound, at: .zero)
} catch {
  fail("could not join the two tracks: \(error.localizedDescription)")
}
let out = URL(fileURLWithPath: a[3])
let part = out.deletingPathExtension().appendingPathExtension("part.mp4")
try? FileManager.default.removeItem(at: part)
unfinished = part
let preset = a.count == 5 ? AVAssetExportPresetPassthrough : AVAssetExportPresetHighestQuality
guard let export = AVAssetExportSession(asset: mix, presetName: preset) else { fail("could not start the export") }
export.outputURL = part
export.outputFileType = .mp4
export.shouldOptimizeForNetworkUse = true
let done = DispatchSemaphore(value: 0)
export.exportAsynchronously { done.signal() }
done.wait()
guard export.status == .completed else { fail("the file was not written: \(String(describing: export.error))") }
// The finished file takes the place of the output only now. replaceItemAt
// swaps the two in one step, so a film that was there is never missing.
do {
  if FileManager.default.fileExists(atPath: out.path) {
    _ = try FileManager.default.replaceItemAt(out, withItemAt: part)
  } else {
    try FileManager.default.moveItem(at: part, to: out)
  }
} catch {
  fail("could not move the file to \(out.path): \(error.localizedDescription)")
}
print("muxed")
