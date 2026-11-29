// Reproducible studio-quality BGM synthesizer for 《推倒一幅画》
// Track: "月下画室 (Moonlight Studio)" — 30 bars, 4/4, 75 BPM, G Major / E Minor (96.000s seamless loop)
// Unhurried felt upright piano, warm Rhodes/pad breaths, sparse kalimba & nocturnal celesta accents.
// Harmonically locked to the game's G-major pentatonic domino cascades (G4 = 392 Hz).
//
// Compile & render:
//   g++ -O3 -std=c++17 tools/compose-bgm.cpp -o /tmp/compose_bgm && /tmp/compose_bgm /tmp/bgm_moonlight.wav
//   ffmpeg -y -i /tmp/bgm_moonlight.wav -c:a libmp3lame -b:a 56k -ar 44100 minigame/assets/bgm_moonlight_studio.mp3

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <random>
#include <string>
#include <vector>

static constexpr int SR = 44100;
static constexpr double PI = 3.14159265358979323846;
static constexpr double BPM = 75.0;
static constexpr double BEAT_SEC = 60.0 / BPM;         // 0.800 s per quarter note
static constexpr double BAR_SEC = BEAT_SEC * 4.0;      // 3.200 s per 4/4 bar
static constexpr int NUM_BARS = 30;
static constexpr double LOOP_SEC = BAR_SEC * NUM_BARS; // Exact 96.000 s
static constexpr int LOOP_SAMPLES = static_cast<int>(LOOP_SEC * SR + 0.5);

inline double midiToFreq(double midi) {
  return 440.0 * std::pow(2.0, (midi - 69.0) / 12.0);
}

inline void addWrap(std::vector<double>& L, std::vector<double>& R, int idx, double l, double r) {
  int pos = idx % LOOP_SAMPLES;
  if (pos < 0) pos += LOOP_SAMPLES;
  L[pos] += l;
  R[pos] += r;
}

inline void panGains(double pan, double& gl, double& gr) {
  double clamped = std::max(-1.0, std::min(1.0, pan));
  double a = (clamped + 1.0) * 0.25 * PI;
  gl = std::cos(a);
  gr = std::sin(a);
}

