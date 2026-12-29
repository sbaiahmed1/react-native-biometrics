import AVFoundation
import ImageIO
// encode <framesDir> <out.mp4> <fps> <count> [width height bitrate]

// The film is written to a file of its own, which a failed run removes.
var unfinished: URL?
func fail(_ message: String) -> Never {
  if let unfinished { try? FileManager.default.removeItem(at: unfinished) }
  FileHandle.standardError.write(Data("encode: \(message)\n".utf8))
  exit(1)
}
let a = CommandLine.arguments
guard a.count >= 5, a.count <= 8, let fps = Int32(a[3]), let count = Int(a[4]), fps > 0, count > 0 else {
  fail("usage: encode <framesDir> <out.mp4> <fps> <count> [width height bitrate]")
}
func load(_ i: Int) -> CGImage {
  let url = URL(fileURLWithPath: "\(a[1])/\(String(format: "%05d", i)).png")
  guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
    let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
  else { fail("could not read \(url.path)") }
  return image
}
// A number that is given has to be one: a typo must not become the default.
func number(_ at: Int, or fallback: Int) -> Int {
  guard a.count > at else { return fallback }
  guard let value = Int(a[at]), value > 0 else { fail("\(a[at]) is not a size or a bit rate") }
  return value
}
let first = load(0)
let w = number(5, or: first.width), h = number(6, or: first.height)
let bitrate = number(7, or: 9_000_000)
let out = URL(fileURLWithPath: a[2])
let part = out.deletingPathExtension().appendingPathExtension("part.mp4")
try? FileManager.default.removeItem(at: part)
unfinished = part
let writer: AVAssetWriter
do { writer = try AVAssetWriter(outputURL: part, fileType: .mp4) } catch {
  fail("could not create \(part.path): \(error.localizedDescription)")
}
let settings: [String: Any] = [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bitrate, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel],
]
// Settings the writer cannot take would stop the tool without a message.
guard writer.canApply(outputSettings: settings, forMediaType: .video) else {
  fail("an MP4 cannot be \(w)x\(h) at \(bitrate) bits a second")
}
let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB, kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
])
writer.add(input)
guard writer.startWriting() else { fail("could not start writing \(part.path): \(String(describing: writer.error))") }
writer.startSession(atSourceTime: .zero)
for i in 0..<count {
  // A writer that failed never becomes ready again, so check it while waiting.
  while !input.isReadyForMoreMediaData {
    guard writer.status == .writing else { fail("the writer stopped: \(String(describing: writer.error))") }
    usleep(2000)
  }
  var pb: CVPixelBuffer?
  guard let pool = adaptor.pixelBufferPool, CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pb) == kCVReturnSuccess,
    let buffer = pb
  else { fail("no picture buffer for frame \(i)") }
  // Without the lock and the address, the frame would be drawn nowhere and
  // the film would hold an empty picture.
  guard CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess,
    let base = CVPixelBufferGetBaseAddress(buffer)
  else { fail("could not open the picture buffer of frame \(i)") }
  guard let ctx = CGContext(data: base, width: w, height: h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue) else {
    fail("could not draw frame \(i) at \(w)x\(h)")
  }
  ctx.interpolationQuality = .high
  ctx.draw(load(i), in: CGRect(x: 0, y: 0, width: w, height: h))
  guard CVPixelBufferUnlockBaseAddress(buffer, []) == kCVReturnSuccess else {
    fail("could not close the picture buffer of frame \(i)")
  }
  guard adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(i), timescale: fps)) else {
    fail("frame \(i) was not written: \(String(describing: writer.error))")
  }
}
input.markAsFinished()
let sem = DispatchSemaphore(value: 0)
writer.finishWriting { sem.signal() }
sem.wait()
guard writer.status == .completed else { fail("the file was not written: \(String(describing: writer.error))") }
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
print("encoded \(count) frames \(w)x\(h)")
