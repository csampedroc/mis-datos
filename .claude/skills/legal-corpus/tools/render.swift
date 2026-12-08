import AppKit
import Foundation
import PDFKit

let defaultScale = 2.0
let usage = "usage: render <file.pdf> <page> <out.png> [scale]"

let args = CommandLine.arguments
guard args.count >= 4, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])),
  let number = Int(args[2]), let page = doc.page(at: number - 1)
else {
  FileHandle.standardError.write(Data((usage + "\n").utf8))
  exit(1)
}
let scale = CGFloat(args.count > 4 ? Double(args[4]) ?? defaultScale : defaultScale)
let box = page.bounds(for: .mediaBox)
let width = Int(box.width * scale)
let height = Int(box.height * scale)
let ctx = CGContext(
  data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.setFillColor(.white)
ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
ctx.scaleBy(x: scale, y: scale)
page.draw(with: .mediaBox, to: ctx)
let png = NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!
try png.write(to: URL(fileURLWithPath: args[3]))
