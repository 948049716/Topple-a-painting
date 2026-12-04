#!/usr/bin/env python3
"""
Studio-sampled healing acoustic BGM generator for 《推出一幅画》
Track: "微风画室 (Breeze in the Atelier)" — 56 bars, 4/4, 72 BPM, G Major (~186.67s / 3m07s seamless loop)

Design principles:
  - ZERO PIANO (100% acoustic wood, plucked string, harp & breathy woodwind ensemble)
  - Whisper-soft, low-fatigue iyashikei healing atmosphere ("小声的治愈风")
  - Long 3m07s organically evolving 6-chapter arc (8+8+8+10+12+10 bars) with open breathing
    rests so players never experience short repetitive loops
  - Harmonically locked to the game's G-major pentatonic domino SFX (G4 = 392 Hz)

Studio multisamples from FluidR3_GM.sf2 via FluidSynth:
  - Ch 0: Acoustic Nylon Guitar (Program 24) — bare-finger warm arpeggios & soft chords
  - Ch 1: Orchestral Harp (Program 46) — sunlit morning-dew ripples & chapter bridges
  - Ch 2: Rosewood Marimba (Program 12) — gentle wooden storytelling melody
  - Ch 3: Warm Felt Vibraphone (Program 11) — soft wind-chime bell shimmer
  - Ch 4: Acoustic Upright Bass (Program 32) — feather-light warm wooden roots
  - Ch 5: Soft Concert Flute (Program 73) — airy lyrical breath in Chapters III & V
  - Ch 6: Solo Cello (Program 42) — warm comforting low-mid swells
  - Ch 7: Woodland Clay Ocarina (Program 79) — nostalgic quiet voice in Chapters IV & VI
  - Ch 8: Slow String Ensemble (Program 49) — whisper-distant silk cushion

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
TMP_MID = '/tmp/bgm_breeze_atelier.mid'
TMP_RAW_WAV = '/tmp/bgm_breeze_raw.wav'
TMP_LOOP_WAV = '/tmp/bgm_breeze_loop.wav'
OUT_MP3 = os.path.join(ROOT, 'minigame', 'subpackages', 'audio_bgm', 'bgm_sunny_atelier.mp3')

PPQ = 480
BPM = 72.0
BEAT_SEC = 60.0 / BPM
NUM_BARS = 56
LOOP_BEATS = NUM_BARS * 4.0  # 224 beats
LOOP_SEC = LOOP_BEATS * BEAT_SEC  # 186.6667s (~3m 07s)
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
        t1 = max(t0 + 12, self._tick(start_beat + dur_beats))
        v = max(1, min(127, int(round(vel))))
        p = max(0, min(127, int(pitch)))
        self.events.append((t0, 3, bytes([0x90 | ch, p, v])))
        self.events.append((t1, 2, bytes([0x80 | ch, p, 0])))

    def breath_note(self, ch, pitch, vel, start_beat, dur_beats, swell_low=62, swell_peak=108):
        """Play a wind or bowed string note with smooth organic human breath expression (CC11)."""
        steps = 6
        for s in range(steps + 1):
            u = s / steps
            # Soft bell-shaped breath envelope: rises gently over first 40%, eases out smoothly
            env = math.sin(u * math.pi) ** 0.72
            val = swell_low + (swell_peak - swell_low) * env
            self.cc(ch, 11, val, start_beat + dur_beats * u * 0.96)
        self.note(ch, pitch, vel, start_beat, dur_beats)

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
        # Pad 7 beats (~5.8s) beyond LOOP_BEATS so FluidSynth captures complete natural reverb tail
        end_tick = self._tick(LOOP_BEATS + 7.0)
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
    rng = random.Random(20261129)
    m = MidiWriter()

    # Channel mix — whisper-cozy stereo acoustic studio (STRICTLY ZERO PIANO!)
    # Ch 0: Acoustic Nylon Guitar (warm right-center intimate fingerpicking)
    m.program(0, 24); m.cc(0, 7, 88); m.cc(0, 10, 72); m.cc(0, 91, 64)
    # Ch 1: Orchestral Harp (airy left-center sunlit ripples)
    m.program(1, 46); m.cc(1, 7, 74); m.cc(1, 10, 50); m.cc(1, 91, 80)
    # Ch 2: Rosewood Marimba (warm center-left wooden storytelling lead)
    m.program(2, 12); m.cc(2, 7, 76); m.cc(2, 10, 56); m.cc(2, 91, 68)
    # Ch 3: Warm Vibraphone (gentle soft-mallet bell shimmer, far left)
    m.program(3, 11); m.cc(3, 7, 56); m.cc(3, 10, 38); m.cc(3, 91, 86)
    # Ch 4: Acoustic Upright Bass (round cozy center-warmth)
    m.program(4, 32); m.cc(4, 7, 68); m.cc(4, 10, 63); m.cc(4, 91, 28)
    # Ch 5: Soft Concert Flute (airy Ghibli breeze, center-right)
    m.program(5, 73); m.cc(5, 7, 56); m.cc(5, 10, 76); m.cc(5, 91, 88)
    # Ch 6: Solo Cello (warm comforting low-mid wood resonance, left)
    m.program(6, 42); m.cc(6, 7, 50); m.cc(6, 10, 44); m.cc(6, 91, 82)
    # Ch 7: Clay Ocarina (wistful peaceful Japanese woodland breath, center-right)
    m.program(7, 79); m.cc(7, 7, 50); m.cc(7, 10, 70); m.cc(7, 91, 86)
    # Ch 8: Slow String Ensemble (whisper-soft warm sunlit mist)
    m.program(8, 49); m.cc(8, 7, 40); m.cc(8, 10, 64); m.cc(8, 91, 92)

    def hum(dt=0.016):
        return rng.uniform(-dt, dt)

    # 56-bar 6-chapter progression in G Major (asymmetric 8+8+8+10+12+10 arc -> zero mechanical loops!)
    # Each entry: (bass_midi, guitar_voicing_4notes, harp_pad_notes, chapter_id)
    chords = [
        # === CHAPTER I (Bars 0..7): 晨光微风 — Intimate Nylon Guitar + Harp Dewdrops ===
        (43, [43, 55, 59, 62], [55, 59, 62, 66], 1),  # 0: Gmaj7
        (43, [43, 55, 59, 64], [55, 59, 64, 67], 1),  # 1: G6
        (48, [48, 55, 59, 64], [55, 59, 64, 67], 1),  # 2: Cmaj7
        (47, [47, 54, 59, 62], [54, 59, 62, 66], 1),  # 3: Bm7
        (40, [40, 55, 59, 62], [52, 59, 62, 66], 1),  # 4: Em9
        (45, [45, 52, 57, 60], [55, 60, 64, 67], 1),  # 5: Am7
        (48, [48, 55, 60, 62], [55, 60, 62, 67], 1),  # 6: Cadd9
        (50, [50, 55, 60, 62], [55, 60, 62, 67], 1),  # 7: D11sus4 (exhale)

        # === CHAPTER II (Bars 8..15): 暖木工坊 — Rosewood Marimba Melody Enters ===
        (43, [43, 55, 59, 62], [55, 59, 62, 66], 2),  # 8: Gmaj7
        (47, [47, 54, 59, 62], [54, 59, 62, 66], 2),  # 9: Bm7
        (48, [48, 55, 59, 64], [55, 59, 64, 67], 2),  # 10: Cmaj7
        (40, [40, 55, 59, 64], [52, 59, 62, 67], 2),  # 11: Em7
        (45, [45, 55, 60, 64], [55, 60, 64, 67], 2),  # 12: Am9
        (50, [50, 57, 62, 66], [57, 62, 66, 69], 2),  # 13: D6
        (43, [43, 55, 59, 62], [55, 59, 62, 66], 2),  # 14: Gmaj7
        (47, [47, 55, 59, 62], [55, 59, 62, 66], 2),  # 15: G/B (warm bridge lift)

        # === CHAPTER III (Bars 16..23): 庭院微风 — Tender Flute + Warm Cello & Silk Strings ===
        (48, [48, 55, 59, 64], [55, 59, 64, 67], 3),  # 16: Cmaj7
        (50, [50, 57, 60, 66], [57, 60, 66, 69], 3),  # 17: D9
        (47, [47, 54, 59, 62], [54, 59, 62, 66], 3),  # 18: Bm7
        (40, [40, 55, 59, 62], [52, 59, 62, 66], 3),  # 19: Em9
        (45, [45, 55, 60, 64], [55, 60, 64, 67], 3),  # 20: Am9
        (47, [47, 54, 59, 62], [54, 59, 62, 66], 3),  # 21: Bm7
        (48, [48, 55, 60, 64], [55, 60, 64, 67], 3),  # 22: Cmaj7
        (50, [50, 57, 60, 67], [57, 60, 62, 67], 3),  # 23: D11sus4 (quiet pause)

        # === CHAPTER IV (Bars 24..33): 纸上云影 — 10-Bar Weightless Interlude (No Bass on 24..28!) ===
        (40, [40, 55, 59, 62], [52, 59, 62, 67], 4),  # 24: Em7 (floating)
        (48, [48, 55, 59, 64], [55, 59, 64, 67], 4),  # 25: Cmaj7
        (43, [43, 55, 59, 62], [55, 59, 62, 66], 4),  # 26: Gmaj7
        (50, [50, 57, 62, 66], [57, 62, 66, 69], 4),  # 27: D6
        (45, [45, 52, 57, 60], [52, 57, 60, 64], 4),  # 28: Am7
        (41, [41, 53, 57, 64], [53, 57, 60, 64], 4),  # 29: Fmaj7 (sunbeam modal color!)
        (48, [48, 55, 60, 64], [55, 60, 64, 67], 4),  # 30: Cmaj7
        (45, [45, 55, 60, 64], [55, 60, 64, 67], 4),  # 31: Am9
        (50, [50, 55, 60, 62], [55, 60, 62, 67], 4),  # 32: D11sus4
        (50, [50, 57, 60, 66], [57, 60, 62, 66], 4),  # 33: D7 (gentle breath back home)

        # === CHAPTER V (Bars 34..45): 午后晴空 — 12-Bar Warm Ensemble Call-and-Response ===
        (43, [43, 55, 59, 62], [55, 59, 62, 66], 5),  # 34: Gmaj7
        (40, [40, 55, 59, 62], [52, 59, 62, 66], 5),  # 35: Em9
        (48, [48, 55, 59, 64], [55, 59, 64, 67], 5),  # 36: Cmaj7
        (50, [50, 57, 62, 66], [57, 62, 66, 69], 5),  # 37: D6
        (47, [47, 54, 59, 62], [54, 59, 62, 66], 5),  # 38: Bm7
        (40, [40, 55, 59, 64], [52, 59, 62, 67], 5),  # 39: Em7
        (45, [45, 55, 60, 64], [55, 60, 64, 67], 5),  # 40: Am9
        (47, [47, 55, 59, 62], [55, 59, 62, 67], 5),  # 41: G/B
        (48, [48, 55, 59, 64], [55, 59, 64, 67], 5),  # 42: Cmaj7
        (45, [45, 52, 57, 60], [55, 60, 64, 67], 5),  # 43: Am7
        (43, [43, 55, 59, 64], [55, 59, 62, 64], 5),  # 44: G6
        (50, [50, 57, 60, 67], [57, 60, 62, 67], 5),  # 45: D11sus4

        # === CHAPTER VI (Bars 46..55): 晚霞余韵 — 10-Bar Gentle Unwind -> Seamless Loop to Bar 0 ===
        (43, [43, 55, 59, 62], [55, 59, 62, 66], 6),  # 46: Gmaj7
        (48, [48, 55, 59, 64], [55, 59, 64, 67], 6),  # 47: Cmaj7
        (43, [43, 55, 59, 64], [55, 59, 64, 67], 6),  # 48: G6
        (40, [40, 55, 59, 62], [52, 59, 62, 66], 6),  # 49: Em9
        (48, [48, 55, 60, 62], [55, 60, 62, 67], 6),  # 50: Cadd9
        (47, [47, 54, 59, 62], [54, 59, 62, 66], 6),  # 51: Bm7
        (45, [45, 55, 60, 64], [55, 60, 64, 67], 6),  # 52: Am9
        (43, [43, 55, 59, 62], [55, 59, 62, 66], 6),  # 53: Gmaj7 (resting breath)
        (45, [45, 55, 60, 64], [55, 60, 64, 67], 6),  # 54: Am9
        (50, [50, 55, 60, 62], [55, 60, 62, 67], 6),  # 55: D11sus4 -> melts invisibly into Bar 0 Gmaj7!
    ]
    assert len(chords) == NUM_BARS

    # 1) Fingerpicked Nylon Guitar + Upright Bass + Harp Ripple + Silk Strings + Cello
    for bar, (bass, g_notes, h_notes, ch_id) in enumerate(chords):
        b0 = bar * 4.0

        # Upright bass: soft wooden roots, completely silent on bars 24..28 & 53..55 for weightless breathing
        if not (24 <= bar <= 28 or bar >= 53):
            vel_b = 42 if ch_id in (1, 6) else 46
            m.note(4, bass, vel_b + rng.randint(-2, 2), b0 + hum(0.012), 2.3)
            if ch_id in (2, 5) and bar % 2 == 1:
                fifth = bass + 7 if bass < 47 else bass - 5
                m.note(4, fifth, 34 + rng.randint(-2, 2), b0 + 2.5 + hum(0.016), 1.4)

        # Acoustic nylon guitar: bare-finger soothing textures tailored per chapter
        if ch_id == 1:
            # Sparse sunlit morning fingerpicking (lots of breathing air)
            pat = [(0.0, 0, 48, 2.4), (1.0, 1, 40, 1.9), (1.5, 2, 42, 1.8), (2.5, 3, 44, 1.8), (3.5, 2, 36, 1.1)]
            for off, gi, vel, dur in pat:
                m.note(0, g_notes[gi], vel + rng.randint(-2, 2), b0 + off + hum(), dur)
        elif ch_id in (2, 5):
            # Cozy unhurried acoustic folk-lullaby weave
            pat = [
                (0.0, 0, 50, 2.1), (0.5, 1, 38, 1.6), (1.0, 2, 42, 1.7),
                (1.5, 3, 44, 1.8), (2.5, 1, 40, 1.5), (3.0, 2, 42, 1.4), (3.5, 3, 38, 1.1)
            ]
            for off, gi, vel, dur in pat:
                m.note(0, g_notes[gi], vel + rng.randint(-2, 2), b0 + off + hum(), dur)
        elif ch_id == 3:
            # Gentle rolling chord cushion so flute & cello breathe clearly
            for idx, gp in enumerate(g_notes):
                m.note(0, gp, 44 - idx * 2 + rng.randint(-2, 2), b0 + idx * 0.08 + hum(0.01), 3.4)
            m.note(0, g_notes[2], 38 + rng.randint(-2, 2), b0 + 2.0 + hum(), 1.8)
            m.note(0, g_notes[3], 40 + rng.randint(-2, 2), b0 + 3.0 + hum(), 1.3)
        elif ch_id == 4:
            # Ultra-spacious meditative open arpeggios ("Clouds on Paper")
            pat = [(0.0, 0, 44, 3.2), (1.0, 2, 38, 2.4), (2.0, 3, 40, 2.1), (3.0, 1, 35, 1.5)]
            for off, gi, vel, dur in pat:
                m.note(0, g_notes[gi], vel + rng.randint(-2, 2), b0 + off + hum(0.018), dur)
        else:
            # Chapter VI unwind: gentle decelerating feel via sparser notes on last 3 bars
            if bar >= 53:
                for idx, gp in enumerate(g_notes):
                    m.note(0, gp, 42 - idx * 2 + rng.randint(-2, 2), b0 + idx * 0.14 + hum(0.012), 3.6)
            else:
                pat = [(0.0, 0, 45, 2.6), (1.0, 1, 38, 2.0), (2.0, 3, 41, 2.0), (3.0, 2, 36, 1.5)]
                for off, gi, vel, dur in pat:
                    m.note(0, g_notes[gi], vel + rng.randint(-2, 2), b0 + off + hum(), dur)

        # Delicate harp harmonic support (gentle alternating drops, never busy)
        if ch_id in (1, 4, 6) and bar % 2 == 0:
            m.note(1, h_notes[1] + 12, 36 + rng.randint(-2, 2), b0 + 0.5 + hum(), 2.6)
            m.note(1, h_notes[3] + 12, 34 + rng.randint(-2, 2), b0 + 2.5 + hum(), 2.2)
        elif ch_id == 3 and bar % 2 == 1:
            for idx, hp in enumerate([h_notes[0], h_notes[2], h_notes[3]]):
                m.note(1, hp + 12, 34 + idx, b0 + 2.0 + idx * 0.25 + hum(0.01), 2.1)
        elif ch_id == 5 and bar % 2 == 0:
            m.note(1, h_notes[2] + 12, 36 + rng.randint(-2, 2), b0 + 1.5 + hum(), 2.4)
            m.note(1, h_notes[0] + 12, 33 + rng.randint(-2, 2), b0 + 3.0 + hum(), 1.9)

        # Whisper-soft slow strings silk cushion ONLY during Chapters III & V (and quiet bar 29 Fmaj7 bloom)
        if ch_id in (3, 5) or bar in (29, 30):
            s_vel = 30 if ch_id == 4 else 34
            m.note(8, h_notes[0], s_vel, b0 + 0.08, 3.88)
            m.note(8, h_notes[2], s_vel - 2, b0 + 0.14, 3.80)

        # Warm solo cello low-mid singing pedal on Chapter III & second half of Chapter V
        if ch_id == 3 or (ch_id == 5 and bar >= 38):
            cello_p = bass + 12 if bass < 45 else bass
            m.breath_note(6, cello_p, 40 + rng.randint(-2, 2), b0 + 0.15, 3.55, swell_low=52, swell_peak=98)

    # 2) Rosewood Marimba — Gentle Wooden Storytelling Theme (Chapters I late hint, II, V & VI farewell)
    marimba_notes = [
        # Soft waking motif in Chapter I (Bars 4..7 — lets Bars 0..3 be pure guitar & harp!)
        (17.0, 71, 44, 1.3), (18.5, 74, 46, 1.6),                        # Bar 4: B4 D5
        (20.0, 72, 44, 1.9), (22.5, 71, 40, 1.4),                        # Bar 5: C5 B4
        (24.0, 67, 44, 1.5), (25.5, 69, 45, 1.4), (27.0, 71, 43, 1.2),   # Bar 6: G4 A4 B4
        (28.0, 74, 42, 2.8),                                             # Bar 7: D5 (open breath)

        # Chapter II (Bars 8..15): Warm wooden Atelier main lullaby
        (33.0, 74, 49, 1.1), (34.0, 76, 51, 1.5), (35.5, 74, 46, 0.7),   # Bar 8: D5 E5 D5
        (36.0, 71, 48, 2.1), (38.5, 74, 45, 1.4),                        # Bar 9: B4 D5
        (40.0, 76, 50, 1.5), (41.5, 79, 52, 1.5), (43.0, 78, 47, 1.1),   # Bar 10: E5 G5 F#5
        (44.0, 74, 48, 2.6),                                             # Bar 11: D5 (rest!)
        (48.5, 72, 47, 1.2), (50.0, 71, 46, 1.3), (51.5, 69, 46, 0.9),   # Bar 12: C5 B4 A4
        (52.0, 74, 49, 1.9), (54.0, 71, 46, 1.8),                        # Bar 13: D5 B4
        (56.0, 69, 46, 1.4), (57.5, 71, 48, 1.5), (59.0, 74, 47, 1.3),   # Bar 14: A4 B4 D5
        (60.0, 71, 45, 2.9),                                             # Bar 15: B4 (rest into flute)

        # Chapter V (Bars 34..39 & 42..44): Warm call-and-response with flute
        (136.5, 74, 50, 1.4), (138.0, 76, 52, 1.6),                      # Bar 34: D5 E5
        (140.0, 79, 52, 1.8), (142.0, 78, 48, 1.6),                      # Bar 35: G5 F#5
        (144.0, 76, 50, 1.9), (146.0, 74, 47, 1.8),                      # Bar 36: E5 D5
        (148.0, 71, 46, 2.7),                                            # Bar 37: B4 (flute answers on 38..41!)
        (168.5, 76, 48, 1.5), (170.0, 74, 46, 1.8),                      # Bar 42: E5 D5
        (172.0, 72, 46, 1.6), (173.5, 71, 44, 1.5), (175.0, 69, 44, 1.2),# Bar 43: C5 B4 A4
        (176.0, 71, 45, 2.6),                                            # Bar 44: B4

        # Chapter VI (Bars 46..51): Sweet gentle sunset echo before pure guitar/harp close
        (185.0, 74, 44, 1.5), (186.5, 71, 42, 1.8),                      # Bar 46: D5 B4
        (188.0, 76, 44, 1.9), (190.0, 74, 41, 1.7),                      # Bar 47: E5 D5
        (192.0, 71, 42, 2.8),                                            # Bar 48: B4 (open breath)
        (200.5, 72, 41, 1.5), (202.0, 74, 42, 1.8),                      # Bar 50: C5 D5
        (204.0, 71, 39, 2.6),                                            # Bar 51: B4 -> fades into silence
    ]
    for beat, pitch, vel, dur in marimba_notes:
        m.note(2, pitch, vel + rng.randint(-2, 2), beat + hum(0.012), dur)

    # 3) Soft Concert Flute — Airy Ghibli Breeze Solo (Chapters III & V answer only)
    flute_notes = [
        # Chapter III (Bars 16..23): Tender singing breeze through the studio window
        (65.0, 79, 46, 1.6), (66.5, 83, 48, 1.9),                        # Bar 16: G5 B5
        (68.5, 81, 47, 1.7), (70.5, 78, 45, 1.5),                        # Bar 17: A5 F#5
        (72.0, 74, 46, 2.5), (75.0, 76, 44, 1.2),                        # Bar 18: D5 E5
        (76.5, 71, 43, 2.8),                                             # Bar 19: B4 (long rest)
        (81.0, 72, 46, 1.5), (82.5, 76, 48, 1.6),                        # Bar 20: C5 E5
        (84.5, 78, 47, 1.7), (86.5, 74, 45, 1.6),                        # Bar 21: F#5 D5
        (88.5, 76, 48, 1.6), (90.5, 79, 49, 1.7),                        # Bar 22: E5 G5
        (92.5, 74, 43, 3.0),                                             # Bar 23: D5 (exhale)

        # Chapter V answer (Bars 38..41 & 44..45): Singing duet reply to marimba
        (152.5, 78, 46, 1.6), (154.0, 79, 48, 1.9),                      # Bar 38: F#5 G5
        (156.0, 83, 47, 2.1), (158.5, 79, 45, 1.5),                      # Bar 39: B5 G5
        (160.5, 76, 46, 1.8), (162.5, 74, 44, 1.6),                      # Bar 40: E5 D5
        (164.5, 74, 43, 2.9),                                            # Bar 41: D5 (breathe)
        (178.0, 79, 42, 2.1),                                            # Bar 44: G5 soft halo
        (180.5, 74, 40, 3.1),                                            # Bar 45: D5 gentle settle
    ]
    for beat, pitch, vel, dur in flute_notes:
        m.breath_note(5, pitch, vel + rng.randint(-2, 2), beat + hum(0.010), dur, swell_low=56, swell_peak=106)

    # 4) Woodland Clay Ocarina — Wistful Meditative Interlude (Chapter IV & subtle bar 52 sigh)
    ocarina_notes = [
        # Chapter IV (Bars 25..32): Weightless afternoon clouds drifting by
        (101.0, 76, 42, 1.9), (103.0, 79, 44, 1.5),                      # Bar 25: E5 G5
        (104.5, 74, 43, 2.8),                                            # Bar 26: D5 (open sky)
        (110.0, 78, 41, 1.8),                                            # Bar 27: F#5
        (112.0, 72, 42, 2.2), (114.5, 76, 43, 1.6),                      # Bar 28: C5 E5
        # Bar 29 (Fmaj7 Lydian sunshine!) — E5 -> A5 -> G5
        (116.5, 76, 43, 1.6), (118.0, 81, 45, 2.1),                      # Bar 29: E5 A5
        (120.5, 79, 44, 2.2), (123.0, 76, 41, 1.2),                      # Bar 30: G5 E5
        (124.5, 74, 42, 2.6),                                            # Bar 31: D5
        (129.0, 72, 40, 2.4),                                            # Bar 32: C5 (resolves softly)
        # Quiet twilight parting note in Chapter VI (Bar 52)
        (209.0, 76, 38, 2.3), (211.5, 74, 36, 2.5),                      # Bar 52->53: E5 D5
    ]
    for beat, pitch, vel, dur in ocarina_notes:
        m.breath_note(7, pitch, vel + rng.randint(-2, 2), beat + hum(0.012), dur, swell_low=54, swell_peak=102)

    # 5) Warm Felt Vibraphone — Whisper-Soft Glass Wind-Chime Harmonics (spaced generously across all 3 minutes)
    vibe_notes = [
        (6.0, 83, 34, 2.4), (14.5, 79, 34, 2.4), (22.0, 81, 32, 2.2), (30.5, 79, 34, 2.6),
        (38.0, 83, 36, 2.1), (46.5, 79, 35, 2.2), (54.5, 81, 35, 2.2), (62.5, 83, 34, 2.5),
        (78.5, 83, 33, 2.4), (94.0, 79, 34, 2.6),
        (98.0, 83, 33, 2.8), (106.5, 86, 31, 2.6), (118.5, 84, 33, 2.8), (131.0, 79, 33, 2.8),
        (142.5, 83, 36, 2.2), (150.5, 79, 35, 2.2), (166.5, 83, 34, 2.4), (182.0, 79, 34, 2.6),
        (194.5, 83, 32, 2.6), (206.5, 79, 31, 2.8), (214.5, 83, 30, 3.0), (221.5, 79, 30, 2.6),
    ]
    for beat, pitch, vel, dur in vibe_notes:
        m.note(3, pitch, vel + rng.randint(-2, 2), beat + hum(0.015), dur)

    # 6) Airy Harp Glissando Sweeps at Major Chapter Bridges + Seamless Loop Seam
    harp_sweeps = [
        (30.2, [59, 62, 67, 71, 74]),      # Into Chapter II
        (62.2, [60, 64, 67, 71, 76]),      # Into Chapter III (Flute)
        (94.2, [59, 62, 67, 71, 74]),      # Into Chapter IV (Clouds)
        (134.2, [57, 62, 66, 69, 74]),     # Into Chapter V (Ensemble)
        (182.2, [59, 62, 67, 71, 74]),     # Into Chapter VI (Twilight)
        (222.0, [55, 59, 62, 67, 71]),     # Soft dewdrop bridge gliding invisibly into Bar 0 Gmaj7!
    ]
    for start_b, notes in harp_sweeps:
        for i, p in enumerate(notes):
            m.note(1, p, 33 + i * 2, start_b + i * 0.22, 2.8)

    m.write(TMP_MID)
    print(f'Wrote MIDI: {TMP_MID} ({NUM_BARS} bars @ {BPM} BPM = {LOOP_SEC:.2f}s / {LOOP_SEC/60:.2f} min)')


def render_and_fold():
    # Render lush studio-sampled stereo WAV via FluidSynth
    subprocess.run([
        'fluidsynth', '-ni',
        '-F', TMP_RAW_WAV,
        '-r', str(SR),
        '-g', '0.72',
        '-R', '1', '-C', '1',
        '-o', 'synth.reverb.room-size=0.72',
        '-o', 'synth.reverb.damp=0.60',
        '-o', 'synth.reverb.width=0.90',
        '-o', 'synth.reverb.level=0.45',
        '-o', 'synth.chorus.level=0.20',
        SF2_PATH, TMP_MID
    ], check=True)

    with wave.open(TMP_RAW_WAV, 'rb') as wf:
        assert wf.getnchannels() == 2 and wf.getsampwidth() == 2 and wf.getframerate() == SR
        raw = wf.readframes(wf.getnframes())

    total_frames = len(raw) // 4
    loop_frames = int(round(LOOP_SEC * SR))
    assert total_frames > loop_frames, f'Raw wav too short: {total_frames} <= {loop_frames}'

    # Fold exact post-loop reverb/sustain tail onto [0 .. tail] for a 100% seamless loop seam
    samples = struct.unpack(f'<{total_frames * 2}h', raw)
    out = [0.0] * (loop_frames * 2)
    for i in range(loop_frames * 2):
        out[i] = float(samples[i])

    tail_frames = min(total_frames - loop_frames, int(5.5 * SR))
    fade_len = int(0.4 * SR)
    for f in range(tail_frames):
        fade = 1.0
        if f > tail_frames - fade_len:
            fade = max(0.0, (tail_frames - f) / fade_len)
        idx_dst = f * 2
        idx_src = (loop_frames + f) * 2
        out[idx_dst] += samples[idx_src] * fade
        out[idx_dst + 1] += samples[idx_src + 1] * fade

    # Soft, velvety healing mastering level (peak = 0.56 -> gentle, warm, zero listening fatigue!)
    peak = max(1.0, max(abs(x) for x in out))
    gain = (32767.0 * 0.56) / peak
    scaled = [max(-32767, min(32767, int(round(x * gain)))) for x in out]

    # Measure RMS dBFS and loop-seam continuity for QA verification
    rms = math.sqrt(sum((s / 32767.0) ** 2 for s in scaled) / len(scaled))
    rms_db = 20.0 * math.log10(max(1e-9, rms))
    seam_delta = max(abs(scaled[0] - scaled[-2]), abs(scaled[1] - scaled[-1])) / 32767.0

    packed = struct.pack(f'<{loop_frames * 2}h', *scaled)
    with wave.open(TMP_LOOP_WAV, 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(packed)

    # Warm pillowy acoustic EQ + compact stereo MP3 (48 kbps Joint Stereo: lush & fits WeChat 4 MB budget)
    subprocess.run([
        'ffmpeg', '-y', '-loglevel', 'error',
        '-i', TMP_LOOP_WAV,
        '-af', (
            'highpass=f=42,'
            'equalizer=f=210:t=q:w=1.1:g=1.6,'
            'equalizer=f=2600:t=q:w=1.3:g=-2.8,'
            'equalizer=f=5500:t=q:w=1.2:g=-2.2,'
            'lowpass=f=10500'
        ),
        '-c:a', 'libmp3lame', '-b:a', '48k', '-joint_stereo', '1', '-ar', '44100',
        OUT_MP3
    ], check=True)
    kb = os.path.getsize(OUT_MP3) / 1024
    print(
        f'Rendered piano-free healing BGM: {OUT_MP3} '
        f'({kb:.1f} KB, {LOOP_SEC:.2f}s seamless loop, RMS={rms_db:.1f} dBFS, seamDelta={seam_delta:.4f})'
    )


if __name__ == '__main__':
    build_song()
    render_and_fold()
