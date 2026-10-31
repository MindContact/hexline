# Hexline

Music tracker for the browser in the FastTracker 2 style. The first
instruments are the Commodore 64 SID, emulated by
[sidicio](https://github.com/MindContact/sidicio), and a sampler. Each track
is one monophonic channel; each instrument names the synth that plays it.

```bash
git submodule update --init   # lib/sidicio
npm run dev                   # http://localhost:8139/
npm test                      # engine tests in Node
npm run render -- out.wav     # demo song (or a .json song) to WAV
```

No build and no dependencies: plain ES modules. Design, data format,
effects are in [docs/design.md](docs/design.md) (Italian).

## License

[PolyForm Noncommercial 1.0.0](LICENSE) © MindContact | Roberto Luttino:
read, run, change and share it for noncommercial purposes. The library in
`lib/sidicio` is MIT.
