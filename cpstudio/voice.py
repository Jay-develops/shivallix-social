"""CuriosityPop studio: speak one reel's script and time every word.

Usage: python cpstudio/voice.py <reel> <engine: chatterbox|kokoro> [ref.wav]
Writes cpstudio/out/<reel>/voice.wav (48 kHz mono) and timing.json:
  {"engine", "dur", "lines": [{"id", "start", "end", "words": [[word, start, end], ...]}]}
Times are seconds from the start of the reel. Nothing here is posted anywhere.
"""
import difflib
import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 48000
LEAD = 0.35      # silence before the first line
TAIL = 1.2       # silence after the last line


def write_wav(path, x, sr):
    path.parent.mkdir(parents=True, exist_ok=True)
    x = np.clip(np.asarray(x, dtype=np.float32), -1, 1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((x * 32767).astype("<i2").tobytes())


def resample(x, sr, to=SR):
    if sr == to:
        return x
    n = int(round(len(x) * to / sr))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def trim(x, sr, thr=0.012, pad=0.04):
    env = np.convolve(np.abs(x), np.ones(int(sr * 0.01)) / int(sr * 0.01), "same")
    idx = np.where(env > thr)[0]
    if len(idx) == 0:
        return x
    a = max(0, idx[0] - int(pad * sr))
    b = min(len(x), idx[-1] + int(pad * 2 * sr))
    return x[a:b]


def speak_chatterbox(lines, ref):
    import torch
    real_load = torch.load
    torch.load = lambda *a, **k: real_load(*a, **{**k, "map_location": k.get("map_location") or "cpu"})
    from chatterbox.tts import ChatterboxTTS
    model = ChatterboxTTS.from_pretrained(device="cpu")
    out = []
    for line in lines:
        torch.manual_seed(11)
        kw = dict(exaggeration=line.get("exaggeration", 0.6), cfg_weight=line.get("cfg", 0.4))
        if ref:
            kw["audio_prompt_path"] = ref
        wav = model.generate(line["say"], **kw)
        x = wav.squeeze(0).detach().cpu().numpy().astype(np.float32)
        out.append(resample(trim(x, model.sr), model.sr))
        print(f"{line['id']} {len(out[-1]) / SR:5.2f}s  {line['say']}", flush=True)
    return out


def speak_kokoro(lines, voice="am_michael", speed=1.05):
    from kokoro import KPipeline
    pipe = KPipeline(lang_code="a")
    out = []
    for line in lines:
        parts = [np.asarray(r.audio.numpy() if hasattr(r.audio, "numpy") else r.audio, dtype=np.float32)
                 for r in pipe(line["say"], voice=voice, speed=speed) if getattr(r, "audio", None) is not None]
        x = np.concatenate(parts)
        out.append(resample(trim(x, 24000), 24000))
        print(f"{line['id']} {len(out[-1]) / SR:5.2f}s  {line['say']}", flush=True)
    return out


def norm(w):
    return re.sub(r"[^a-z0-9]", "", w.lower())


def word_times(model, x, say):
    """Times of the script's own words inside one line's audio (seconds from the line start)."""
    toks = say.split()
    x16 = resample(x, SR, 16000)
    segs, _ = model.transcribe(x16, language="en", word_timestamps=True, beam_size=5,
                               initial_prompt=say, vad_filter=False)
    heard = [(w.word.strip(), w.start, w.end) for s in segs for w in (s.words or [])]
    t = [None] * len(toks)
    sm = difflib.SequenceMatcher(a=[norm(a) for a in toks], b=[norm(h[0]) for h in heard], autojunk=False)
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            t[blk.a + k] = [heard[blk.b + k][1], heard[blk.b + k][2]]
    dur = len(x) / SR
    # fill gaps by sharing the time between known neighbours, in proportion to word length
    i = 0
    while i < len(toks):
        if t[i] is not None:
            i += 1
            continue
        j = i
        while j < len(toks) and t[j] is None:
            j += 1
        a = t[i - 1][1] if i > 0 else 0.05
        b = t[j][0] if j < len(toks) else dur - 0.05
        if b <= a:
            b = a + 0.12 * (j - i)
        wts = np.array([max(2, len(toks[k])) for k in range(i, j)], float)
        edges = a + (b - a) * np.concatenate([[0], np.cumsum(wts) / wts.sum()])
        for k in range(i, j):
            t[k] = [float(edges[k - i]), float(edges[k - i + 1])]
        i = j
    return [[toks[k], round(float(t[k][0]), 3), round(float(t[k][1]), 3)] for k in range(len(toks))]


def main():
    reel = sys.argv[1]
    engine = sys.argv[2]
    ref = sys.argv[3] if len(sys.argv) > 3 and Path(sys.argv[3]).exists() else None
    script = json.loads((HERE / "scripts" / f"{reel}.json").read_text())
    lines = script["lines"]
    clips = speak_chatterbox(lines, ref) if engine == "chatterbox" else speak_kokoro(lines)

    from faster_whisper import WhisperModel
    wm = WhisperModel("small.en", device="cpu", compute_type="int8")
    pos = LEAD
    parts = [np.zeros(int(LEAD * SR), np.float32)]
    info = []
    for line, x in zip(lines, clips):
        words = word_times(wm, x, line["say"])
        info.append({"id": line["id"], "start": round(pos, 3), "end": round(pos + len(x) / SR, 3),
                     "words": [[w, round(pos + a, 3), round(pos + b, 3)] for w, a, b in words]})
        parts.append(x)
        gap = 0.22 + float(line.get("pause", 0.2))
        parts.append(np.zeros(int(gap * SR), np.float32))
        pos += len(x) / SR + gap
    parts.append(np.zeros(int(TAIL * SR), np.float32))
    voice = np.concatenate(parts)
    peak = np.abs(voice).max() or 1
    voice = voice / peak * 0.89
    out = HERE / "out" / reel
    write_wav(out / "voice.wav", voice, SR)
    tim = {"engine": engine + ("+ref" if ref else ""), "dur": round(len(voice) / SR, 3), "lines": info}
    (out / "timing.json").write_text(json.dumps(tim, indent=1))
    print(f"{reel}: {tim['dur']:.2f}s with {tim['engine']}")


if __name__ == "__main__":
    main()
