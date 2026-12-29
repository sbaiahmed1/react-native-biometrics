import AVFoundation
import ImageIO
import UniformTypeIdentifiers

// Usage: gif <in.mp4> <out.gif> <fps> <width> <start> <end> <cropTop 0-1> <cropBottom 0-1>
let a = CommandLine.arguments
let fps = Double(a[3])!, width = Int(a[4])!
let start = Double(a[5])!, end = Double(a[6])!
let cropTop = Double(a[7])!, cropBottom = Double(a[8])!
func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data("gif: \(message)\n".utf8))
  exit(1)
}
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
let count = Int((end - start) * fps)
guard let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[2]) as CFURL, UTType.gif.identifier as CFString, count, nil) else {
  fail("could not create \(a[2])")
}
CGImageDestinationSetProperties(dest, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
let frameProps = [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFDelayTime: 1.0 / fps]] as CFDictionary
var written = 0
for i in 0..<count {
  let shift = a.count > 9 ? Double(a[9])! : 0
  let t = CMTime(seconds: start + (Double(i) / fps + shift).truncatingRemainder(dividingBy: end - start), preferredTimescale: 600)
  // A skipped frame would shorten the GIF, so a frame that fails stops the tool.
  let full: CGImage
  do { full = try gen.copyCGImage(at: t, actualTime: nil) } catch {
    fail("no frame \(i) at \(t.seconds) s: \(error.localizedDescription)")
  }
  let y = Int(Double(full.height) * cropTop)
  let h = Int(Double(full.height) * (1 - cropTop - cropBottom))
  guard let cropped = full.cropping(to: CGRect(x: 0, y: y, width: full.width, height: h)) else {
    fail("could not crop frame \(i)")
  }
  let outH = width * h / full.width
  let ctx = CGContext(data: nil, width: width, height: outH, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.interpolationQuality = .high
  ctx.draw(cropped, in: CGRect(x: 0, y: 0, width: width, height: outH))
  CGImageDestinationAddImage(dest, ctx.makeImage()!, frameProps)
  written += 1
}
guard CGImageDestinationFinalize(dest) else { fail("could not write \(a[2])") }
print("wrote \(written) frames")
