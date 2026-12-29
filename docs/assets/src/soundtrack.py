"""Writes the soundtrack of the promo: a calm pad of four chords, and a soft
bell where each scene starts. Usage: python3 soundtrack.py <out.wav>"""
import math
import struct
import sys
import wave

RATE = 44100
LENGTH = 24.8
# Four chords, one after the other, each held about six seconds.
CHORDS = [
    (0.0, [146.83, 220.00, 329.63, 369.99, 554.37]),   # D major 9
    (6.2, [123.47, 185.00, 293.66, 440.00, 554.37]),   # B minor 9
    (12.4, [98.00, 146.83, 246.94, 369.99, 440.00]),   # G major 9
    (18.6, [110.00, 164.81, 277.18, 369.99, 493.88]),  # A 6/9
]
FADE = 2.2
# A bell at the title and at the start of each scene.
BELLS = [(0.4, 880.00), (2.4, 739.99), (8.0, 880.00), (14.6, 587.33), (17.2, 659.25), (19.6, 739.99), (22.0, 1108.73)]


def chord_level(time, start, end):
    """How loud a chord is: it fades in over FADE seconds, and out as the next one fades in."""
    rise = min(1.0, max(0.0, (time - start + FADE / 2) / FADE))
    fall = min(1.0, max(0.0, (end - time + FADE / 2) / FADE))
    return (math.sin(rise * math.pi / 2) ** 2) * (math.sin(fall * math.pi / 2) ** 2)


def sample(time):
    left = right = 0.0
    for index, (start, notes) in enumerate(CHORDS):
        end = CHORDS[index + 1][0] if index + 1 < len(CHORDS) else LENGTH + FADE
        level = chord_level(time, start, end)
        if level <= 0.0:
            continue
        for position, pitch in enumerate(notes):
            # Higher notes are quieter. Two voices a little apart make it wide.
            gain = level * 0.2 / (1 + position * 0.55)
            swell = 0.82 + 0.18 * math.sin(2 * math.pi * (0.07 + position * 0.013) * time + position)
            left += gain * swell * (math.sin(2 * math.pi * pitch * 0.9985 * time) + 0.22 * math.sin(2 * math.pi * pitch * 2 * time))
            right += gain * swell * (math.sin(2 * math.pi * pitch * 1.0015 * time + 0.6) + 0.22 * math.sin(2 * math.pi * pitch * 2 * time + 0.9))
    for index, (start, pitch) in enumerate(BELLS):
        age = time - start
        if age < 0 or age > 5:
            continue
        ring = min(1.0, age / 0.012) * math.exp(-age * 1.5) * 0.16
        tone = math.sin(2 * math.pi * pitch * age) + 0.35 * math.sin(2 * math.pi * pitch * 2.01 * age) * math.exp(-age * 3)
        pan = 0.35 + 0.3 * (index % 2)
        left += ring * tone * (1 - pan)
        right += ring * tone * pan
    master = min(1.0, time / 1.2) * min(1.0, max(0.0, (LENGTH - time) / 3.0))
    return left * master, right * master


frames = [sample(n / RATE) for n in range(int(RATE * LENGTH))]
peak = max(max(abs(l), abs(r)) for l, r in frames)
scale = 0.5 / peak
with wave.open(sys.argv[1], 'wb') as out:
    out.setnchannels(2)
    out.setsampwidth(2)
    out.setframerate(RATE)
    out.writeframes(b''.join(struct.pack('<hh', int(l * scale * 32767), int(r * scale * 32767)) for l, r in frames))
print('peak before scaling', round(peak, 3))