// 1) Intimate Felt Upright Piano — warm velvety damped hammers, natural stereo keyboard spread
void renderFeltPiano(std::vector<double>& L, std::vector<double>& R,
                     double startBeat, double midi, double vel, double durBeats) {
  double startSec = startBeat * BEAT_SEC;
  double durSec = durBeats * BEAT_SEC;
  double f = midiToFreq(midi);
  // Subtle realistic stereo width: bass slightly left, treble slightly right
  double pan = std::max(-0.42, std::min(0.42, (midi - 64.0) * 0.016));
  double gl, gr;
  panGains(pan, gl, gr);

  int start = static_cast<int>(startSec * SR);
  double releaseSec = 1.9 + std::max(0.0, (72.0 - midi) * 0.04);
  int total = static_cast<int>(std::min(durSec + releaseSec, 7.5) * SR);
  std::mt19937 rng(static_cast<uint32_t>(start * 17 + static_cast<int>(midi * 31)));
  std::uniform_real_distribution<double> uni(-1.0, 1.0);

  // Subtle realistic piano string inharmonicity + warm unison detune pair
  double B = 0.00018 * std::pow(2.0, (midi - 60.0) / 18.0);
  double w1a = 2.0 * PI * f / SR;
  double w1b = 2.0 * PI * (f * 1.0007) / SR; // warm unison second string
  double w2 = 2.0 * PI * (f * 2.0 * std::sqrt(1.0 + 4.0 * B)) / SR;
  double w3 = 2.0 * PI * (f * 3.0 * std::sqrt(1.0 + 9.0 * B)) / SR;
  double w4 = 2.0 * PI * (f * 4.0 * std::sqrt(1.0 + 16.0 * B)) / SR;
  double p1a = 0.0, p1b = 0.4, p2 = 0.0, p3 = 0.0, p4 = 0.0;

  double decayBase = 0.52 + std::max(0.0, (midi - 52.0) * 0.017);
  double lp = 0.0;

  for (int i = 0; i < total; i++) {
    double t = static_cast<double>(i) / SR;
    // Soft felt hammer attack (12ms)
    double atk = (t < 0.012) ? (0.5 - 0.5 * std::cos(PI * t / 0.012)) : 1.0;
    // Soft pedal-like release after durSec
    double rel = (t > durSec) ? std::exp(-(t - durSec) * 2.1) : 1.0;

    double e1 = std::exp(-t * decayBase);
    double e2 = std::exp(-t * (decayBase * 2.1));
    double e3 = std::exp(-t * (decayBase * 3.8));
    double e4 = std::exp(-t * (decayBase * 6.5));

    // Whisper-soft felt thump transient on hammer strike (very mellow)
    double thump = 0.0;
    if (t < 0.028) {
      lp = lp * 0.88 + uni(rng) * 0.12;
      thump = lp * std::exp(-t * 140.0) * 0.085;
    }

    // Felt damping suppresses harsh high partials naturally
    double warmBright = std::max(0.25, std::min(1.0, (88.0 - midi) / 32.0));
    double sig = ((std::sin(p1a) * 0.56 + std::sin(p1b) * 0.24) * e1
                + std::sin(p2) * 0.15 * warmBright * e2
                + std::sin(p3) * 0.045 * warmBright * e3
                + std::sin(p4) * 0.018 * warmBright * e4
                + thump) * atk * rel * vel;

    p1a += w1a; p1b += w1b; p2 += w2; p3 += w3; p4 += w4;
    addWrap(L, R, start + i, sig * gl, sig * gr);
  }
}

// 2) Warm Rhodes / Airy Ambient Pad — slow breathing chord cushion with zero harshness
void renderWarmPad(std::vector<double>& L, std::vector<double>& R,
                   double startBeat, double midi, double vel, double durBeats, double pan) {
  double startSec = startBeat * BEAT_SEC;
  double durSec = durBeats * BEAT_SEC;
  double f = midiToFreq(midi);
  double gl, gr;
  panGains(pan, gl, gr);

  int start = static_cast<int>(startSec * SR);
  double tail = 2.4;
  int total = static_cast<int>((durSec + tail) * SR);

  double p1 = 0.0, p2 = 0.9, p3 = 0.0;
  double w1 = 2.0 * PI * (f * 0.9992) / SR;
  double w2 = 2.0 * PI * (f * 1.0008) / SR;
  double w3 = 2.0 * PI * (f * 2.0) / SR;
  double atkSec = std::min(1.1, durSec * 0.35);

  for (int i = 0; i < total; i++) {
    double t = static_cast<double>(i) / SR;
    double atk = (t < atkSec) ? (0.5 - 0.5 * std::cos(PI * t / atkSec)) : 1.0;
    double rel = (t > durSec) ? std::exp(-(t - durSec) * 1.35) : 1.0;
    // Ultra-slow gentle breathing vibrato/tremolo
    double breath = 0.92 + 0.08 * std::sin(2.0 * PI * 0.35 * t);
    double sig = (0.46 * std::sin(p1) + 0.46 * std::sin(p2) + 0.08 * std::sin(p3))
                 * atk * rel * breath * vel;
    p1 += w1; p2 += w2; p3 += w3;
    addWrap(L, R, start + i, sig * gl, sig * gr);
  }
}

