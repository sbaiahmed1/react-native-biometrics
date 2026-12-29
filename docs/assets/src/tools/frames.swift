import AVFoundation
import ImageIO
import UniformTypeIdentifiers
// frames <in.mp4> <outdir> <fps> <width> <start> <end>
func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data("frames: \(message)\n".utf8))
  exit(1)
}
let a = CommandLine.arguments
guard a.count == 7, let fps = Double(a[3]), let width = Int(a[4]), let start = Double(a[5]), let end = Double(a[6]),
  fps.isFinite, start.isFinite, end.isFinite, fps > 0, width > 0, width <= 16_384, start >= 0, end > start
else { fail("usage: frames <in.mp4> <outdir> <fps> <width> <start> <end>") }
let gen = AVAssetImageGenerator(asset: AVURLAsset(url: URL(fileURLWithPath: a[1])))
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
// The number of frames is checked as a decimal number first: one that is too
// large to be a whole number would stop the tool without a message.
let wanted = ((end - start) * fps).rounded(.down)
guard wanted >= 1, wanted <= 1_000_000 else {
  fail("\(start) s to \(end) s at \(fps) frames a second gives \(wanted) frames: it takes 1 to 1000000")
}
let count = Int(wanted)
for i in 0..<count {
  let t = CMTime(seconds: start + Double(i) / fps, preferredTimescale: 600)
  // A missing frame would leave a hole in the film, so it stops the tool.
  let full: CGImage
  do { full = try gen.copyCGImage(at: t, actualTime: nil) } catch {
    fail("no frame \(i) at \(t.seconds) s: \(error.localizedDescription)")
  }
  let h = width * full.height / full.width
  guard let ctx = CGContext(data: nil, width: width, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else {
    fail("could not draw frame \(i) at \(width)x\(h)")
  }
  ctx.interpolationQuality = .high
  ctx.draw(full, in: CGRect(x: 0, y: 0, width: width, height: h))
  let url = URL(fileURLWithPath: "\(a[2])/\(String(format: "%04d", i)).jpg")
  guard let image = ctx.makeImage(),
    let d = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
  else { fail("could not create \(url.path)") }
  CGImageDestinationAddImage(d, image, [kCGImageDestinationLossyCompressionQuality: 0.9] as CFDictionary)
  guard CGImageDestinationFinalize(d) else { fail("could not write \(url.path)") }
}
print("frames", count)
