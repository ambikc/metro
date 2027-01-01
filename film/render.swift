import AppKit
import AVFoundation

let args = CommandLine.arguments
let tmp = args[1], out = args[2]
func url(_ path: String) -> URL { URL(fileURLWithPath: path) }
let space = CGColorSpace(name:CGColorSpace.sRGB)!
let bitmap = CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
func encode(_ h:Int,_ name:String) throws {
    let file = url(tmp+"/"+name+".mp4")
    let writer = try AVAssetWriter(outputURL:file,fileType:.mp4)
    let input = AVAssetWriterInput(mediaType:.video,outputSettings:[
        AVVideoCodecKey:AVVideoCodecType.h264, AVVideoWidthKey:1080, AVVideoHeightKey:h,
        AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:8000000,AVVideoMaxKeyFrameIntervalKey:60]
    ])
    let adapter = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:input,sourcePixelBufferAttributes:[
        kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String:1080,kCVPixelBufferHeightKey as String:h
    ])
    writer.add(input)
    guard writer.startWriting() else {throw writer.error!}
    writer.startSession(atSourceTime:.zero)
    for frame in 0..<720 {
        while !input.isReadyForMoreMediaData {
            if let error = writer.error { throw error }
            Thread.sleep(forTimeInterval:0.002)
        }
        try autoreleasepool {
            var buffer:CVPixelBuffer?
            guard CVPixelBufferPoolCreatePixelBuffer(nil,adapter.pixelBufferPool!,&buffer)==0, let buf = buffer else {throw CocoaError(.fileWriteUnknown)}
            CVPixelBufferLockBaseAddress(buf,[])
            let c = CGContext(data:CVPixelBufferGetBaseAddress(buf),width:1080,height:h,bitsPerComponent:8,bytesPerRow:CVPixelBufferGetBytesPerRow(buf),space:space,bitmapInfo:bitmap)!
            let path = url(tmp+"/\(name)-\(frame).jpg")
            guard let provider = CGDataProvider(url:path as CFURL),
                  let image = CGImage(jpegDataProviderSource:provider,decode:nil,shouldInterpolate:false,intent:.defaultIntent),
                  image.width==1080, image.height==h else {throw CocoaError(.fileReadCorruptFile)}
            c.draw(image,in:CGRect(x:0,y:0,width:1080,height:h))
            c.flush()
            CVPixelBufferUnlockBaseAddress(buf,[])
            if !adapter.append(buf,withPresentationTime:CMTime(value:Int64(frame),timescale:30)) { throw writer.error ?? CocoaError(.fileWriteUnknown) }
        }
    }
    input.markAsFinished()
    let done = DispatchSemaphore(value:0)
    writer.finishWriting {done.signal()}
    done.wait()
    if let error = writer.error {throw error}
    var final = file
    if !args[4].isEmpty {
        let composition = AVMutableComposition()
        let sound = AVURLAsset(url:url(args[4]))
        let video = AVURLAsset(url:file)
        try composition.insertTimeRange(CMTimeRange(start:.zero,duration:video.duration),of:video,at:.zero)
        guard let source = sound.tracks(withMediaType:.audio).first else {throw CocoaError(.fileReadCorruptFile)}
        let track = composition.addMutableTrack(withMediaType:.audio,preferredTrackID:kCMPersistentTrackID_Invalid)!
        try track.insertTimeRange(CMTimeRange(start:.zero,duration:min(sound.duration,video.duration)),of:source,at:.zero)
        let session = AVAssetExportSession(asset:composition,presetName:AVAssetExportPresetHighestQuality)!
        final = url(tmp+"/audio-"+name+".mp4")
        session.outputFileType = .mp4
        session.outputURL = final
        session.exportAsynchronously {done.signal()}
        done.wait()
        if let error = session.error {throw error}
    }
    let asset = AVURLAsset(url:final)
    let video = asset.tracks(withMediaType:.video).first!
    precondition(video.naturalSize == CGSize(width:1080,height:h) && abs(video.nominalFrameRate-30) < 0.001)
    precondition(abs(asset.duration.seconds-24)<0.04)
    precondition(args[4].isEmpty || !asset.tracks(withMediaType:.audio).isEmpty)
    let reader = try AVAssetReader(asset:asset)
    let output = AVAssetReaderTrackOutput(track:video,outputSettings:[kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA])
    reader.add(output)
    reader.startReading()
    var frames = 0
    while let sample = output.copyNextSampleBuffer() {
        precondition(CMSampleBufferGetImageBuffer(sample) != nil)
        frames += 1
    }
    precondition(reader.status == .completed && frames == 720)
    print(name,h,frames,asset.duration.seconds,video.nominalFrameRate)
    try Data(contentsOf:final).write(to:url(out+"/"+name+".mp4"),options:.atomic)
}
try encode(1920,"portrait")
try encode(1350,"x")
