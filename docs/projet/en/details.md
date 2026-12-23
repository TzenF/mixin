# Mixin: the thoughtful details

*Version française : [details.md](../details.md)*

What is not obvious at first glance, but was designed on purpose. Each point names the code that does it.

## The record, made of the data

- **A set's cover is its Camelot wheel.** Each track colours its slice of the record with the hue of its key, in
  set order (`shared/iris.ts`, `shared/iris-disc/`). Two different sets never get the same record, and a set that
  stays in the same keys shows at a glance.
- **One hue = one key, everywhere.** Two neighbouring keys on the wheel get neighbouring hues; major (B) is lighter
  than minor (A). The same colour is used on the record, the written key, the track number and the wheel's dots
  (`shared/key-label/`).
- **A set's big record can be read** (`shared/set-disc/`): one bar per track whose length follows its BPM, a
  zigzag scratch at every tempo jump, and the set's name engraved around the label.
- **The record turns to bring the current track under the tonearm.** Clicking a slice shows that track in the
  list, which lights up for a moment; the record can also be driven with the keyboard.
- **The light behind each page** takes the most common hue of what it shows, then the hue of the track playing
  (`shared/hero/`).
- **When scrolling**, the title folds into a thin bar under the menu, with a small record that spins while music
  plays.

## Reading a set without opening anything

- **Only tempo raises a warning (⚠).** A distant key is information, in grey. This choice comes from a measurement
  on four real sets: 69 transitions out of 112 broke the key rule alone, and still sounded good; tempo was within
  tolerance 92 to 97 % of the time.
- **A set's name takes the largest size** that keeps its longest word on one line, and breaks after a "/" rather
  than in the middle of a word (`shared/set-title.ts`).
- **The BPM curve can be edited by hand**: dragging a point reorders the set, with the keyboard too; new
  transitions are drawn dotted until reload, because the rule is only written in SQL and the front end never
  recomputes it.
- **"Undo" survives a reload**: the last state is kept on the server, and undoing a second time redoes.

## Measurements rather than assumptions

- **The "swap major/minor" button** exists because the feasibility tests showed Essentia's typical error: on 9
  checked tracks, the root note was right 9 times but the mode (major or minor) confirmed only 6 times. One click
  fixes the most common case. Nine tracks are enough to see the flaw, not to claim a success rate: accuracy on a large
  number of tracks has not been measured.
- **A correction never overwrites the measurement**: each source keeps its row, and the value shown is picked when
  read. Removing a correction brings back the original measurement.
- **Audio is never kept**: the 30-second preview is analysed then deleted, only the numbers remain.

## Listening

- **The video follows from page to page** without stopping.
- **A track's video is searched on first listen, then kept**; if it is blocked, the next one is tried
  (`backend/app/services/video_search.py`).
- **The player reminds you that BPM and key do not come from YouTube.**

## The demo

- **The demo's transitions are computed by the real SQL**, in advance, for six BPM tolerances: the demo cannot lie
  about what the application does.
- **Each response of the fake server is compared with the real API**, field by field: renaming a field on the server
  makes the CI fail.
- **What is missing stays visible, greyed out, with its real reason** (legal, or "local version"), and the
  Explorer and the Spotify import have a preview page with a real screenshot.
- **The demo's tempo and key were taken from personal audio files**, not from a streaming service.

## The code

- **The mixing rule is written only once**, in two SQL functions; the API, the suggestions and the demo call it.
- **No hard-coded colour or size** in components: everything comes from tokens and mixins, and each component stays
  under 4 kB of style.
- **No charting library**: the curve, the wheel and the records are hand-drawn in SVG.
- **Fonts are served by the site**, without Google Fonts, under the OFL licence.
