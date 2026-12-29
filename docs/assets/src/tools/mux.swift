import AVFoundation
// mux <video.mp4> <audio> <out.mp4> [passthrough]: with `passthrough`, the audio must be AAC already.
let a = CommandLine.arguments
let video = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let audio = AVURLAsset(url: URL(fileURLWithPath: a[2]))
let mix = AVMutableComposition()
let range = CMTimeRange(start: .zero, duration: video.duration)
let v = mix.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
try! v.insertTimeRange(range, of: video.tracks(withMediaType: .video)[0], at: .zero)
let s = mix.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
try! s.insertTimeRange(range, of: audio.tracks(withMediaType: .audio)[0], at: .zero)
try? FileManager.default.removeItem(atPath: a[3])
let export = AVAssetExportSession(asset: mix, presetName: a.count > 4 ? AVAssetExportPresetPassthrough : AVAssetExportPresetHighestQuality)!
export.outputURL = URL(fileURLWithPath: a[3])
export.outputFileType = .mp4
export.shouldOptimizeForNetworkUse = true
let done = DispatchSemaphore(value: 0)
export.exportAsynchronously { done.signal() }
done.wait()
print(export.status == .completed ? "muxed" : "failed \(String(describing: export.error))")
