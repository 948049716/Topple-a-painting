#!/usr/bin/env python3
"""
Studio-sampled acoustic BGM generator for 《推倒一幅画》
Track: "午后画室 (Sunny Atelier)" — 36 bars, 4/4, 88 BPM, G Major (~98.18s seamless loop)
Uses real recorded studio multisamples from FluidR3_GM.sf2 via FluidSynth:
  - Ch 0: Acoustic Grand Piano (Program 0)
  - Ch 1: Acoustic Nylon Guitar (Program 24)
  - Ch 2: Acoustic Upright Bass (Program 32)
  - Ch 3: Warm Vibraphone (Program 11)
  - Ch 4: Soft Concert Flute (Program 73)
  - Ch 5: Orchestral Harp / Celesta accents (Program 46)
Harmonically locked to the game's G-major pentatonic domino SFX (G4 = 392 Hz).

Usage:
  python3 tools/compose-bgm.py
"""
import math
import os
import random
import struct
import subprocess
import wave

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SF2_PATH = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
TMP_MID = '/tmp/bgm_sunny_atelier.mid'
TMP_RAW_WAV = '/tmp/bgm_sunny_raw.wav'
TMP_LOOP_WAV = '/tmp/bgm_sunny_loop.wav'
OUT_MP3 = os.path.join(ROOT, 'minigame', 'assets', 'bgm_sunny_atelier.mp3')

PPQ = 480
BPM = 88.0
BEAT_SEC = 60.0 / BPM
NUM_BARS = 36
LOOP_BEATS = NUM_BARS * 4.0
LOOP_SEC = LOOP_BEATS * BEAT_SEC  # 98.1818... s
SR = 44100


def vlq(n):
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(out))


class MidiWriter:
    def __init__(self, ppq=PPQ, bpm=BPM):
        self.ppq = ppq
        self.bpm = bpm
        self.events = []  # (tick, order, bytes)

    def _tick(self, beat):
        return max(0, int(round(beat * self.ppq)))

    def program(self, ch, prog, beat=0.0):
        self.events.append((self._tick(beat), 0, bytes([0xC0 | ch, prog & 0x7F])))

    def cc(self, ch, num, val, beat=0.0):
        self.events.append((self._tick(beat), 1, bytes([0xB0 | ch, num & 0x7F, max(0, min(127, int(val)))])))

    def note(self, ch, pitch, vel, start_beat, dur_beats):
        t0 = self._tick(start_beat)
        t1 = max(t0 + 10, self._tick(start_beat + dur_beats))
        v = max(1, min(127, int(round(vel))))
        p = max(0, min(127, int(pitch)))
        self.events.append((t0, 3, bytes([0x90 | ch, p, v])))
        self.events.append((t1, 2, bytes([0x80 | ch, p, 0])))

    def write(self, path):
        us_per_qn = int(round(60_000_000 / self.bpm))
        meta = [
            (0, -2, b'\xFF\x51\x03' + struct.pack('>I', us_per_qn)[1:]),
            (0, -1, b'\xFF\x58\x04\x04\x02\x18\x08'),
        ]
        all_ev = sorted(meta + self.events, key=lambda x: (x[0], x[1]))
        body = bytearray()
        prev = 0
        for tick, _, data in all_ev:
            body.extend(vlq(tick - prev))
            body.extend(data)
            prev = tick
        # Pad 4 full seconds beyond LOOP_BEATS so FluidSynth captures complete reverb/sustain tail
        end_tick = self._tick(LOOP_BEATS + 8.0)
        if end_tick > prev:
            body.extend(vlq(end_tick - prev))
        else:
            body.extend(b'\x00')
        body.extend(b'\xFF\x2F\x00')

        header = b'MThd' + struct.pack('>IHHH', 6, 0, 1, self.ppq)
        track = b'MTrk' + struct.pack('>I', len(body)) + bytes(body)
        with open(path, 'wb') as f:
            f.write(header + track)