// 3) Warm Wooden Kalimba / Soft Nylon Pluck — airy organic answering motif
void renderKalimbaNote(std::vector<double>& L, std::vector<double>& R,
                       double startBeat, double midi, double vel, double pan) {
  double startSec = startBeat * BEAT_SEC;
  double f = midiToFreq(midi);
  double gl, gr;
  panGains(pan, gl, gr);

  int start = static_cast<int>(startSec * SR);
  int total = static_cast<int>(2.4 * SR);

  double p1 = 0.0, p2 = 0.0, p3 = 0.0;
  double w1 = 2.0 * PI * f / SR;
  double w2 = 2.0 * PI * (f * 2.002) / SR;
  double w3 = 2.0 * PI * (f * 3.96) / SR;

  for (int i = 0; i < total; i++) {
    double t = static_cast<double>(i) / SR;
    double atk = (t < 0.005) ? (0.5 - 0.5 * std::cos(PI * t / 0.005)) : 1.0;
    double e1 = std::exp(-t * 1.95);
    double e2 = std::exp(-t * 5.2);
    double e3 = std::exp(-t * 15.0);
    double sig = (std::sin(p1) * 0.78 * e1 + std::sin(p2) * 0.16 * e2 + std::sin(p3) * 0.06 * e3)
                 * atk * vel;
    p1 += w1; p2 += w2; p3 += w3;
    addWrap(L, R, start + i, sig * gl, sig * gr);
  }
}

// 4) Sparse Midnight Celesta Dewdrop — crystalline starlight accent used sparingly in bridge
void renderCelestaDrop(std::vector<double>& L, std::vector<double>& R,
                       double startBeat, double midi, double vel, double pan) {
  double startSec = startBeat * BEAT_SEC;
  double f = midiToFreq(midi);
  double gl, gr;
  panGains(pan, gl, gr);

  int start = static_cast<int>(startSec * SR);
  int total = static_cast<int>(3.4 * SR);

  double p1 = 0.0, p2 = 0.0, p3 = 0.0;
  double w1 = 2.0 * PI * f / SR;
  double w2 = 2.0 * PI * (f * 2.001) / SR;
  double w3 = 2.0 * PI * (f * 3.004) / SR;

  for (int i = 0; i < total; i++) {
    double t = static_cast<double>(i) / SR;
    double atk = (t < 0.006) ? (t / 0.006) : 1.0;
    double shimmer = 1.0 + 0.03 * std::sin(2.0 * PI * 3.8 * t);
    double sig = (std::sin(p1) * 0.78 * std::exp(-t * 1.25) * shimmer
                + std::sin(p2) * 0.16 * std::exp(-t * 2.9)
                + std::sin(p3) * 0.04 * std::exp(-t * 6.5)) * atk * vel;
    p1 += w1; p2 += w2; p3 += w3;
    addWrap(L, R, start + i, sig * gl, sig * gr);
  }
}

// Play a gently rolled felt piano chord (human micro-arpeggiation 22ms apart)
void renderRolledChord(std::vector<double>& L, std::vector<double>& R,
                       double startBeat, const std::vector<int>& notes, double vel, double durBeats) {
  for (size_t i = 0; i < notes.size(); i++) {
    double offsetBeats = i * 0.035; // gentle ~28ms roll
    double v = vel * (i == 0 ? 1.04 : (0.86 - 0.03 * i));
    renderFeltPiano(L, R, startBeat + offsetBeats, notes[i], v, durBeats - offsetBeats);
  }
}

