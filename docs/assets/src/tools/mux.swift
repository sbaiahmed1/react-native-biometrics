import AVFoundation
// mux <video.mp4> <audio> <out.mp4> [passthrough]: with `passthrough`, the audio must be AAC already.
let a = CommandLine.arguments
func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data("mux: \(message)\n".utf8))
  exit(1)
}
let video = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let audio = AVURLAsset(url: URL(fileURLWithPath: a[2]))
let mix = AVMutableComposition()
let range = CMTimeRange(start: .zero, duration: video.duration)
guard let picture = video.tracks(withMediaType: .video).first else { fail("no video track in \(a[1])") }
guard let sound = audio.tracks(withMediaType: .audio).first else { fail("no audio track in \(a[2])") }
let v = mix.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
let s = mix.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
do {
  try v.insertTimeRange(range, of: picture, at: .zero)
  try s.insertTimeRange(range, of: sound, at: .zero)
} catch {
  fail("could not join the two tracks: \(error.localizedDescription)")
}
// The export goes to a file of its own. It takes the place of the output only
// when it completed, so a failed run leaves the file that was there.
let out = URL(fileURLWithPath: a[3])
let part = out.deletingPathExtension().appendingPathExtension("part.mp4")
try? FileManager.default.removeItem(at: part)
let export = AVAssetExportSession(asset: mix, presetName: a.count > 4 ? AVAssetExportPresetPassthrough : AVAssetExportPresetHighestQuality)!
export.outputURL = part
export.outputFileType = .mp4
export.shouldOptimizeForNetworkUse = true
let done = DispatchSemaphore(value: 0)
export.exportAsynchronously { done.signal() }
done.wait()
guard export.status == .completed else {
  try? FileManager.default.removeItem(at: part)
  fail("the file was not written: \(String(describing: export.error))")
}
// replaceItemAt swaps the two files in one step, so a film that was there is
// never missing, also when the swap fails.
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