def build_song():
    rng = random.Random(202604)
    m = MidiWriter()

    # Channel setup (balanced stereo cozy acoustic studio mix)
    # Ch 0: Acoustic Grand Piano (center-left, warm lyrical lead & soft cushion)
    m.program(0, 0); m.cc(0, 7, 90); m.cc(0, 10, 56); m.cc(0, 91, 58)
    # Ch 1: Acoustic Nylon Guitar (warm right-center, primary gentle rhythmic bed)
    m.program(1, 24); m.cc(1, 7, 98); m.cc(1, 10, 74); m.cc(1, 91, 50)
    # Ch 2: Acoustic Upright Bass (warm center)
    m.program(2, 32); m.cc(2, 7, 80); m.cc(2, 10, 62); m.cc(2, 91, 22)
    # Ch 3: Warm Vibraphone (left-right sparkle)
    m.program(3, 11); m.cc(3, 7, 72); m.cc(3, 10, 40); m.cc(3, 91, 68)
    # Ch 4: Soft Concert Flute (center-right airy lead in bridge, gentle woodwind breath)
    m.program(4, 73); m.cc(4, 7, 64); m.cc(4, 10, 70); m.cc(4, 91, 76)
    # Ch 5: Orchestral Harp (gentle decorative gliss/plucks)
    m.program(5, 46); m.cc(5, 7, 62); m.cc(5, 10, 48); m.cc(5, 91, 70)
    # Ch 6: Slow String Ensemble (whisper-soft warm breath in Sections C & D)
    m.program(6, 49); m.cc(6, 7, 46); m.cc(6, 10, 64); m.cc(6, 91, 80)

    def hum(dt=0.014):
        return rng.uniform(-dt, dt)

    # 36-bar sunny & cozy G-major progression (4 distinct chapters + gentle 4-bar outro breath)
    # Each entry: (bass_midi, guitar_voicing_4notes, piano_voicing)
    chords = [
        # === SECTION A (Bars 0..7): Sunny Sketchbook — Guitar + Piano + Gentle Bass ===
        (43, [43, 55, 59, 62], [55, 59, 62, 66]),  # 0: Gmaj7
        (47, [47, 54, 59, 62], [54, 59, 62, 66]),  # 1: Bm7
        (40, [40, 55, 59, 64], [52, 59, 62, 67]),  # 2: Em7
        (48, [48, 55, 59, 64], [55, 59, 64, 67]),  # 3: Cmaj7
        (45, [45, 52, 57, 60], [55, 60, 64, 67]),  # 4: Am7
        (50, [50, 57, 60, 66], [57, 60, 66, 69]),  # 5: D9
        (43, [43, 55, 59, 62], [55, 59, 62, 66]),  # 6: Gmaj7
        (50, [50, 55, 60, 62], [55, 60, 62, 67]),  # 7: Dsus4 (breath)

        # === SECTION B (Bars 8..15): Warm Workshop — Vibraphone joins warmly ===
        (48, [48, 55, 59, 64], [55, 59, 64, 67]),  # 8: Cmaj7
        (50, [50, 57, 62, 66], [57, 62, 66, 69]),  # 9: D6
        (47, [47, 54, 59, 62], [54, 59, 62, 66]),  # 10: Bm7
        (40, [40, 55, 59, 62], [52, 59, 62, 67]),  # 11: Em7
        (45, [45, 52, 57, 60], [55, 60, 64, 67]),  # 12: Am7
        (50, [50, 57, 60, 66], [57, 60, 64, 69]),  # 13: D9
        (43, [43, 55, 59, 62], [55, 59, 62, 66]),  # 14: Gmaj7
        (43, [43, 55, 59, 64], [55, 59, 62, 64]),  # 15: G6 (gentle sunny lift into C)

        # === SECTION C (Bars 16..23): Breeze Through the Window — Tender Flute & Warm Strings ===
        (48, [48, 55, 59, 64], [55, 59, 64, 67]),  # 16: Cmaj7
        (45, [45, 55, 60, 64], [55, 60, 64, 67]),  # 17: Am9 (pure warm sunshine lift!)
        (47, [47, 55, 59, 62], [55, 59, 62, 67]),  # 18: G/B
        (40, [40, 55, 59, 64], [52, 59, 62, 66]),  # 19: Em9
        (45, [45, 52, 57, 60], [52, 57, 60, 64]),  # 20: Am7
        (47, [47, 54, 59, 62], [54, 59, 62, 66]),  # 21: Bm7
        (48, [48, 55, 60, 64], [55, 60, 64, 67]),  # 22: Cmaj7
        (50, [50, 57, 60, 67], [57, 60, 62, 67]),  # 23: D11sus4 (exhale)

        # === SECTION D (Bars 24..31): Golden Hour Reprise — Full Warm Ensemble ===
        (43, [43, 55, 59, 62], [55, 59, 62, 66]),  # 24: Gmaj7
        (40, [40, 55, 59, 62], [52, 59, 62, 66]),  # 25: Em9
        (48, [48, 55, 59, 64], [55, 59, 64, 67]),  # 26: Cmaj7
        (50, [50, 57, 60, 66], [57, 60, 66, 69]),  # 27: D9
        (47, [47, 54, 59, 62], [54, 59, 62, 66]),  # 28: Bm7
        (40, [40, 55, 59, 64], [52, 59, 62, 67]),  # 29: Em7
        (45, [45, 55, 60, 64], [55, 60, 64, 67]),  # 30: Am9
        (50, [50, 57, 60, 66], [57, 60, 62, 66]),  # 31: D7

        # === SECTION E (Bars 32..35): Peaceful Sunbeam Wind-down -> Seamless Loop ===
        (43, [43, 55, 59, 62], [55, 59, 62, 66]),  # 32: Gmaj7
        (48, [48, 55, 59, 64], [55, 59, 64, 67]),  # 33: Cmaj7
        (45, [45, 55, 60, 64], [55, 60, 64, 67]),  # 34: Am9
        (50, [50, 57, 60, 67], [57, 60, 62, 67]),  # 35: D11sus4 -> flows effortlessly back into Bar 0 Gmaj7!
    ]

    # 1) Fingerpicked Nylon Guitar + Upright Bass + Soft Piano Pad + Warm String Breath
    for bar, (bass, g_notes, p_notes) in enumerate(chords):
        b0 = bar * 4.0
        # Gentle sustain pedal refresh each bar on piano
        m.cc(0, 64, 0, max(0.0, b0 - 0.06))
        m.cc(0, 64, 96, b0 + 0.04)

        # Warm upright bass: gentle root on beat 0, soft fifth answer on beat 2.5
        m.note(2, bass, 52 + rng.randint(-3, 3), b0 + hum(0.01), 1.9)
        if bar not in (0, 7, 15, 23, 32, 35):
            fifth = bass + 7 if bass < 48 else bass - 5
            m.note(2, fifth, 38 + rng.randint(-3, 3), b0 + 2.5 + hum(0.015), 1.3)

        # Acoustic nylon guitar fingerpicking (consistent soothing groove all the way through the loop!)
        if 16 <= bar <= 23 or bar >= 32:
            # Airy gentle arpeggio in bridge & wind-down (keeps momentum softly flowing across loop seam)
            pat = [(0.0, 0, 56, 2.2), (1.0, 1, 46, 1.8), (1.5, 2, 48, 1.8), (2.5, 3, 50, 1.6), (3.25, 2, 42, 1.1)]
            for off, gi, vel, dur in pat:
                m.note(1, g_notes[gi], vel + rng.randint(-3, 3), b0 + off + hum(), dur)
        else:
            # Cozy folk-bossa fingerpicking (thumb + gentle pinch + airy answer)
            m.note(1, g_notes[0], 58 + rng.randint(-3, 3), b0 + hum(), 1.9)
            m.note(1, g_notes[2], 47 + rng.randint(-3, 3), b0 + 0.5 + hum(), 1.4)
            m.note(1, g_notes[1], 46 + rng.randint(-3, 3), b0 + 1.5 + hum(), 1.2)
            m.note(1, g_notes[3], 51 + rng.randint(-3, 3), b0 + 1.5 + hum(), 1.4)
            m.note(1, g_notes[0], 51 + rng.randint(-3, 3), b0 + 2.5 + hum(), 1.3)
            m.note(1, g_notes[2], 45 + rng.randint(-3, 3), b0 + 3.0 + hum(), 1.0)

        # Soft rolled piano chord cushion (never pounds on beat 0!)
        p_vel = 36 if (16 <= bar <= 23 or bar >= 32) else 42
        for idx, p in enumerate(p_notes):
            m.note(0, p, p_vel - idx * 2 + rng.randint(-2, 2), b0 + idx * 0.045 + hum(0.008), 3.6)

        # Whisper-soft slow strings cushion during Sections C & D (bars 16..31)
        if 16 <= bar <= 31:
            s_notes = [p_notes[0], p_notes[2]]
            for p in s_notes:
                m.note(6, p, 42, b0 + 0.05, 3.85)

    # 2) Lyrical Acoustic Grand Piano Melody (Sections A, B & D — spacious, singable, cozy!)
    piano_mel = [
        # Section A (Bars 0..7): sunny welcoming theme
        (1.0, 74, 62, 0.9), (2.0, 76, 65, 1.4), (3.5, 74, 58, 0.6),     # Bar 0: D5 E5 D5
        (4.0, 71, 64, 1.8), (6.0, 74, 60, 1.6),                         # Bar 1: B4 D5 (breathe)
        (8.0, 76, 66, 1.4), (9.5, 79, 68, 1.3), (11.0, 78, 62, 1.1),    # Bar 2: E5 G5 F#5
        (12.0, 76, 65, 2.2), (14.5, 74, 58, 1.3),                       # Bar 3: E5 D5
        (16.0, 72, 63, 1.4), (17.5, 71, 60, 1.0), (18.5, 69, 60, 1.4),  # Bar 4: C5 B4 A4
        (20.0, 74, 64, 2.4),                                            # Bar 5: D5 (long breath!)
        (24.5, 71, 60, 1.1), (25.5, 74, 64, 1.4), (27.0, 76, 62, 1.1),  # Bar 6: B4 D5 E5
        (28.0, 74, 60, 3.0),                                            # Bar 7: D5 (open rest)

        # Section B (Bars 8..15): cheerful sunlit lift
        (32.0, 76, 66, 1.4), (33.5, 79, 69, 1.5), (35.0, 81, 66, 1.1),  # Bar 8: E5 G5 A5
        (36.0, 78, 64, 1.8), (38.0, 74, 60, 1.8),                       # Bar 9: F#5 D5
        (40.0, 74, 64, 1.3), (41.5, 76, 65, 1.3), (43.0, 74, 60, 1.0),  # Bar 10: D5 E5 D5
        (44.0, 71, 63, 2.6),                                            # Bar 11: B4 (rest)
        (48.0, 72, 64, 1.3), (49.5, 74, 65, 1.3), (51.0, 76, 66, 1.2),  # Bar 12: C5 D5 E5
        (52.0, 78, 66, 1.5), (53.5, 79, 68, 1.4), (55.0, 76, 62, 1.1),  # Bar 13: F#5 G5 E5
        (56.0, 74, 65, 2.6),                                            # Bar 14: D5
        (60.5, 74, 58, 1.2), (62.0, 76, 60, 1.6),                       # Bar 15: pickup into bridge

        # Section D (Bars 24..31): warm golden-hour return
        (96.0, 79, 67, 1.5), (97.5, 78, 64, 1.1), (98.5, 76, 64, 1.4),  # Bar 24: G5 F#5 E5
        (100.0, 74, 65, 2.0), (102.5, 71, 60, 1.4),                     # Bar 25: D5 B4
        (104.0, 72, 65, 1.5), (105.5, 76, 67, 1.4), (107.0, 74, 62, 1.1), # Bar 26: C5 E5 D5
        (108.0, 74, 62, 2.6),                                           # Bar 27: D5 (rest)
        (112.0, 78, 65, 1.5), (113.5, 79, 67, 1.4), (115.0, 76, 63, 1.1), # Bar 28: F#5 G5 E5
        (116.0, 74, 64, 1.8), (118.0, 71, 61, 1.8),                     # Bar 29: D5 B4
        (120.0, 72, 63, 1.5), (121.5, 71, 60, 1.2), (123.0, 69, 60, 1.2), # Bar 30: C5 B4 A4
        (124.0, 69, 60, 1.6), (126.0, 71, 58, 1.8),                     # Bar 31: A4 B4 -> home

        # Section E (Bars 32..35): peaceful settling cadence flowing seamlessly back to Bar 0
        (128.0, 71, 58, 2.2), (130.5, 74, 56, 1.5),                     # Bar 32: B4 D5
        (132.0, 76, 58, 2.2), (134.5, 74, 54, 1.4),                     # Bar 33: E5 D5
        (136.0, 72, 54, 1.8), (138.0, 71, 52, 1.8),                     # Bar 34: C5 B4
        (140.0, 69, 50, 2.0), (142.5, 71, 52, 1.4),                     # Bar 35: A4 B4 -> lifts gently into Bar 0!
    ]
    for beat, pitch, vel, dur in piano_mel:
        m.note(0, pitch, vel + rng.randint(-3, 3), beat + hum(0.012), dur)

    # 3) Warm Vibraphone Counter-Melody (Section B & gentle sparkles in Section D)
    vibe_notes = [
        (34.5, 83, 46, 1.5), (37.5, 81, 44, 1.6), (39.0, 79, 44, 1.2),
        (42.5, 78, 45, 1.5), (45.5, 79, 46, 1.6), (47.0, 76, 44, 1.2),
        (50.5, 79, 46, 1.4), (54.5, 83, 48, 1.6), (57.5, 79, 46, 1.8),
        (59.0, 83, 44, 1.5),
        # Soft echo in Section D & E
        (99.5, 83, 42, 1.6), (103.5, 79, 42, 1.5), (109.5, 81, 42, 1.8),
        (117.5, 79, 40, 1.6), (129.5, 79, 38, 2.0), (137.5, 76, 36, 2.2),
    ]
    for beat, pitch, vel, dur in vibe_notes:
        m.note(3, pitch, vel + rng.randint(-2, 2), beat + hum(0.012), dur)

    # 4) Tender Ghibli-Style Concert Flute Solo (Section C, Bars 16..23 — pure warm G major, legato phrasing!)
    flute_notes = [
        # Bar 16 (Cmaj7)
        (64.5, 79, 54, 1.55), (66.0, 83, 56, 2.05),                      # G5 B5
        # Bar 17 (Am9 — sunlit lyrical peak!)
        (68.0, 81, 55, 1.85), (70.0, 79, 53, 1.55), (71.5, 76, 51, 0.65), # A5 G5 E5
        # Bar 18 (G/B)
        (72.0, 74, 54, 2.35), (74.5, 76, 51, 1.55),                      # D5 E5
        # Bar 19 (Em9) — airy gentle rest
        (76.0, 71, 50, 2.9),                                             # B4 (breathe)
        # Bar 20 (Am7)
        (80.5, 72, 53, 1.55), (82.0, 76, 56, 1.55), (83.5, 79, 55, 0.65), # C5 E5 G5
        # Bar 21 (Bm7)
        (84.0, 78, 55, 2.0), (86.0, 74, 52, 1.95),                       # F#5 D5
        # Bar 22 (Cmaj7)
        (88.0, 76, 56, 1.9), (90.0, 79, 58, 1.95),                       # E5 G5
        # Bar 23 (D11sus4) — smooth singing resolution
        (92.0, 74, 52, 3.2),                                             # D5

        # Soft singing counter-harmony in Section D (Bars 28..31)
        (112.0, 83, 44, 2.4), (114.5, 81, 42, 1.55),
        (116.0, 79, 44, 2.5),
        (120.0, 76, 42, 2.3), (122.5, 74, 40, 1.6),
        (124.0, 74, 40, 2.8),
    ]
    for beat, pitch, vel, dur in flute_notes:
        # Smooth lyrical breath swell with gentle tail taper
        m.cc(4, 11, 74, max(0.0, beat - 0.01))
        m.cc(4, 11, 112, beat + min(0.55, dur * 0.42))
        m.cc(4, 11, 78, beat + dur * 0.94)
        m.note(4, pitch, vel + rng.randint(-2, 2), beat + hum(0.008), dur)

    # 5) Delicate Orchestral Harp flourishes at chapter transitions (subtle & airy)
    harp_sweeps = [
        (30.5, [62, 67, 71, 74, 79]),     # Into Section B
        (62.5, [60, 64, 67, 71, 76]),     # Into Section C (flute)
        (94.5, [62, 67, 71, 74, 79]),     # Into Section D
        (142.2, [62, 67, 71, 74]),        # Gentle shimmer gliding straight into Bar 0!
    ]
    for start_b, notes in harp_sweeps:
        for i, p in enumerate(notes):
            m.note(5, p, 40 + i * 2, start_b + i * 0.16, 2.2)

    m.write(TMP_MID)
    print(f'Wrote MIDI: {TMP_MID} ({NUM_BARS} bars @ {BPM} BPM = {LOOP_SEC:.2f}s)')