// Circular warm studio room reverb (zero seam click at loop wraparound!)
void applyWarmRoomReverb(std::vector<double>& L, std::vector<double>& R, double wetMix) {
  const int combDelaysL[4] = {1553, 1913, 2267, 2659};
  const int combDelaysR[4] = {1601, 1979, 2333, 2713};
  const double combGain[4] = {0.72, 0.69, 0.66, 0.63};
  const double damp = 0.42; // mellow low-pass inside room reflections

  std::vector<double> revL(LOOP_SAMPLES, 0.0);
  std::vector<double> revR(LOOP_SAMPLES, 0.0);

  auto runCombBank = [&](const std::vector<double>& in, std::vector<double>& out, const int delays[4]) {
    for (int c = 0; c < 4; c++) {
      int d = delays[c];
      std::vector<double> buf(d, 0.0);
      double filt = 0.0;
      int ptr = 0;
      // 2 passes: pass 0 warms the circular state so pass 1 wraps seamlessly into sample 0!
      for (int pass = 0; pass < 2; pass++) {
        for (int i = 0; i < LOOP_SAMPLES; i++) {
          double y = buf[ptr];
          filt = y * (1.0 - damp) + filt * damp;
          buf[ptr] = in[i] + filt * combGain[c];
          if (pass == 1) out[i] += y * 0.25;
          if (++ptr >= d) ptr = 0;
        }
      }
    }
  };

  runCombBank(L, revL, combDelaysL);
  runCombBank(R, revR, combDelaysR);

  // Gentle stereo cross-feed & low-pass softening on wet bus
  double lpL = 0.0, lpR = 0.0;
  for (int i = 0; i < LOOP_SAMPLES; i++) {
    lpL = lpL * 0.62 + revL[i] * 0.38;
    lpR = lpR * 0.62 + revR[i] * 0.38;
    double wL = lpL * 0.78 + lpR * 0.22;
    double wR = lpR * 0.78 + lpL * 0.22;
    L[i] = L[i] * (1.0 - wetMix * 0.35) + wL * wetMix;
    R[i] = R[i] * (1.0 - wetMix * 0.35) + wR * wetMix;
  }
}

void writeWav16(const std::string& path, const std::vector<double>& L, const std::vector<double>& R) {
  double peak = 1e-6;
  for (int i = 0; i < LOOP_SAMPLES; i++) {
    peak = std::max(peak, std::max(std::abs(L[i]), std::abs(R[i])));
  }
  double norm = 0.76 / peak; // warm comfortable headroom

  std::ofstream out(path, std::ios::binary);
  uint32_t dataSize = LOOP_SAMPLES * 4;
  uint32_t riffSize = 36 + dataSize;
  auto w32 = [&](uint32_t v) { out.write(reinterpret_cast<const char*>(&v), 4); };
  auto w16 = [&](uint16_t v) { out.write(reinterpret_cast<const char*>(&v), 2); };

  out.write("RIFF", 4); w32(riffSize); out.write("WAVE", 4);
  out.write("fmt ", 4); w32(16); w16(1); w16(2); w32(SR); w32(SR * 4); w16(4); w16(16);
  out.write("data", 4); w32(dataSize);

  for (int i = 0; i < LOOP_SAMPLES; i++) {
    // Gentle soft-clip warmth
    auto toI16 = [&](double x) -> int16_t {
      double s = std::tanh(x * norm * 1.05) / std::tanh(1.05);
      int v = static_cast<int>(std::round(s * 32760.0));
      return static_cast<int16_t>(std::max(-32767, std::min(32767, v)));
    };
    int16_t sl = toI16(L[i]);
    int16_t sr = toI16(R[i]);
    out.write(reinterpret_cast<const char*>(&sl), 2);
    out.write(reinterpret_cast<const char*>(&sr), 2);
  }
}

