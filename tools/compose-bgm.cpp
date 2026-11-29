// Reproducible studio-quality BGM synthesizer for 《推倒一幅画》
// Track: "星夜画坊 (Starry Workshop Waltz)" — 24 bars, 3/4 waltz, 108 BPM, G Major (40.000s seamless loop)
// Harmonically locked to the game's G-major pentatonic domino cascade (G4 = 392 Hz).
// Compile & run:
//   g++ -O3 -std=c++17 tools/compose-bgm.cpp -o /tmp/compose_bgm && /tmp/compose_bgm /tmp/bgm.wav
//   ffmpeg -y -i /tmp/bgm.wav -c:a libmp3lame -b:a 80k -ar 44100 minigame/assets/bgm_starry_workshop.mp3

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
static constexpr double BPM = 108.0;
static constexpr double BEAT_SEC = 60.0 / BPM;       // 0.555555... s
static constexpr double BAR_SEC = BEAT_SEC * 3.0;    // 1.666666... s
static constexpr int NUM_BARS = 24;
static constexpr double LOOP_SEC = BAR_SEC * NUM_BARS; // Exact 40.000 s
static constexpr int LOOP_SAMPLES = static_cast<int>(LOOP_SEC * SR + 0.5);

inline double midiToFreq(double midi) {
  return 440.0 * std::pow(2.0, (midi - 69.0) / 12.0);
}

// Mix a stereo sample cleanly into a circular loop buffer (automatic tail wraparound!)
inline void addWrap(std::vector<double>& L, std::vector<double>& R, int idx, double l, double r) {
  int pos = idx % LOOP_SAMPLES;
  if (pos < 0) pos += LOOP_SAMPLES;
  L[pos] += l;
  R[pos] += r;
}

// Equal-power stereo pan (-1 = left, 0 = center, +1 = right)
inline void panGains(double pan, double& gl, double& gr) {
  double a = (pan + 1.0) * 0.25 * PI;
  gl = std::cos(a);
  gr = std::sin(a);
}

// 1) Warm Felt Wooden Marimba / Toy-Piano (cozy fairytale wooden tabletop lead)
void renderMarimbaNote(std::vector<double>& L, std::vector<double>& R,
                       double startSec, double midi, double vel, double durSec, double pan) {
  double f = midiToFreq(midi);
  double gl, gr;
  panGains(pan, gl, gr);
  int start = static_cast<int>(startSec * SR);
  int total = static_cast<int>(std::min(durSec + 1.1, 2.8) * SR);
  std::mt19937 rng(static_cast<uint32_t>(start * 31 + static_cast<int>(midi * 17)));
  std::uniform_real_distribution<double> uni(-1.0, 1.0);

  // Subtle soft felt mallet knock filter state
  double lp = 0.0;
  double ph1 = 0.0, ph2 = 0.0, ph3 = 0.0;
  double w1 = 2.0 * PI * f / SR;
  double w2 = 2.0 * PI * (f * 2.0) / SR;
  double w3 = 2.0 * PI * (f * 3.98) / SR; // characteristic wooden marimba 4th overtone!

  for (int i = 0; i < total; i++) {
    double t = static_cast<double>(i) / SR;
    // Soft felt attack (6ms)
    double atk = (t < 0.006) ? (0.5 - 0.5 * std::cos(PI * t / 0.006)) : 1.0;
    double env1 = std::exp(-t * (2.2 + (midi - 60.0) * 0.035));
    double env2 = std::exp(-t * 5.8);
    double env3 = std::exp(-t * 14.5);

    // Gentle wooden mallet thump transient (first 16ms)
    double mallet = 0.0;
    if (t < 0.018) {
      double raw = uni(rng);
      lp = lp * 0.78 + raw * 0.22;
      mallet = lp * std::exp(-t * 210.0) * 0.16;
    }

    double sig = (std::sin(ph1) * 0.76 * env1
                + std::sin(ph2) * 0.17 * env2
                + std::sin(ph3) * 0.08 * env3
                + mallet) * atk * vel;

    ph1 += w1; ph2 += w2; ph3 += w3;
    addWrap(L, R, start + i, sig * gl, sig * gr);
  }
}

