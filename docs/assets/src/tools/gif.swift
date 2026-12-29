import AVFoundation
import ImageIO
import UniformTypeIdentifiers
// gif <in.mp4> <out.gif> <fps> <width> <start> <end> <cropTop 0-1> <cropBottom 0-1> [shift]

// The GIF is written to a file of its own, which a failed run removes.
var unfinished: URL?
func fail(_ message: String) -> Never {
  if let unfinished { try? FileManager.default.removeItem(at: unfinished) }
  FileHandle.standardError.write(Data("gif: \(message)\n".utf8))
  exit(1)
}
let a = CommandLine.arguments
guard a.count == 9 || a.count == 10, let fps = Double(a[3]), let width = Int(a[4]),
  let start = Double(a[5]), let end = Double(a[6]), let cropTop = Double(a[7]), let cropBottom = Double(a[8]),
  let shift = a.count == 10 ? Double(a[9]) : 0,
  fps.isFinite, start.isFinite, end.isFinite, shift.isFinite, cropTop.isFinite, cropBottom.isFinite,
  fps > 0, width > 0, width <= 16_384, start >= 0, end > start, cropTop >= 0, cropBottom >= 0,
  cropTop + cropBottom < 1, shift >= 0
else { fail("usage: gif <in.mp4> <out.gif> <fps> <width> <start> <end> <cropTop 0-1> <cropBottom 0-1> [shift]") }
// Above 50 frames a second a delay is under 2 hundredths of a second, which
// browsers play as 10. The GIF would then run several times too slowly.
guard fps <= 50 else { fail("\(fps) frames a second is too fast for a GIF: it takes up to 50") }
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
// The number of frames is checked as a decimal number first: one that is too
// large to be a whole number would stop the tool without a message.
let wanted = ((end - start) * fps).rounded(.down)
guard wanted >= 1, wanted <= 100_000 else {
  fail("\(start) s to \(end) s at \(fps) frames a second gives \(wanted) frames: a GIF takes 1 to 100000")
}
let count = Int(wanted)
let out = URL(fileURLWithPath: a[2])
let part = out.deletingPathExtension().appendingPathExtension("part.gif")
try? FileManager.default.removeItem(at: part)
unfinished = part
guard let dest = CGImageDestinationCreateWithURL(part as CFURL, UTType.gif.identifier as CFString, count, nil) else {
  fail("could not create \(part.path)")
}
CGImageDestinationSetProperties(dest, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
// A GIF stores each delay in hundredths of a second, and 1/12 of a second is
// not a whole number of them. Each frame gets the difference between two
// rounded times, which is 8 or 9 hundredths at 12 frames a second, so the loop
// lasts as long as the part of the film it is cut from.
func delay(_ i: Int) -> Double {
  ((Double(i + 1) * 100 / fps).rounded() - (Double(i) * 100 / fps).rounded()) / 100
}
for i in 0..<count {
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
  guard let ctx = CGContext(data: nil, width: width, height: outH, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else {
    fail("could not draw frame \(i) at \(width)x\(outH)")
  }
  ctx.interpolationQuality = .high
  ctx.draw(cropped, in: CGRect(x: 0, y: 0, width: width, height: outH))
  guard let image = ctx.makeImage() else { fail("could not draw frame \(i) at \(width)x\(outH)") }
  let frameProps = [kCGImagePropertyGIFDictionary: [
    kCGImagePropertyGIFDelayTime: delay(i), kCGImagePropertyGIFUnclampedDelayTime: delay(i),
  ]] as CFDictionary
  CGImageDestinationAddImage(dest, image, frameProps)
}
guard CGImageDestinationFinalize(dest) else { fail("could not write \(part.path)") }
// The finished file takes the place of the output only now. replaceItemAt
// swaps the two in one step, so a GIF that was there is never missing.
do {
  if FileManager.default.fileExists(atPath: out.path) {
    _ = try FileManager.default.replaceItemAt(out, withItemAt: part)
  } else {
    try FileManager.default.moveItem(at: part, to: out)
  }
} catch {
  fail("could not move the file to \(out.path): \(error.localizedDescription)")
}
print("wrote \(count) frames")
