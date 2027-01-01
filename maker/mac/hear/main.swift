// Apple's own speech recognition, which came with macOS 26, for the app to run beside itself:
//   slop-hear status    prints "ready", or "supported" when Apple's model isn't on this Mac yet
//   slop-hear prepare   has macOS download that model
//   slop-hear listen    takes 16-bit samples, 16,000 a second, and prints the language,
//                       as {"language":"en"}, and then everything said so far, a JSON text a line
// It ends with 3 where there is no such recognition. Parts follow T3 Code's AppleSpeechEngine.swift (MIT).
import AVFoundation
import Foundation
import Speech

struct Failure: LocalizedError {
  let errorDescription: String?
  init(_ why: String) { errorDescription = why }
}

func say(_ line: String) { FileHandle.standardOutput.write(Data((line + "\n").utf8)) }

/// In the language the person uses their Mac in, or else English.
func bestTranscriber() async -> (SpeechTranscriber, Locale)? {
  guard SpeechTranscriber.isAvailable else { return nil }
  for language in Locale.preferredLanguages + ["en-US"] {
    if let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: language)) {
      return (SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults], attributeOptions: []), locale)
    }
  }
  return nil
}

func listen(_ transcriber: SpeechTranscriber) async throws {
  guard let spoken = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true),
    let wanted = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber], considering: spoken)
  else { throw Failure("No format for the sound.") }
  let converter = wanted == spoken ? nil : AVAudioConverter(from: spoken, to: wanted)
  converter?.primeMethod = .none
  let analyzer = SpeechAnalyzer(modules: [transcriber])
  let (sound, feed) = AsyncStream<AnalyzerInput>.makeStream()
  let writing = Task {
    var certain = ""
    for try await result in transcriber.results {
      let text = certain + String(result.text.characters)
      if result.isFinal { certain = text }
      say(String(decoding: try JSONEncoder().encode(text), as: UTF8.self))
    }
  }
  try await analyzer.start(inputSequence: sound)
  // Reading waits for the app, so it has a thread of its own.
  Thread.detachNewThread {
    var left = Data()
    while true {
      let piece = FileHandle.standardInput.availableData
      if piece.isEmpty { break }
      left.append(piece)
      let count = left.count / 2
      guard count > 0, let buffer = AVAudioPCMBuffer(pcmFormat: spoken, frameCapacity: AVAudioFrameCount(count)) else { continue }
      buffer.frameLength = AVAudioFrameCount(count)
      left.withUnsafeBytes { bytes in
        UnsafeMutableRawPointer(buffer.int16ChannelData![0]).copyMemory(from: bytes.baseAddress!, byteCount: count * 2)
      }
      left = Data(left.suffix(left.count - count * 2))
      guard let converter else {
        feed.yield(AnalyzerInput(buffer: buffer))
        continue
      }
      let size = AVAudioFrameCount((Double(count) * wanted.sampleRate / spoken.sampleRate).rounded(.up)) + 32
      guard let changed = AVAudioPCMBuffer(pcmFormat: wanted, frameCapacity: size) else { continue }
      var given = false
      converter.convert(to: changed, error: nil) { _, status in
        status.pointee = given ? .noDataNow : .haveData
        defer { given = true }
        return given ? nil : buffer
      }
      if changed.frameLength > 0 { feed.yield(AnalyzerInput(buffer: changed)) }
    }
    feed.finish()
  }
  try await analyzer.finalizeAndFinishThroughEndOfInput()
  try await writing.value
}

do {
  guard let (transcriber, locale) = await bestTranscriber() else { exit(3) }
  let status = await AssetInventory.status(forModules: [transcriber])
  if status == .unsupported { exit(3) }
  switch CommandLine.arguments.dropFirst().first {
  case "status":
    say(status == .installed ? "ready" : "supported")
  case "prepare":
    if status != .installed, let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
      try await request.downloadAndInstall()
    }
  case "listen":
    say("{\"language\":\"\(locale.language.languageCode?.identifier ?? "")\"}")
    try await listen(transcriber)
  default:
    throw Failure("Unknown command.")
  }
} catch {
  FileHandle.standardError.write(Data((error.localizedDescription + "\n").utf8))
  exit(1)
}
