"""Narration: Kokoro TTS -> timing map.

Reads timing/script.json, synthesises every line separately (so line
boundaries are exact), lays the lines out on the film's timeline with the
scripted silences, and estimates word-level timestamps inside each line by
distributing phoneme counts and snapping word boundaries to energy minima.

Outputs
  public/audio/narration.wav   the narration track (48 kHz mono)
  timing/narration.json        acts, lines and words with times in seconds
  out/subtitles.srt            subtitles

Run with the TTS venv:  /home/user/tts/venv/bin/python scripts/narrate.py
The voice is swappable: replace synth() with any TTS that returns audio.
"""
import json, os, re, sys
import numpy as np
import soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TTS = os.environ.get('TTS_DIR', '/home/user/tts')
SR_OUT = 48000

script = json.load(open(os.path.join(ROOT, 'timing/script.json')))

from kokoro_onnx import Kokoro
kokoro = Kokoro(os.path.join(TTS, 'kokoro-v1.0.onnx'), os.path.join(TTS, 'voices-v1.0.bin'))

def synth(text):
    audio, sr = kokoro.create(text, voice=script['voice'], speed=script['speed'], lang='en-us', trim=True)
    audio = np.asarray(audio, dtype=np.float32)
    # resample to 48k (linear is fine for speech at this ratio, then light smoothing)
    n = int(round(len(audio) * SR_OUT / sr))
    x = np.interp(np.linspace(0, len(audio) - 1, n), np.arange(len(audio)), audio).astype(np.float32)
    # 8 ms fades so cuts never click
    f = int(0.008 * SR_OUT)
    x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    return x

def word_times(text, audio, start):
    words = re.findall(r"[A-Za-z0-9'’]+[^\sA-Za-z0-9]*", text)
    if not words:
        return []
    try:
        ph = [max(1, len(kokoro.tokenizer.phonemize(re.sub(r"[^A-Za-z0-9'’ ]", '', w), 'en-us'))) for w in words]
    except Exception:
        ph = [max(1, len(re.sub(r'[^A-Za-z]', '', w))) for w in words]
    # punctuation adds a pause share
    weight = np.array([p + (3 if re.search(r'[,.:;!?]$', w) else 0) for p, w in zip(ph, words)], float)
    dur = len(audio) / SR_OUT
    edges = np.concatenate([[0], np.cumsum(weight) / weight.sum() * dur])
    # snap inner boundaries to the quietest 10 ms within +-80 ms
    env = np.sqrt(np.convolve(audio ** 2, np.ones(480) / 480, mode='same'))
    for i in range(1, len(edges) - 1):
        c = int(edges[i] * SR_OUT); r = int(0.08 * SR_OUT)
        lo, hi = max(0, c - r), min(len(env) - 1, c + r)
        if hi > lo:
            edges[i] = (lo + int(np.argmin(env[lo:hi]))) / SR_OUT
    edges = np.maximum.accumulate(edges)
    return [{'w': re.sub(r'[^\w\'’]+$', '', w), 'raw': w, 'start': round(start + edges[i], 3), 'end': round(start + edges[i + 1], 3)} for i, w in enumerate(words)]

timeline = []
acts_out = []
t = 0.0
for act in script['acts']:
    act_start = t
    t += act['lead']
    lines = []
    for ln in act['lines']:
        a = synth(ln['text'])
        d = len(a) / SR_OUT
        timeline.append((t, a))
        lines.append({'id': ln['id'], 'text': ln['text'], 'start': round(t - act_start, 3), 'end': round(t + d - act_start, 3),
                      'words': [dict(w, start=round(w['start'] - act_start, 3), end=round(w['end'] - act_start, 3)) for w in word_times(ln['text'], a, t)],
                      'added': bool(ln.get('added'))})
        print(f"{act['id']} {ln['id']:12s} {d:5.2f}s  {ln['text']}", file=sys.stderr)
        t += d + ln['after']
    t += act['tail']
    acts_out.append({'id': act['id'], 'start': round(act_start, 3), 'duration': round(t - act_start, 3), 'lines': lines})

total = t
track = np.zeros(int(np.ceil(total * SR_OUT)) + SR_OUT, np.float32)
for start, a in timeline:
    i = int(round(start * SR_OUT)); track[i:i + len(a)] += a
peak = np.max(np.abs(track)) or 1
track *= 0.89 / peak
os.makedirs(os.path.join(ROOT, 'public/audio'), exist_ok=True)
sf.write(os.path.join(ROOT, 'public/audio/narration.wav'), track[: int(total * SR_OUT)], SR_OUT, subtype='PCM_16')
json.dump({'voice': script['voice'], 'speed': script['speed'], 'total': round(total, 3), 'acts': acts_out},
          open(os.path.join(ROOT, 'timing/narration.json'), 'w'), indent=1)

# Subtitles: one cue per line, split at ~42 characters on word boundaries.
def ts(s):
    h = int(s // 3600); m = int(s % 3600 // 60); sec = s % 60
    return f"{h:02d}:{m:02d}:{int(sec):02d},{int(round((sec - int(sec)) * 1000)) % 1000:03d}"
cues = []
for act in acts_out:
    for ln in act['lines']:
        words = ln['words']; chunk = []
        for w in words:
            chunk.append(w)
            if len(' '.join(x['w'] for x in chunk)) > 42 and w is not words[-1] and len(chunk) > 3:
                cues.append((act['start'] + chunk[0]['start'], act['start'] + chunk[-1]['end'], chunk)); chunk = []
        if chunk:
            cues.append((act['start'] + chunk[0]['start'], act['start'] + ln['end'], chunk))
os.makedirs(os.path.join(ROOT, 'out'), exist_ok=True)
with open(os.path.join(ROOT, 'out/subtitles.srt'), 'w') as f:
    for i, (a, b, chunk) in enumerate(cues, 1):
        # text from the original line, so punctuation is preserved
        f.write(f"{i}\n{ts(a)} --> {ts(b + 0.25)}\n{' '.join(x['raw'] for x in chunk)}\n\n")
print(f"total {total:.1f}s", file=sys.stderr)
