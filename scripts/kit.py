"""Cuts the recordings the licks need into one small file the app can load: src/audio/kit/.

    python3 scripts/kit.py [folder]

`folder` holds both recordings, and defaults to /home/user/sfzinstruments. To get them:

    git clone --filter=blob:none --no-checkout <address below> && git -C <name> checkout <commit below>

Needs ffmpeg and numpy. Takes about a minute. Gives the same sounds every time.

One file means one download, all there or not at all. MP3 adds a little silence at the start, and how much
is left after decoding depends on the phone. So the file opens with a sharp click, and every sound is
measured from that click, not from the start of the file. See src/audio/kit.ts.
"""

import json
import os
import subprocess
import sys

import numpy as np

SOURCES = [
    ("karoryfer.black-and-blue-basses", "https://github.com/sfzinstruments/karoryfer.black-and-blue-basses", "6e7d674cdb41be7a54dbccb15472401ad01099b9"),
    ("virtuosity_drums", "https://github.com/sfzinstruments/virtuosity_drums", "9f04cf9a734527edfbb0a4eee1f674e45bbf71bc"),
]
FOLDER = sys.argv[1] if len(sys.argv) > 1 else "/home/user/sfzinstruments"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/audio/kit")
BASS, DRUMS = (os.path.join(FOLDER, name, "Samples") for name, _, _ in SOURCES)

RATE = 44100
BIT_RATE = "128k"
NAMES = "c db d eb e f gb g ab a bb b".split()
# Fret 1 on the E string to fret 14 on the G string, as MIDI notes. A test checks that no lick goes outside it.
PITCHES = range(29, 58)
# The longest note is 4 sixteenths at 50 BPM, or the last note of Hear it. The rest is room to slide up.
NOTE_SECONDS = 1.6
DEAD_SECONDS = 0.09
# Each sound starts this long before its attack.
ATTACK = 0.004
CLICK_AT = 0.05
GAP = 0.03


def read(path):
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"], capture_output=True, check=True)
    return np.frombuffer(out.stdout, np.float32).astype(float)


def passed(x, low=0, high=1e9):
    """What is left between two frequencies."""
    n = len(x) + RATE // 10
    f = np.fft.rfftfreq(n, 1 / RATE) + 1e-6
    return np.fft.irfft(np.fft.rfft(x, n) / np.sqrt(1 + (low / f) ** 4) / np.sqrt(1 + (f / high) ** 4), n)[: len(x)]


def from_attack(x):
    first = int(np.argmax(abs(x) > 0.15 * abs(x).max()))
    before = int(ATTACK * RATE)
    return x[first - before :] if first >= before else np.concatenate([np.zeros(before - first), x])


def fade(x, start, end):
    x = x.copy()
    x[:start] *= np.linspace(0, 1, start)
    x[-end:] *= np.linspace(1, 0, end) ** 2
    return x


