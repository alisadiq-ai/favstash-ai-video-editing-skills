import Foundation
import Metal

// Stream RGBA8 rows. Compile the scene once for the whole shot.
enum Failure: Error {
  case noDevice, allocation
  case missingKernel(String)
  case dispatch
}
guard let gpu = MTLCreateSystemDefaultDevice(), let queue = gpu.makeCommandQueue() else {
  throw Failure.noDevice
}
let args = CommandLine.arguments
let source = try String(contentsOfFile: args[1], encoding: .utf8)
let width = Int(args[2])!
let height = Int(args[3])!
let fps = Float(args[4])!
let start = Int(args[5])!
let count = Int(args[6])!
let mode = Float(args[7])!
let library = try gpu.makeLibrary(source: source, options: nil)
guard let frame = gpu.makeBuffer(length: width * height * 4, options: .storageModeShared) else {
  throw Failure.allocation
}
let desc = MTLTextureDescriptor.texture2DDescriptor(
  pixelFormat: .r32Float, width: Int(args[10])!, height: Int(args[11])!, mipmapped: false)
desc.storageMode = .private
desc.usage = [.shaderRead, .shaderWrite]
guard let field = gpu.makeTexture(descriptor: desc) else { throw Failure.allocation }
func pass(_ name: String, _ w: Int, _ h: Int, _ n: Int, _ output: Bool) throws {
  guard let fn = library.makeFunction(name: name) else { throw Failure.missingKernel(name) }
  let pipeline = try gpu.makeComputePipelineState(function: fn)
  for i in 0..<n {
    try autoreleasepool {
      guard let job = queue.makeCommandBuffer(), let encoder = job.makeComputeCommandEncoder()
      else { throw Failure.dispatch }
      encoder.setComputePipelineState(pipeline)
      var resolution = SIMD4<Float>(Float(w), Float(h), Float(start + i) / fps, mode)
      encoder.setBytes(&resolution, length: 16, index: 0)
      encoder.setBuffer(frame, offset: 0, index: 1)
      encoder.setTexture(field, index: 0)
      encoder.dispatchThreads(
        MTLSize(width: w, height: h, depth: 1),
        threadsPerThreadgroup: MTLSize(width: 16, height: 8, depth: 1))
      encoder.endEncoding()
      job.commit()
      job.waitUntilCompleted()
      if let error = job.error { throw error }
      if output {
        FileHandle.standardOutput.write(
          Data(bytesNoCopy: frame.contents(), count: w * h * 4, deallocator: .none))
      }
    }
  }
}
if args[9] != "-" { try pass(args[9], field.width, field.height, 1, false) }
try pass(args[8], width, height, count, true)
