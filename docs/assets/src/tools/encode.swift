import AVFoundation
import ImageIO
// encode <framesDir> <out.mp4> <fps> <count> [width height bitrate]
let a = CommandLine.arguments
let fps = Int32(a[3])!, count = Int(a[4])!
func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data("encode: \(message)\n".utf8))
  exit(1)
}
func load(_ i: Int) -> CGImage {
  let url = URL(fileURLWithPath: "\(a[1])/\(String(format: "%05d", i)).png")
  return CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(url as CFURL, nil)!, 0, nil)!
}
let first = load(0)
let w = a.count > 5 ? Int(a[5])! : first.width, h = a.count > 6 ? Int(a[6])! : first.height
let bitrate = a.count > 7 ? Int(a[7])! : 9_000_000
try? FileManager.default.removeItem(atPath: a[2])
let writer = try! AVAssetWriter(outputURL: URL(fileURLWithPath: a[2]), fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bitrate, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel],
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB, kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
])
writer.add(input)
guard writer.startWriting() else { fail("could not start writing \(a[2]): \(String(describing: writer.error))") }
writer.startSession(atSourceTime: .zero)
for i in 0..<count {
  // A writer that failed never becomes ready again, so check it while waiting.
  while !input.isReadyForMoreMediaData {
    guard writer.status == .writing else { fail("the writer stopped: \(String(describing: writer.error))") }
    usleep(2000)
  }
  var pb: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &pb)
  CVPixelBufferLockBaseAddress(pb!, [])
  let ctx = CGContext(data: CVPixelBufferGetBaseAddress(pb!), width: w, height: h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(pb!), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
  ctx.interpolationQuality = .high
  ctx.draw(load(i), in: CGRect(x: 0, y: 0, width: w, height: h))
  CVPixelBufferUnlockBaseAddress(pb!, [])
  guard adaptor.append(pb!, withPresentationTime: CMTime(value: CMTimeValue(i), timescale: fps)) else {
    fail("frame \(i) was not written: \(String(describing: writer.error))")
  }
}
input.markAsFinished()
let sem = DispatchSemaphore(value: 0)
writer.finishWriting { sem.signal() }
sem.wait()
guard writer.status == .completed else { fail("the file was not written: \(String(describing: writer.error))") }
print("encoded \(count) frames \(w)x\(h)")