def pitch_of(x):
    x = x[int(0.25 * RATE) : int(0.75 * RATE)]
    c = np.fft.irfft(abs(np.fft.rfft(x - x.mean(), 1 << 17)) ** 2)[: RATE // 30]
    low = RATE // 260
    k = next(i for i in range(low, len(c) - 1) if c[i] > 0.9 * c[low:].max() and c[i] >= c[i - 1] and c[i] >= c[i + 1])
    a, b, d = c[k - 1 : k + 2]
    return RATE / (k + 0.5 * (a - d) / (a - 2 * b + d))


def for_a_phone(x):
    """Adds the overtones a phone speaker can play, and evens out the level. The player chose this sound."""
    quiet = RATE // 2
    x = passed(np.concatenate([np.zeros(quiet), x, np.zeros(quiet)]), 40)
    x = x * 0.8 + 1.4 * 0.12 * np.tanh(passed(x, 250, 3500) * 9)
    level = np.sqrt(passed(x**2, 0, 12).clip(1e-7))
    return (x * np.minimum(1, 0.13 / level) ** 0.45)[quiet:-quiet] * 1.5


def bass_note(midi):
    x = from_attack(read(f"{BASS}/babyblue/reg/babyblue_{NAMES[midi % 12]}{midi // 12}_f_rr1.wav"))
    # Exactly in tune, so the app only has to work in whole frets.
    ratio = 440 * 2 ** ((midi - 69) / 12) / pitch_of(x)
    assert abs(12 * np.log2(ratio)) < 0.6, f"{midi} is out by {12 * np.log2(ratio):.2f} frets"
    x = np.interp(np.arange(int(len(x) / ratio) - 2) * ratio, np.arange(len(x)), x)
    x = x[: int(NOTE_SECONDS * RATE)]
    assert len(x) == int(NOTE_SECONDS * RATE), f"{midi} is too short"
    return for_a_phone(fade(x * 0.11 / np.sqrt((x[: RATE // 2] ** 2).mean()), 30, int(0.05 * RATE)))


def dead_note(midi):
    x = from_attack(read(f"{BASS}/darkblack/ghost/darkblack_{NAMES[midi % 12]}{midi // 12}_ghost_f_rr1.wav"))[: int(DEAD_SECONDS * RATE)]
    return for_a_phone(fade(x * 0.3 / abs(x).max(), 20, int(0.05 * RATE)))


def drum(mics, peak, seconds, hat=False):
    tracks = [read(f"{DRUMS}/{path}.flac") * gain for path, gain in mics]
    x = from_attack(sum(t[: min(map(len, tracks))] for t in tracks))[: int(seconds * RATE)]
    if hat:
        x = passed(x, 300)
    return fade(x / abs(x).max() * peak * 0.8, 10, int(len(x) * 0.5))


def kick(take):
    return drum([(f"kickmic/kick/kickmic_kick_snoff_vl4_rr{take}", 1), (f"oh/kick/oh_kick_snoff_vl4_rr{take}", 0.5), (f"mid/kick/mid_kick_snoff_vl4_rr{take}", 0.5)], 0.6, 0.35)


def snare(hardness, peak):
    return drum([(f"snaremic/snare/snaremic_snare_center_vl{hardness}", 1), (f"oh/snare/oh_snare_center_vl{hardness}", 0.7), (f"mid/snare/mid_snare_center_vl{hardness}", 0.4)], peak, 0.45)


def hat(kind, hardness, take, peak, seconds):
    return drum([(f"oh/hh/oh_hh_{kind}_vl{hardness}_rr{take}", 1), (f"mid/hh/mid_hh_{kind}_vl{hardness}_rr{take}", 0.5)], peak, seconds, hat=True)


def main():
    for name, _, commit in SOURCES:
        have = subprocess.run(["git", "-C", os.path.join(FOLDER, name), "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
        assert have == commit, f"{name} is at {have}, not {commit}"

    # Several takes of each drum, so no two hits in a row are the same.
    sounds = {
        "kick": [kick(n) for n in (1, 2)],
        "snare": [snare(n, 0.55) for n in (28, 32)],
        "ghost": [snare(n, 0.08) for n in (4, 6)],
        "hat": [hat("closed", 3, n, 0.17, 0.25) for n in (1, 2, 3)],
        "softHat": [hat("closed", 2, n, 0.09, 0.25) for n in (1, 2, 3)],
        "openHat": [hat("open", 3, n, 0.18, 0.5) for n in (1, 2, 3)],
        "note": [bass_note(midi) for midi in PITCHES],
        "dead": [dead_note(midi) for midi in PITCHES],
    }

    click_at = int(CLICK_AT * RATE)
    click = 0.9 * np.hanning(45)
    sheet = [np.zeros(click_at - 22), click, np.zeros(RATE // 5)]
    at = sum(map(len, sheet))
    index = {}
    for name, takes in sounds.items():
        index[name] = []
        for x in takes:
            # Each sound fills the file's range, to keep the MP3's own noise low. `gain` puts its level back.
            peak = abs(x).max()
            index[name].append({"start": round((at - click_at) / RATE, 6), "length": round(len(x) / RATE, 4), "gain": round(peak / 0.85, 4)})
            gap = np.zeros(int(GAP * RATE))
            sheet += [x / peak * 0.85, gap]
            at += len(x) + len(gap)

    os.makedirs(OUT, exist_ok=True)
    file = os.path.join(OUT, "kit.mp3")
    # No tags or encoder name, so the file is the same each time.
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", BIT_RATE, "-map_metadata", "-1", "-fflags", "+bitexact", "-id3v2_version", "0", "-write_id3v1", "0", file], input=np.concatenate(sheet).astype(np.float32).tobytes(), check=True)
    with open(os.path.join(OUT, "index.json"), "w") as out:
        out.write("{\n")
        out.write(f'  "attack": {ATTACK},\n  "lowest": {PITCHES[0]},\n  "seconds": {round((at - click_at) / RATE, 3)},\n  "bytes": {os.path.getsize(file)},\n')
        out.write(",\n".join(f'  "{name}": [\n' + ",\n".join("    " + json.dumps(take) for take in takes) + "\n  ]" for name, takes in index.items()))
        out.write("\n}\n")
    print(f"{os.path.getsize(file) / 1000:.0f} kB, {at / RATE:.1f} seconds, {sum(map(len, sounds.values()))} sounds")


main()