// 2) Crystalline Music-Box / Celesta Sparkle (delicate starlight bell tones)
void renderCelestaNote(std::vector<double>& L, std::vector<double>& R,
                       double startSec, double midi, double vel, double pan) {
  double f = midiToFreq(midi);
  double gl, gr;
  panGains(pan, gl, gr);
  int start = static_cast<int>(startSec * SR);
  int total = static_cast<int>(2.6 * SR);

  double ph1 = 0.0, ph2 = 0.0, ph3 = 0.0, ph4 = 0.0;
  double w1 = 2.0 * PI * f / SR;
  double w2 = 2.0 * PI * (f * 2.001) / SR;
  double w3 = 2.0 * PI * (f * 3.003) / SR;
  double w4 = 2.0 * PI * (f * 5.42) / SR;

  for (int i = 0; i < total; i++) {
    double t = static_cast<double>(i) / SR;
    double atk = (t < 0.0035) ? (t / 0.0035) : 1.0;
    double e1 = std::exp(-t * 1.65);
    double e2 = std::exp(-t * 3.1);
    double e3 = std::exp(-t * 5.8);
    double e4 = std::exp(-t * 16.0);
    // Gentle subtle shimmer beating
    double shimmer = 1.0 + 0.04 * std::sin(2.0 * PI * 5.2 * t);
    double sig = (std::sin(ph1) * 0.72 * e1 * shimmer
                + std::sin(ph2) * 0.20 * e2
                + std::sin(ph3) * 0.07 * e3
                + std::sin(ph4) * 0.045 * e4) * atk * vel;
    ph1 += w1; ph2 += w2; ph3 += w3; ph4 += w4;
    addWrap(L, R, start + i, sig * gl, sig * gr);
  }
}

// 3) Karplus-Strong Warm Plucked Nylon Harp / Lute (lush organic waltz arpeggios)
void renderHarpPluck(std::vector<double>& L, std::vector<double>& R,
                     double startSec, double midi, double vel, double durSec, double pan) {
  double f = midiToFreq(midi);
  double gl, gr;
  panGains(pan, gl, gr);
  int start = static_cast<int>(startSec * SR);
  int total = static_cast<int>(std::min(durSec + 1.4, 3.2) * SR);
  int delayLen = std::max(8, static_cast<int>(SR / f + 0.5));

  std::vector<double> ring(delayLen, 0.0);
  std::mt19937 rng(static_cast<uint32_t>(start * 13 + static_cast<int>(midi * 29)));
  std::uniform_real_distribution<double> uni(-1.0, 1.0);

  // Soft low-passed noise burst excitation (nylon finger pluck, warm & mellow)
  double prev = 0.0;
  for (int i = 0; i < delayLen; i++) {
    double n = uni(rng);
    prev = prev * 0.76 + n * 0.24;
    ring[i] = prev * std::sin(PI * static_cast<double>(i) / delayLen);
  }
  // Remove DC offset from excitation
  double mean = 0.0;
  for (double v : ring) mean += v;
  mean /= delayLen;
  for (double& v : ring) v -= mean;

  int ptr = 0;
  double damp = 0.9962 - std::max(0.0, (midi - 60.0)) * 0.00009;
  double bodyLp = 0.0;

  for (int i = 0; i < total; i++) {
    int next = (ptr + 1) % delayLen;
    double out = ring[ptr];
    // Warm bridge filter
    ring[ptr] = (0.52 * ring[ptr] + 0.48 * ring[next]) * damp;
    ptr = next;

    // Gentle wooden soundboard resonance warmth
    bodyLp = bodyLp * 0.55 + out * 0.45;
    double t = static_cast<double>(i) / SR;
    double atk = (t < 0.005) ? (t / 0.005) : 1.0;
    double tailFade = (i > total - 4410) ? static_cast<double>(total - i) / 4410.0 : 1.0;
    double sig = bodyLp * atk * tailFade * vel * 1.65;
    addWrap(L, R, start + i, sig * gl, sig * gr);
  }
}