def render_and_fold():
    # Render high-quality studio multisample WAV via FluidSynth
    subprocess.run([
        'fluidsynth', '-ni',
        '-F', TMP_RAW_WAV,
        '-r', str(SR),
        '-g', '0.78',
        '-R', '1', '-C', '1',
        '-o', 'synth.reverb.room-size=0.62',
        '-o', 'synth.reverb.damp=0.45',
        '-o', 'synth.reverb.width=0.85',
        '-o', 'synth.reverb.level=0.38',
        '-o', 'synth.chorus.level=0.25',
        SF2_PATH, TMP_MID
    ], check=True)

    # Read stereo 16-bit WAV and fold exact tail [LOOP_SAMPLES ..] onto [0 ..] for a 100% seamless loop!
    with wave.open(TMP_RAW_WAV, 'rb') as wf:
        assert wf.getnchannels() == 2 and wf.getsampwidth() == 2 and wf.getframerate() == SR
        raw = wf.readframes(wf.getnframes())

    total_frames = len(raw) // 4
    loop_frames = int(round(LOOP_SEC * SR))
    assert total_frames > loop_frames, f'Raw wav too short: {total_frames} <= {loop_frames}'

    # Unpack & fold tail seamlessly
    samples = struct.unpack(f'<{total_frames * 2}h', raw)
    out = [0.0] * (loop_frames * 2)
    for i in range(loop_frames * 2):
        out[i] = float(samples[i])

    tail_frames = min(total_frames - loop_frames, int(4.5 * SR))
    for f in range(tail_frames):
        # Smooth fade-out on the last 0.3s of tail so zero edge artifact
        fade = 1.0
        if f > tail_frames - int(0.3 * SR):
            fade = max(0.0, (tail_frames - f) / (0.3 * SR))
        idx_dst = f * 2
        idx_src = (loop_frames + f) * 2
        out[idx_dst] += samples[idx_src] * fade
        out[idx_dst + 1] += samples[idx_src + 1] * fade

    # Gentle normalization with warm headroom (peak = 0.80)
    peak = max(1.0, max(abs(x) for x in out))
    gain = (32767.0 * 0.80) / peak
    packed = struct.pack(
        f'<{loop_frames * 2}h',
        *[max(-32767, min(32767, int(round(x * gain)))) for x in out]
    )

    with wave.open(TMP_LOOP_WAV, 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(packed)

    # Warm acoustic mastering EQ + MP3 encode (64 kbps stereo = crisp acoustic clarity, ~780 KB)
    subprocess.run([
        'ffmpeg', '-y', '-loglevel', 'error',
        '-i', TMP_LOOP_WAV,
        '-af', 'highpass=f=38,equalizer=f=240:t=q:w=1.2:g=1.5,equalizer=f=3200:t=q:w=1.4:g=-1.2,lowpass=f=13500',
        '-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '44100',
        OUT_MP3
    ], check=True)
    kb = os.path.getsize(OUT_MP3) / 1024
    print(f'Rendered studio-sampled BGM: {OUT_MP3} ({kb:.1f} KB, {LOOP_SEC:.2f}s seamless loop)')


if __name__ == '__main__':
    build_song()
    render_and_fold()
