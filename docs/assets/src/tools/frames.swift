import AVFoundation
import ImageIO
import UniformTypeIdentifiers
// frames <in.mp4> <outdir> <fps> <width> <start> <end>
let a = CommandLine.arguments
let fps = Double(a[3])!, width = Int(a[4])!, start = Double(a[5])!, end = Double(a[6])!
func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data("frames: \(message)\n".utf8))
  exit(1)
}
let gen = AVAssetImageGenerator(asset: AVURLAsset(url: URL(fileURLWithPath: a[1])))
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
let count = Int((end - start) * fps)
for i in 0..<count {
  let t = CMTime(seconds: start + Double(i) / fps, preferredTimescale: 600)
  // A missing frame would leave a hole in the film, so it stops the tool.
  let full: CGImage
  do { full = try gen.copyCGImage(at: t, actualTime: nil) } catch {
    fail("no frame \(i) at \(t.seconds) s: \(error.localizedDescription)")
  }
  let h = width * full.height / full.width
  let ctx = CGContext(data: nil, width: width, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.interpolationQuality = .high
  ctx.draw(full, in: CGRect(x: 0, y: 0, width: width, height: h))
  let url = URL(fileURLWithPath: "\(a[2])/\(String(format: "%04d", i)).jpg")
  let d = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(d, ctx.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.9] as CFDictionary)
  guard CGImageDestinationFinalize(d) else { fail("could not write \(url.path)") }
}
print("frames", count)