// 4) Warm Upright Pizzicato Wood Bass (anchors the 3/4 waltz gently on mobile speakers)
void renderWoodBass(std::vector<double>& L, std::vector<double>& R,
                    double startSec, double midi, double vel) {
  double f = midiToFreq(midi);
  int start = static_cast<int>(startSec * SR);
  int total = static_cast<int>(1.55 * SR);
  double ph1 = 0.0, ph2 = 0.0, ph3 = 0.0;
  double w1 = 2.0 * PI * f / SR;
  double w2 = 2.0 * PI * (f * 2.0) / SR;
  double w3 = 2.0 * PI * (f * 3.0) / SR;

  for (int i = 0; i < total; i++) {
    double t = static_cast<double>(i) / SR;
    double atk = (t < 0.012) ? (0.5 - 0.5 * std::cos(PI * t / 0.012)) : 1.0;
    double e1 = std::exp(-t * 2.1);
    double e2 = std::exp(-t * 4.5);
    double e3 = std::exp(-t * 9.0);
    // Warm 2nd harmonic helps mobile phone speakers hear the bass clearly!
    double sig = (std::sin(ph1) * 0.64 * e1
                + std::sin(ph2) * 0.30 * e2
                + std::sin(ph3) * 0.08 * e3) * atk * vel;
    ph1 += w1; ph2 += w2; ph3 += w3;
    addWrap(L, R, start + i, sig * 0.72, sig * 0.72);
  }
}

// 5) Whisper-soft Warm Starlight Pad (cozy dreamy harmonic cushion)
void renderWarmPadChord(std::vector<double>& L, std::vector<double>& R,
                        double startSec, const std::vector<int>& notes, double durSec, double vel) {
  int start = static_cast<int>(startSec * SR);
  int total = static_cast<int>((durSec + 0.55) * SR);
  double fadeIn = 0.42;
  double fadeOut = 0.58;

  for (size_t ni = 0; ni < notes.size(); ni++) {
    double f = midiToFreq(notes[ni]);
    double pan = (ni % 2 == 0) ? -0.35 : 0.35;
    double gl, gr;
    panGains(pan, gl, gr);
    double phA = 0.0, phB = 0.0, ph2 = 0.0;
    double wA = 2.0 * PI * (f * 0.9988) / SR;
    double wB = 2.0 * PI * (f * 1.0012) / SR;
    double w2 = 2.0 * PI * (f * 2.0) / SR;

    for (int i = 0; i < total; i++) {
      double t = static_cast<double>(i) / SR;
      double env = 1.0;
      if (t < fadeIn) env = 0.5 - 0.5 * std::cos(PI * t / fadeIn);
      double rem = (durSec + 0.55) - t;
      if (rem < fadeOut) env *= std::max(0.0, 0.5 - 0.5 * std::cos(PI * rem / fadeOut));
      double sig = (0.46 * std::sin(phA) + 0.46 * std::sin(phB) + 0.08 * std::sin(ph2))
                 * env * vel / static_cast<double>(notes.size());
      phA += wA; phB += wB; ph2 += w2;
      addWrap(L, R, start + i, sig * gl, sig * gr);
    }
  }
}

// Simple Lush Stereo Schroeder/Freeverb-style Room Reverb
struct CombFilter {
  std::vector<double> buf;
  int idx = 0;
  double lp = 0.0;
  double fb = 0.78;
  double damp = 0.38;
  explicit CombFilter(int len, double feedback, double damping)
      : buf(len, 0.0), fb(feedback), damp(damping) {}
  inline double process(double in) {
    double out = buf[idx];
    lp = out * (1.0 - damp) + lp * damp;
    buf[idx] = in + lp * fb;
    if (++idx >= static_cast<int>(buf.size())) idx = 0;
    return out;
  }
};

struct AllPass {
  std::vector<double> buf;
  int idx = 0;
  double g = 0.5;
  explicit AllPass(int len, double gain = 0.5) : buf(len, 0.0), g(gain) {}
  inline double process(double in) {
    double b = buf[idx];
    double out = -in + b;
    buf[idx] = in + b * g;
    if (++idx >= static_cast<int>(buf.size())) idx = 0;
    return out;
  }
};

