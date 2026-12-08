import AppKit
import Foundation
import PDFKit
import Vision

let renderScale: CGFloat = 2.5
let columnSplit: CGFloat = 0.5
let language = "es-ES"
let usage = "usage: ocr <file.pdf> <first page> <last page> [1|2 columns]"

let args = CommandLine.arguments
guard args.count >= 4, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])),
  let first = Int(args[2]), let requestedLast = Int(args[3])
else {
  FileHandle.standardError.write(Data((usage + "\n").utf8))
  exit(1)
}
let twoColumns = args.count > 4 && args[4] == "2"
let last = min(requestedLast, doc.pageCount)

func render(_ page: PDFPage) -> CGImage {
  let box = page.bounds(for: .mediaBox)
  let width = Int(box.width * renderScale)
  let height = Int(box.height * renderScale)
  let ctx = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.setFillColor(.white)
  ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
  ctx.scaleBy(x: renderScale, y: renderScale)
  page.draw(with: .mediaBox, to: ctx)
  return ctx.makeImage()!
}

func column(_ observation: VNRecognizedTextObservation) -> Int {
  twoColumns && observation.boundingBox.midX >= columnSplit ? 1 : 0
}

for index in (first - 1)..<last {
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.recognitionLanguages = [language]
  request.usesLanguageCorrection = true
  try VNImageRequestHandler(cgImage: render(doc.page(at: index)!)).perform([request])
  let lines = (request.results ?? []).sorted {
    column($0) != column($1) ? column($0) < column($1) : $0.boundingBox.maxY > $1.boundingBox.maxY
  }
  print("=== PAGE \(index + 1)")
  for line in lines { print(line.topCandidates(1)[0].string) }
}
