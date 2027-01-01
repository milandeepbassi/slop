// Apple's own speech recognition, which came with macOS 26, for the app to run beside itself:
//   slop-hear status    prints "ready", or "supported" when Apple's model isn't on this Mac yet
//   slop-hear prepare   has macOS download that model
//   slop-hear listen    takes 16-bit samples, 16,000 a second, and prints the language,
//                       as {"language":"en"}, and then everything said so far, a JSON text a line
// It ends with 3 where there is no such recognition. Macs in a data centre have none, so the tests there set
// SLOP_HEAR_DICTATION, and it goes through the same steps with the older recognition behind macOS's own dictation.
// Parts follow T3 Code's AppleSpeechEngine.swift (MIT).
import AVFoundation
import Foundation
import Speech

struct Failure: LocalizedError {
  let errorDescription: String?
  init(_ why: String) { errorDescription = why }
}

func say(_ line: String) { FileHandle.standardOutput.write(Data((line + "\n").utf8)) }

func complain(_ line: String) { FileHandle.standardError.write(Data((line + "\n").utf8)) }

struct Hearing {
  let module: any SpeechModule
  let locale: Locale
  /// Gives each result, and whether it is final, until there are no more.
  let follow: (@escaping (String, Bool) throws -> Void) async throws -> Void
}

/// In the language the person uses their Mac in, or else English.
func bestHearing() async -> Hearing? {
  let languages = (Locale.preferredLanguages + ["en-US"]).map { Locale(identifier: $0) }
  if ProcessInfo.processInfo.environment["SLOP_HEAR_DICTATION"] != nil {
    for language in languages {
      guard let locale = await DictationTranscriber.supportedLocale(equivalentTo: language) else { continue }
      let module = DictationTranscriber(locale: locale, preset: .progressiveLongDictation)
      return Hearing(module: module, locale: locale) { heard in
        for try await result in module.results { try heard(String(result.text.characters), result.isFinal) }
      }
    }
    complain("macOS's dictation knows none of these languages: \(languages.map(\.identifier))")
    return nil
  }
  guard SpeechTranscriber.isAvailable else {
    complain("This Mac can't run Apple's speech recognition.")
    return nil
  }
  for language in languages {
    guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: language) else { continue }
    let module = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults], attributeOptions: [])
    return Hearing(module: module, locale: locale) { heard in
      for try await result in module.results { try heard(String(result.text.characters), result.isFinal) }
    }
  }
  complain("Apple's speech recognition knows none of these languages: \(languages.map(\.identifier))")
  return nil
}

func listen(_ hearing: Hearing) async throws {
  guard let spoken = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true),
    let wanted = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [hearing.module], considering: spoken)
  else { throw Failure("No format for the sound.") }
  let converter = wanted == spoken ? nil : AVAudioConverter(from: spoken, to: wanted)
  converter?.primeMethod = .none
  let analyzer = SpeechAnalyzer(modules: [hearing.module])
  let (sound, feed) = AsyncStream<AnalyzerInput>.makeStream()
  let writing = Task {
    var certain = ""
    try await hearing.follow { words, final in
      let text = certain + words
      if final { certain = text }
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
  guard let hearing = await bestHearing() else { exit(3) }
  let status = await AssetInventory.status(forModules: [hearing.module])
  if status == .unsupported {
    complain("macOS has no model for \(hearing.locale.identifier).")
    exit(3)
  }
  switch CommandLine.arguments.dropFirst().first {
  case "status":
    say(status == .installed ? "ready" : "supported")
  case "prepare":
    if status != .installed, let request = try await AssetInventory.assetInstallationRequest(supporting: [hearing.module]) {
      try await request.downloadAndInstall()
    }
  case "listen":
    say("{\"language\":\"\(hearing.locale.language.languageCode?.identifier ?? "")\"}")
    try await listen(hearing)
  default:
    throw Failure("Unknown command.")
  }
} catch {
  complain(error.localizedDescription)
  exit(1)
}