void applySeamlessStereoReverb(std::vector<double>& L, std::vector<double>& R, double wetMix) {
  // 4 stereo-spread comb filters + 2 all-pass diffusers per channel
  CombFilter cL[4] = {
    CombFilter(1557, 0.77, 0.36), CombFilter(1617, 0.76, 0.38),
    CombFilter(1491, 0.75, 0.40), CombFilter(1422, 0.74, 0.42)
  };
  CombFilter cR[4] = {
    CombFilter(1580, 0.77, 0.36), CombFilter(1640, 0.76, 0.38),
    CombFilter(1514, 0.75, 0.40), CombFilter(1445, 0.74, 0.42)
  };
  AllPass aL[2] = { AllPass(225, 0.5), AllPass(556, 0.5) };
  AllPass aR[2] = { AllPass(248, 0.5), AllPass(579, 0.5) };

  std::vector<double> outL(LOOP_SAMPLES, 0.0), outR(LOOP_SAMPLES, 0.0);

  // Run 2 full cycles: cycle 0 warms up exact steady-state reverb tail; cycle 1 captures seamless loop!
  for (int pass = 0; pass < 2; pass++) {
    for (int i = 0; i < LOOP_SAMPLES; i++) {
      double inMono = (L[i] + R[i]) * 0.5;
      double rL = 0.0, rR = 0.0;
      for (int k = 0; k < 4; k++) {
        rL += cL[k].process(inMono * 0.25 + L[i] * 0.12);
        rR += cR[k].process(inMono * 0.25 + R[i] * 0.12);
      }
      rL = aL[1].process(aL[0].process(rL * 0.32));
      rR = aR[1].process(aR[0].process(rR * 0.32));

      if (pass == 1) {
        outL[i] = L[i] * (1.0 - wetMix * 0.35) + rL * wetMix;
        outR[i] = R[i] * (1.0 - wetMix * 0.35) + rR * wetMix;
      }
    }
  }
  L.swap(outL);
  R.swap(outR);
}

struct BarChord {
  int bass;
  std::vector<int> arp; // 6 eighth-note slots across a 3/4 bar
  std::vector<int> pad;
};

struct MelNote {
  double bar;    // 0-based bar
  double beat;   // 0.0 .. 3.0
  int midi;
  double durBeats;
  double vel;
  bool sparkle;  // also double gently with celesta octave/bell
};

