# Hexline

Music tracker for the browser in the FastTracker 2 style. The instruments
are the Commodore 64 SID, emulated by
[sidicio](https://github.com/MindContact/sidicio), a sampler, the AY/YM
chip, a theremin, a pad, a drum kit, a tonewheel organ and a virtual analog
polysynth: each synth is a plugin, a library of its own in `lib/` with its
sound engine and its editor, usable outside Hexline too. Each track is one
monophonic channel; each instrument names the synth that plays it.

Patterns are written in the grid, from the keyboard, or as text: the **Text**
button shows the song in a small pattern language, one line per track
([docs/text.md](docs/text.md), Italian).

The **Roll** button shows a track as a piano roll: notes to draw, move and
stretch, their volume, and envelopes that move any slider of the track or of
an instrument along the pattern ([docs/roll.md](docs/roll.md), Italian).

`Ctrl+K` opens a command panel with everything by name, `F1` the help; the
line at the top describes what is under the cursor.

```
pattern 00 rows 64 step 4
  Bass  @Bass  | A2 . A3 . | F2 . G2 - |
  Pad   @Pad   | A3+C4+E4 . . . | F3+A3+C4 . . - |
```

```bash
git submodule update --init   # the libraries in lib/
npm run dev                   # http://localhost:8139/
npm test                      # engine tests in Node
npm run render -- out.wav     # demo song (or a .json song) to WAV
```

No build and no dependencies: plain ES modules. Design, data format,
effects are in [docs/design.md](docs/design.md), the interface of the synths
in [docs/devices.md](docs/devices.md) (Italian).

## License

[PolyForm Noncommercial 1.0.0](LICENSE) © MindContact | Roberto Luttino:
read, run, change and share it for noncommercial purposes. The library in
`lib/sidicio` is MIT.