int main(int argc, char** argv) {
  std::string outPath = argc > 1 ? argv[1] : "/tmp/bgm_moonlight.wav";
  std::vector<double> L(LOOP_SAMPLES, 0.0), R(LOOP_SAMPLES, 0.0);

  // MIDI helpers (G Major: G=55/67/79, A=57/69/81, B=59/71/83, C=60/72/84, D=62/74/86, E=64/76/88, F#=66/78/90)
  struct BarChord {
    std::vector<int> piano;
    std::vector<int> pad;
  };

  // 30-bar harmonic journey (4 spacious chapters, G Major / E Minor)
  const std::vector<BarChord> prog = {
    // === SECTION A (Bars 0..7): Opening Dusk — warm spacious felt piano ===
    {{43, 55, 59, 62, 66}, {}},              // Bar 0: Gmaj7 (pure breathing intro)
    {{40, 52, 59, 62, 67}, {}},              // Bar 1: Em7
    {{48, 55, 59, 64, 67}, {}},              // Bar 2: Cmaj7
    {{45, 57, 60, 64, 67}, {}},              // Bar 3: Am7 -> D feel
    {{43, 55, 62, 66, 69}, {55, 62, 66}},    // Bar 4: Gmaj9 (soft pad enters)
    {{40, 52, 59, 64, 66}, {52, 59, 66}},    // Bar 5: Em9
    {{48, 55, 60, 64, 69}, {48, 60, 64}},    // Bar 6: Cmaj13
    {{50, 57, 62, 67, 69}, {50, 57, 67}},    // Bar 7: Dsus4 -> breathe

    // === SECTION B (Bars 8..15): Lantern Window — piano + sparse warm kalimba dialogue ===
    {{48, 55, 59, 64, 67}, {48, 59, 64}},    // Bar 8: Cmaj7
    {{47, 54, 59, 62, 66}, {47, 59, 62}},    // Bar 9: Bm7
    {{45, 52, 57, 60, 64}, {45, 57, 60}},    // Bar 10: Am7
    {{43, 50, 59, 62, 67}, {43, 59, 62}},    // Bar 11: Gmaj7
    {{48, 55, 60, 64, 69}, {48, 60, 64}},    // Bar 12: C6/9
    {{40, 52, 59, 62, 66}, {52, 59, 66}},    // Bar 13: Em9
    {{45, 55, 60, 64, 67}, {45, 60, 64}},    // Bar 14: Am7(11)
    {{50, 57, 60, 66, 69}, {50, 57, 66}},    // Bar 15: D9 (gentle pause before bridge)

    // === SECTION C (Bars 16..23): Midnight Reverie — floating ambient pads & sparse starlight ===
    {{40, 55, 59, 64, 66}, {52, 59, 64, 66}},// Bar 16: Em9
    {{48, 55, 60, 64, 67}, {48, 59, 64}},    // Bar 17: Cmaj7
    {{47, 55, 59, 62, 67}, {47, 55, 62}},    // Bar 18: G/B
    {{45, 52, 60, 64, 67}, {45, 57, 64}},    // Bar 19: Am7 (open space)
    {{42, 54, 57, 60, 64}, {42, 57, 60}},    // Bar 20: F#m7b5 (wistful turn)
    {{47, 54, 57, 63, 66}, {47, 57, 63}},    // Bar 21: B7 (warm nostalgic lift)
    {{40, 52, 59, 64, 67}, {52, 59, 67}},    // Bar 22: Em7 (relief!)
    {{50, 55, 60, 62, 69}, {50, 60, 67}},    // Bar 23: D11sus4 (long exhale)

    // === SECTION D (Bars 24..29): Peaceful Return — sparse reprise fading cleanly to Bar 0 ===
    {{43, 55, 59, 62, 66}, {55, 62, 66}},    // Bar 24: Gmaj7
    {{40, 52, 59, 62, 67}, {52, 59, 62}},    // Bar 25: Em7
    {{48, 55, 60, 64, 67}, {48, 60, 64}},    // Bar 26: Cmaj7
    {{45, 55, 60, 64, 67}, {45, 57, 64}},    // Bar 27: Am7
    {{50, 57, 62, 66, 69}, {}},              // Bar 28: Dadd9 (pad fades out, pure piano)
    {{43, 55, 59, 62, 66}, {}}               // Bar 29: Gmaj7 (open resting resolution)
  };

  // Render slow, spacious accompaniment chords (only 1 rolled chord per bar + gentle occasional half-bar touch!)
  for (int bar = 0; bar < NUM_BARS; bar++) {
    double b0 = bar * 4.0;
    const auto& ch = prog[bar];
    double chVel = (bar >= 16 && bar <= 23) ? 0.21 : 0.25;
    renderRolledChord(L, R, b0, ch.piano, chVel, 3.85);

    // Gentle quiet piano harmonic breath on beat 2.5 ONLY in selected bars (never mechanical!)
    if (bar % 2 == 0 && bar != 0 && bar != 29 && ch.piano.size() >= 4) {
      renderFeltPiano(L, R, b0 + 2.5, ch.piano[2] + 12, 0.11, 1.4);
    }

    // Soft breathing ambient pad
    if (!ch.pad.empty()) {
      for (size_t k = 0; k < ch.pad.size(); k++) {
        double pan = (k % 2 == 0) ? -0.35 : 0.35;
        renderWarmPad(L, R, b0, ch.pad[k], 0.055, 3.9, pan);
      }
    }
  }

  // Sparse, lyrical, unhurried melody notes: {beat, midi, velocity, durBeats}
  // Plenty of open space and natural phrasing so it NEVER feels dense or nagging!
  struct MelNote { double beat; int midi; double vel; double dur; };
  const std::vector<MelNote> pianoMel = {
    // Section A: tender opening motif (Bars 0..7)
    // Bar 0: pure warm chord breath, melody enters softly on beat 3
    {3.0, 74, 0.22, 1.2},  // D5 pickup
    // Bar 1 (Em7)
    {4.0, 76, 0.24, 1.8},  // E5
    {6.0, 74, 0.20, 1.0},  // D5
    {7.0, 71, 0.21, 1.4},  // B4
    // Bar 2 (Cmaj7)
    {8.5, 72, 0.23, 2.2},  // C5
    {11.0, 71, 0.19, 1.2}, // B4
    // Bar 3 (Am7) — soft landing + rest
    {12.0, 69, 0.22, 2.6}, // A4 (breathe beats 14.5..16)
    // Bar 4 (Gmaj9)
    {16.5, 71, 0.22, 1.2}, // B4
    {18.0, 74, 0.25, 1.8}, // D5
    // Bar 5 (Em9)
    {20.0, 79, 0.25, 2.0}, // G5
    {22.5, 78, 0.21, 1.5}, // F#5
    // Bar 6 (Cmaj13)
    {24.0, 76, 0.24, 2.2}, // E5
    {26.5, 74, 0.20, 1.4}, // D5
    // Bar 7 (Dsus4) — peaceful lingering hold
    {28.0, 74, 0.21, 3.2}, // D5 (long breath into Section B)

    // Section B: Lantern Window (Bars 8..15)
    // Bar 8 (Cmaj7)
    {32.5, 76, 0.23, 1.6}, // E5
    {34.5, 79, 0.25, 1.8}, // G5
    // Bar 9 (Bm7)
    {36.5, 78, 0.23, 1.5}, // F#5
    {38.0, 74, 0.21, 2.0}, // D5
    // Bar 10 (Am7)
    {40.5, 72, 0.22, 1.6}, // C5
    {42.5, 74, 0.21, 1.5}, // D5
    // Bar 11 (Gmaj7) — open breath
    {44.0, 71, 0.23, 3.0}, // B4
    // Bar 12 (C6/9)
    {48.5, 76, 0.23, 1.5}, // E5
    {50.5, 74, 0.21, 1.5}, // D5
    // Bar 13 (Em9)
    {52.0, 79, 0.25, 1.8}, // G5
    {54.5, 81, 0.23, 1.6}, // A5
    // Bar 14 (Am7)
    {56.5, 79, 0.22, 1.6}, // G5
    {58.5, 76, 0.20, 1.6}, // E5
    // Bar 15 (D9) — soft suspension & rest
    {60.0, 74, 0.21, 3.2}, // D5

    // Section C: Midnight Reverie (Bars 16..23) — ultra-spacious, contemplative
    // Bar 16 (Em9)
    {65.0, 79, 0.20, 2.4}, // G5
    // Bar 17 (Cmaj7)
    {68.5, 76, 0.21, 2.4}, // E5
    // Bar 18 (G/B)
    {72.5, 74, 0.21, 1.8}, // D5
    {74.5, 71, 0.19, 1.6}, // B4
    // Bar 19 (Am7) — wide ambient breathing space
    {76.5, 72, 0.20, 2.8}, // C5
    // Bar 20 (F#m7b5)
    {81.0, 76, 0.20, 2.0}, // E5
    // Bar 21 (B7)
    {84.5, 75, 0.21, 2.2}, // D#5 (gentle nostalgic color)
    // Bar 22 (Em7)
    {88.0, 76, 0.23, 2.4}, // E5 (warm home relief)
    {91.0, 74, 0.19, 1.2}, // D5
    // Bar 23 (D11sus4) — quiet exhale before return
    {92.5, 72, 0.19, 2.6}, // C5

    // Section D: Peaceful Return (Bars 24..29)
    // Bar 24 (Gmaj7)
    {96.0, 71, 0.22, 2.2}, // B4
    {99.0, 74, 0.20, 1.2}, // D5
    // Bar 25 (Em7)
    {100.5, 76, 0.22, 1.8},// E5
    {102.5, 74, 0.19, 1.6},// D5
    // Bar 26 (Cmaj7)
    {104.5, 72, 0.21, 2.2},// C5
    {107.0, 71, 0.18, 1.2},// B4
    // Bar 27 (Am7)
    {108.5, 69, 0.20, 2.6},// A4
    // Bar 28 (Dadd9)
    {113.0, 69, 0.18, 1.6},// A4
    {115.0, 71, 0.18, 1.2},// B4
    // Bar 29 (Gmaj7) — peaceful resting tonic, fades gently into Bar 0!
    {116.0, 67, 0.20, 3.6} // G4
  };

  for (const auto& n : pianoMel) {
    renderFeltPiano(L, R, n.beat, n.midi, n.vel, n.dur);
  }

  // Sparse airy kalimba answers in Section B & gentle echo in Section D
  struct KalimbaHit { double beat; int midi; double vel; double pan; };
  const std::vector<KalimbaHit> kalimba = {
    {35.5, 83, 0.11,  0.32}, // Bar 8 echo B5
    {39.0, 78, 0.10, -0.28}, // Bar 9 echo F#5
    {43.5, 79, 0.11,  0.30}, // Bar 10 echo G5
    {46.0, 74, 0.09, -0.24}, // Bar 11 soft D5
    {47.0, 79, 0.10,  0.22}, // Bar 11 soft G5
    {51.5, 83, 0.10, -0.30}, // Bar 12 B5
    {55.5, 79, 0.10,  0.28}, // Bar 13 G5
    {59.5, 76, 0.09, -0.25}, // Bar 14 E5
    {103.5, 79, 0.08, 0.28}, // Bar 25 quiet echo G5
    {110.5, 76, 0.08, -0.26} // Bar 27 quiet echo E5
  };
  for (const auto& k : kalimba) {
    renderKalimbaNote(L, R, k.beat, k.midi, k.vel, k.pan);
  }

  // Just 6 delicate starlight celesta dewdrops across the midnight bridge (Bars 16..23)
  const std::vector<KalimbaHit> celesta = {
    {66.5, 91, 0.075,  0.42}, // G6
    {70.5, 88, 0.070, -0.38}, // E6
    {75.5, 86, 0.070,  0.36}, // D6
    {78.5, 84, 0.065, -0.40}, // C6
    {86.5, 90, 0.070,  0.35}, // F#6
    {90.5, 91, 0.075, -0.32}  // G6
  };
  for (const auto& c : celesta) {
    renderCelestaDrop(L, R, c.beat, c.midi, c.vel, c.pan);
  }

  // Warm studio room reverb (circular seamless wraparound)
  applyWarmRoomReverb(L, R, 0.26);

  writeWav16(outPath, L, R);
  std::printf("Rendered Moonlight Studio BGM: %.1fs (%d bars @ %.0f BPM) -> %s\n",
              LOOP_SEC, NUM_BARS, BPM, outPath.c_str());
  return 0;
}