int main(int argc, char** argv) {
  std::string outPath = (argc > 1) ? argv[1] : "/tmp/bgm_starry_workshop.wav";
  std::vector<double> L(LOOP_SAMPLES, 0.0), R(LOOP_SAMPLES, 0.0);

  // MIDI reference in G Major:
  // G2=43, A2=45, B2=47, C3=48, D3=50, E3=52, F#3=54, G3=55, A3=57, B3=59
  // C4=60, D4=62, E4=64, F#4=66, G4=67, A4=69, B4=71
  // C5=72, D5=74, E5=76, F#5=78, G5=79, A5=81, B5=83

  // 24-Bar Warm Fairytale Progression (G Major):
  // Section A (0..7):  Gmaj7 | D/F#  | Em7  | Bm7  | Cmaj7 | G/B  | Am7  | D9sus4
  // Section A'(8..15): Gmaj7 | Bm7   | Em9  | G/D  | Cmaj7 | Bm7  | Am9  | D7
  // Section B (16..23):Cmaj7 | D6    | Bm7  | Em9  | Am7   | Cmaj7| D9sus4| D7
  std::vector<BarChord> prog = {
    // --- Section A (0..7) ---
    {43, {55, 59, 62, 66, 62, 59}, {55, 59, 62, 66}}, // 0: Gmaj7
    {42, {54, 57, 62, 66, 62, 57}, {54, 57, 62, 66}}, // 1: D/F#
    {40, {52, 55, 59, 62, 59, 55}, {52, 55, 59, 62}}, // 2: Em7
    {47, {54, 57, 59, 62, 59, 57}, {54, 57, 59, 62}}, // 3: Bm7
    {48, {55, 59, 60, 64, 60, 59}, {55, 59, 60, 64}}, // 4: Cmaj7
    {47, {55, 59, 62, 67, 62, 59}, {55, 59, 62}},     // 5: G/B
    {45, {52, 55, 60, 64, 60, 55}, {52, 55, 60, 64}}, // 6: Am7
    {50, {57, 60, 62, 64, 62, 57}, {55, 57, 60, 64}}, // 7: D9sus4

    // --- Section A' (8..15) ---
    {43, {55, 59, 62, 66, 67, 62}, {55, 59, 62, 66}}, // 8: Gmaj7
    {47, {54, 59, 62, 66, 62, 59}, {54, 57, 59, 62}}, // 9: Bm7
    {40, {52, 55, 59, 66, 62, 59}, {52, 55, 59, 66}}, // 10: Em9
    {50, {55, 59, 62, 67, 62, 59}, {55, 59, 62}},     // 11: G/D
    {48, {55, 60, 64, 67, 64, 60}, {55, 59, 60, 64}}, // 12: Cmaj7
    {47, {54, 59, 62, 66, 62, 59}, {54, 57, 59, 62}}, // 13: Bm7
    {45, {52, 57, 59, 64, 60, 57}, {52, 55, 59, 60}}, // 14: Am9
    {50, {54, 57, 60, 66, 62, 57}, {54, 57, 60, 62}}, // 15: D7

    // --- Section B (16..23): Dreamy Starry Lift & Home Cadence ---
    {48, {55, 59, 64, 67, 64, 59}, {55, 59, 60, 64}}, // 16: Cmaj7
    {50, {57, 59, 62, 66, 62, 59}, {54, 57, 59, 62}}, // 17: D6
    {47, {54, 57, 62, 66, 62, 57}, {54, 57, 59, 62}}, // 18: Bm7
    {40, {52, 59, 62, 66, 62, 59}, {52, 55, 59, 66}}, // 19: Em9
    {45, {52, 55, 60, 64, 60, 55}, {52, 55, 60, 64}}, // 20: Am7
    {48, {55, 59, 60, 64, 67, 64}, {55, 59, 60, 64}}, // 21: Cmaj7
    {50, {55, 57, 60, 64, 62, 57}, {55, 57, 60, 64}}, // 22: D9sus4
    {50, {54, 57, 60, 62, 66, 62}, {54, 57, 60, 62}}, // 23: D7 -> seamlessly resolves to Bar 0 Gmaj7!
  };

  // Render Bass, Harp Waltz Arpeggios & Whisper Warm Pad across all 24 bars
  for (int bar = 0; bar < NUM_BARS; bar++) {
    double b0 = bar * BAR_SEC;
    const auto& ch = prog[bar];
    bool isB = (bar >= 16);

    // Gentle upright wood bass on beat 1 (and soft fifth pickup on beat 3 occasionally)
    renderWoodBass(L, R, b0 + 0.008, ch.bass, isB ? 0.14 : 0.125);
    if (bar % 4 == 3) {
      renderWoodBass(L, R, b0 + 2.0 * BEAT_SEC, ch.bass + 7, 0.065);
    }

    // Lush nylon harp rolling 3/4 eighth-note arpeggio
    for (int step = 0; step < 6; step++) {
      double swing = (step % 2 == 1) ? 0.007 : 0.0; // tiny organic human feel
      double t = b0 + step * (BEAT_SEC * 0.5) + swing;
      double v = (step == 0 ? 0.145 : (step == 2 || step == 4 ? 0.115 : 0.095));
      double pan = -0.32 + 0.64 * (static_cast<double>(step) / 5.0);
      renderHarpPluck(L, R, t, ch.arp[step], v, 1.35, pan);
    }

    // Whisper-soft dreamy night pad (gentle swell in bars 8..23, very light in 0..7)
    renderWarmPadChord(L, R, b0, ch.pad, BAR_SEC * 0.96, isB ? 0.072 : (bar >= 8 ? 0.058 : 0.044));
  }

  // Main Fairytale Melody (sweet, lyrical, memorable G-Major waltz melody!)
  std::vector<MelNote> melody = {
    // --- Section A (Bars 0..7): Cozy Wooden Tabletop Theme ---
    {0, 0.0, 74, 1.5, 0.21, false}, // D5 (dotted quarter)
    {0, 1.5, 76, 0.5, 0.17, false}, // E5
    {0, 2.0, 74, 1.0, 0.19, false}, // D5
    {1, 0.0, 71, 2.0, 0.20, false}, // B4
    {1, 2.0, 69, 1.0, 0.17, false}, // A4
    {2, 0.0, 67, 1.5, 0.21, false}, // G4
    {2, 1.5, 69, 0.5, 0.17, false}, // A4
    {2, 2.0, 71, 1.0, 0.19, false}, // B4
    {3, 0.0, 74, 2.5, 0.20, true},  // D5 (sparkle!)
    {4, 0.0, 76, 1.5, 0.22, true},  // E5
    {4, 1.5, 79, 0.5, 0.18, true},  // G5
    {4, 2.0, 76, 1.0, 0.19, false}, // E5
    {5, 0.0, 74, 2.0, 0.21, false}, // D5
    {5, 2.0, 71, 1.0, 0.18, false}, // B4
    {6, 0.0, 72, 1.5, 0.20, false}, // C5
    {6, 1.5, 71, 0.5, 0.16, false}, // B4
    {6, 2.0, 69, 1.0, 0.18, false}, // A4
    {7, 0.0, 69, 2.5, 0.19, true},  // A4 (breath)

    // --- Section A' (Bars 8..15): Twinkling Music-Box Answer ---
    {8, 0.0, 74, 1.5, 0.22, true},  // D5
    {8, 1.5, 76, 0.5, 0.18, true},  // E5
    {8, 2.0, 79, 1.0, 0.21, true},  // G5
    {9, 0.0, 78, 2.0, 0.21, true},  // F#5
    {9, 2.0, 74, 1.0, 0.18, false}, // D5
    {10, 0.0, 76, 1.5, 0.21, true}, // E5
    {10, 1.5, 74, 0.5, 0.17, false},// D5
    {10, 2.0, 71, 1.0, 0.19, false},// B4
    {11, 0.0, 74, 2.5, 0.20, true}, // D5
    {12, 0.0, 76, 1.0, 0.22, true}, // E5
    {12, 1.0, 79, 1.0, 0.21, true}, // G5
    {12, 2.0, 81, 1.0, 0.22, true}, // A5 (joyful high lift!)
    {13, 0.0, 78, 2.0, 0.20, true}, // F#5
    {13, 2.0, 74, 1.0, 0.18, false},// D5
    {14, 0.0, 76, 1.5, 0.20, true}, // E5
    {14, 1.5, 74, 0.5, 0.16, false},// D5
    {14, 2.0, 72, 1.0, 0.18, false},// C5
    {15, 0.0, 74, 2.5, 0.20, true}, // D5

    // --- Section B (Bars 16..23): Starry Village Lantern Glow ---
    {16, 0.0, 79, 1.5, 0.22, true}, // G5
    {16, 1.5, 78, 0.5, 0.18, true}, // F#5
    {16, 2.0, 76, 1.0, 0.20, true}, // E5
    {17, 0.0, 78, 2.0, 0.21, true}, // F#5
    {17, 2.0, 74, 1.0, 0.18, false},// D5
    {18, 0.0, 74, 1.5, 0.21, true}, // D5
    {18, 1.5, 76, 0.5, 0.17, false},// E5
    {18, 2.0, 78, 1.0, 0.20, true}, // F#5
    {19, 0.0, 79, 2.0, 0.22, true}, // G5
    {19, 2.0, 71, 1.0, 0.17, false},// B4
    {20, 0.0, 72, 1.5, 0.20, false},// C5
    {20, 1.5, 74, 0.5, 0.17, false},// D5
    {20, 2.0, 76, 1.0, 0.20, true}, // E5
    {21, 0.0, 79, 1.5, 0.22, true}, // G5
    {21, 1.5, 76, 0.5, 0.18, true}, // E5
    {21, 2.0, 74, 1.0, 0.19, false},// D5
    {22, 0.0, 72, 1.5, 0.19, false},// C5
    {22, 1.5, 71, 0.5, 0.16, false},// B4
    {22, 2.0, 69, 1.0, 0.18, false},// A4
    {23, 0.0, 69, 1.5, 0.18, true}, // A4
    {23, 1.5, 71, 0.5, 0.16, true}, // B4 -> smooth tender pickup into Bar 0 D5!
    {23, 2.0, 72, 1.0, 0.17, true}, // C5 -> leads lovingly into D5!
  };

  for (const auto& m : melody) {
    double t = m.bar * BAR_SEC + m.beat * BEAT_SEC + 0.012;
    double dur = m.durBeats * BEAT_SEC;
    renderMarimbaNote(L, R, t, m.midi, m.vel, dur, 0.08);
    if (m.sparkle) {
      // Delicate celesta bell sparkle layered gently on top
      renderCelestaNote(L, R, t + 0.006, m.midi + (m.midi < 78 ? 12 : 0), m.vel * 0.42, -0.18);
    }
  }

  // Extra delicate twinkling starlight celesta ornaments on phrase endings (bars 3, 7, 11, 15, 19, 23)
  std::vector<std::tuple<double, double, int, double>> ornaments = {
    {3, 1.5, 83, 0.075}, {3, 2.0, 86, 0.085},
    {7, 1.5, 81, 0.075}, {7, 2.0, 83, 0.080}, {7, 2.5, 86, 0.075},
    {11, 1.5, 83, 0.080}, {11, 2.0, 86, 0.085},
    {15, 1.5, 81, 0.075}, {15, 2.0, 86, 0.085},
    {19, 1.5, 86, 0.080}, {19, 2.0, 83, 0.075},
    {23, 2.5, 86, 0.070},
  };
  for (const auto& o : ornaments) {
    double t = std::get<0>(o) * BAR_SEC + std::get<1>(o) * BEAT_SEC + 0.015;
    renderCelestaNote(L, R, t, std::get<2>(o), std::get<3>(o), 0.32);
  }

  // Apply lush seamless stereo wooden-hall reverb (2-pass tail wrap!)
  applySeamlessStereoReverb(L, R, 0.34);

  // Gentle soft-limiter + normalize to cozy BGM loudness (peak ~0.68, RMS ~ -16.5 dBFS)
  double peak = 1e-9;
  for (int i = 0; i < LOOP_SAMPLES; i++) {
    peak = std::max(peak, std::max(std::abs(L[i]), std::abs(R[i])));
  }
  double targetPeak = 0.68;
  double gain = targetPeak / peak;
  for (int i = 0; i < LOOP_SAMPLES; i++) {
    L[i] = std::tanh(L[i] * gain * 1.05) / std::tanh(1.05);
    R[i] = std::tanh(R[i] * gain * 1.05) / std::tanh(1.05);
  }

  // Write 16-bit stereo PCM WAV
  std::ofstream f(outPath, std::ios::binary);
  uint32_t dataBytes = static_cast<uint32_t>(LOOP_SAMPLES * 4);
  uint32_t riffSize = 36 + dataBytes;
  auto writeU32 = [&](uint32_t v) { f.write(reinterpret_cast<const char*>(&v), 4); };
  auto writeU16 = [&](uint16_t v) { f.write(reinterpret_cast<const char*>(&v), 2); };

  f.write("RIFF", 4); writeU32(riffSize); f.write("WAVE", 4);
  f.write("fmt ", 4); writeU32(16); writeU16(1); writeU16(2);
  writeU32(SR); writeU32(SR * 4); writeU16(4); writeU16(16);
  f.write("data", 4); writeU32(dataBytes);

  std::vector<int16_t> pcm(LOOP_SAMPLES * 2);
  for (int i = 0; i < LOOP_SAMPLES; i++) {
    pcm[i * 2]     = static_cast<int16_t>(std::clamp(L[i] * 32767.0, -32768.0, 32767.0));
    pcm[i * 2 + 1] = static_cast<int16_t>(std::clamp(R[i] * 32767.0, -32768.0, 32767.0));
  }
  f.write(reinterpret_cast<const char*>(pcm.data()), dataBytes);
  f.close();

  std::printf("Composed seamless %.3fs G-Major fairytale waltz -> %s (peakGain=%.3f)\n",
              LOOP_SEC, outPath.c_str(), gain);
  return 0;
}
