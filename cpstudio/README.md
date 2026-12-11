# CuriosityPop studio

Makes CuriosityPop "what's inside" reels in GitHub Actions: voice, 3D scenes (Blender, scripted), captions and music.

- `scripts/<reel>.json`: the narration, one line per shot, with the headline word, caption keywords and sound cues.
- `voice.py`: speaks the script (Chatterbox, matched to the channel's voice) and times every word.
- `blend/`: the 3D scenes (`lib.py` is the shared toolkit, one file per reel).
- `compose.py`, `music.py`: captions, headline words, logo, music, sound effects, loudness and checks.
- `run.json`: which reels to make, and whether as a quick preview or the final 1080x1920 version.

Nothing is posted or scheduled from here. The finished reels are artifacts of the workflow run.
