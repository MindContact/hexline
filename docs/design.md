# Hexline — progetto

Hexline è un music tracker per il browser, nello stile di FastTracker 2:
pattern di righe che scorrono dall'alto in basso, una colonna per traccia,
note e comandi scritti in esadecimale da tastiera. Il primo strumento è il
SID del Commodore 64, emulato da [sidicio](https://github.com/MindContact/sidicio);
gli altri synth (sampler, AY/YM, theremin, pad, drum kit, organo, il virtual
analog Ottomila) sono anch'essi librerie esterne, incluse nello stesso modo.
I pattern si scrivono nella griglia oppure come testo ([text.md](text.md)).

## Decisioni

| Tema | Scelta |
|---|---|
| Stack | ES modules puri, nessun framework, nessuna build. JSDoc dove servono i tipi. |
| Dipendenze | Librerie esterne come submodule git in `lib/`: sidicio (fissato a un tag) e una libreria per synth (`campione`, `ayemme`, `eterofono`, `tappeto`, `tamburo`, `ruotafonica`, `ottomila`; tabella in [devices.md](devices.md)). Niente npm a runtime: il sito è statico. |
| Repo | Pubblico su GitHub (`MindContact/hexline`), licenza PolyForm Noncommercial 1.0.0; online su hexline.mindcontact.io. Commit a nome del proprietario. Stato e roadmap in mc-games (`progetti/hexline/`). |
| Tracce | **Una traccia = un canale monofonico; uno strumento = un synth.** Lo strumento dice quale device lo suona (SID, sampler, …). Ogni traccia crea un device per tipo che incontra: uno strumento SID suona sul SID di quella traccia. Per più canali si aggiungono tracce. |
| Tempo | Modello FT2: `speed` (tick per riga) e `BPM`; frequenza dei tick = BPM × 2 / 5 Hz. 125 BPM = 50 Hz = un frame PAL, quindi le tabelle degli strumenti girano alla velocità di un player C64. |
| Storage | IndexedDB nel browser (autosave), file `.hxl` per salvare e scambiare. |

### Perché una traccia = un SID

* Ogni nota ha il suo filtro, il suo volume e il suo ring/sync senza
  rubare risorse alle altre tracce.
* Le due voci libere del chip servono allo strumento: la voce 3 fa da
  modulatore per ring modulation e hard sync della voce 1 (sul SID la voce 1
  è modulata dalla voce 3), con un rapporto di pitch impostabile nello
  strumento.
* Il volume della nota e il panning sono un guadagno digitale dopo il chip:
  più fine del volume master a 4 bit del SID e senza toccare il filtro.
* Costo: un chip con oversampling 4x è circa l'1% del tempo reale su un
  core (misurato in Node). 16 tracce stanno larghe.

## Architettura

```
UI (main thread)                     AudioWorklet 'hexline'
 ├ pattern editor (canvas)    ──►     Engine
 ├ order list, strumenti               ├ Replayer: order → pattern → riga → tick
 ├ storage (IndexedDB, file)           ├ Device per traccia (SidDevice → SidChip)
 └ tastiera, trasporto        ◄──      └ Mixer: volume, pan, master
        posizione di riproduzione
```

* `src/engine/` è puro calcolo, senza Web API: gira nel worklet e in Node.
  In Node servono i test (render offline con hash di riferimento) e
  l'export WAV.
* Il **Replayer** conosce song, pattern ed effetti generici (pitch,
  volume, salti). Non sa quale chip c'è sotto.
* Un **Device** è un synth monofonico (SID, sampler, …). Ogni device è un
  plugin (synth ed editor, quasi tutti librerie in `lib/`) e rispetta un'interfaccia comune, pensata anche
  per device scritti da altri: **contratto completo in
  [devices.md](devices.md)**. Ogni traccia crea un device per tipo, la
  prima volta che un suo strumento suona; la nota passa al device dello
  strumento corrente, gli altri finiscono il rilascio.
* Il **Mixer** applica volume della nota, volume e pan della traccia
  (equal power), mute/solo e guadagno master, con rampa per evitare click.

## Modello dati

Una song è JSON puro:

```js
{
  format: 'hexline', version: 1,
  title: '', author: '',
  speed: 6, bpm: 125,
  tracks: [{ name, model: 6581, volume: 1, pan: 0 }],   // model: chip dei suoi strumenti SID
  instruments: [ /* indice 0 = strumento 1 nel pattern */ ],
  patterns: [{ rows: 64, tracks: [[cella, ...], ...], envelopes: [ /* roll.md */ ] }],
  orders: [0, 1, 0, 2],
  restart: 0,
}
```

Una **cella** è `[nota, strumento, volume, effetto, parametro]`; `-1` vuol
dire vuoto in ogni campo.

| Campo | Valori |
|---|---|
| nota | 0–95 = C-0…B-7 (C-4 = MIDI 60), 96 = note off (`===`) |
| strumento | 1–255 (`01`…`FF`) |
| volume | 0x00–0x40 |
| effetto | 0–35 = cifra `0`…`9`, `A`…`Z` |
| parametro | 0x00–0xFF |

### Strumento SID

```js
{
  name: 'Bass', device: 'sid',
  adsr: [0, 9, 0, 0],               // 0–15 come sul chip
  wave: [[PULSE, 0, false], ...],   // tabella per tick: [onda, nota, assoluta]
  waveLoop: -1,                     // indice a cui torna la tabella, -1 = tieni l'ultima
  pw: 0x800, pwSpeed: 0, pwMin: 0x100, pwMax: 0xf00,  // sweep della pulse width
  filter: null | { cutoff, resonance, mode, speed, min, max },
  ring: false, sync: false, modPitch: 0,   // voce 3 modulatore, offset in semitoni
  vib: [delay, depth, speed],       // vibrato dello strumento
}
```

La tabella d'onda (alla GoatTracker) fa arpeggi, attacchi di rumore e
batterie: ogni tick legge una riga, `nota` è un offset in semitoni oppure
una nota assoluta se il terzo valore è vero.

### Strumento sampler

```js
{
  name: 'Pluck', device: 'sampler',
  sample: { id, name, rate: 44100, data, loopMode, loopStart, loopEnd },
  root: 60,                 // nota MIDI che suona alla frequenza originale
  fine: 0,                  // centesimi di semitono
  volume: 1,
  env: [0, 0, 1, 80],       // attack ms, decay ms, sustain 0–1, release ms
}
```

* `data`: PCM mono 16 bit in base64 dentro il JSON della song (encoder
  proprio: nel worklet non c'è `atob`). Così la song resta un solo JSON in
  IndexedDB e nel `.hxl`; il PCM decodificato è in cache per `id`.
* Caricamento: qualsiasi file audio che il browser decodifica, mixato mono a
  44,1 kHz, al massimo 30 s. Un nuovo strumento sampler parte con una corda
  pizzicata generata (Karplus-Strong su C-4), così suona subito.
* Loop: spento, avanti, ping-pong; punti in frame.
* Rilanciare una nota mentre suona fa un crossfade di 4 ms, senza click.
* Il motore (`SamplerVoice`) e il device stanno nella libreria
  `lib/campione`; qui resta l'editor.

## Effetti

Colonna effetto `x` + parametro `yy` (o `xy` per due nibble). I comandi
`0`–`F` seguono FastTracker 2; le altre lettere sono del device.

| Cmd | Effetto |
|---|---|
| `0xy` | arpeggio: nota, +x, +y semitoni, un passo per tick |
| `1xx` | portamento su, xx sedicesimi di semitono per tick |
| `2xx` | portamento giù |
| `3xx` | tone portamento verso la nota della cella (00 = velocità precedente) |
| `4xy` | vibrato, velocità x, profondità y (ottavi di semitono) |
| `8xx` | pan della traccia, 00 sinistra, 80 centro, FF destra |
| `9xx` | sampler: parte xx × 256 frame dentro il sample |
| `Axy` | volume slide, su x / giù y per tick |
| `Bxx` | salto alla posizione xx dell'order list |
| `Cxx` | volume della nota, 00–40 |
| `Dxx` | fine pattern, riparte alla riga xx del pattern successivo |
| `E1x`/`E2x` | fine portamento su/giù (una volta, x sedicesimi) |
| `E9x` | ri-attacca la nota ogni x tick |
| `EAx`/`EBx` | fine volume slide su/giù |
| `ECx` | taglia la nota (note off) al tick x |
| `EDx` | ritarda la nota di x tick |
| `Fxx` | xx < 20: speed (tick per riga); xx ≥ 20: BPM |
| `Kxx` | note off al tick xx |

Comandi del SID:

| Cmd | Effetto |
|---|---|
| `Pxx` | pulse width = xx × 16 (ferma lo sweep dello strumento) |
| `Wxy` | forma d'onda: y = bit onda (1 tri, 2 saw, 4 pulse, 8 noise), x = 1 ring, 2 sync |
| `Lxx` | cutoff del filtro = xx × 8, accende il filtro |
| `Rxy` | filtro: x = modo (1 LP, 2 BP, 4 HP, 0 spento), y = risonanza |
| `Uxy` | attack x, decay y |
| `Vxy` | sustain x, release y |

## Storage e file

* **IndexedDB** (`hexline` db): store `songs` con la song e metadati
  (titolo, data di modifica). Autosave con ritardo dopo ogni modifica.
  All'avvio si chiede `navigator.storage.persist()`.
  localStorage non va: circa 5 MB, sincrono, solo stringhe; i sample
  futuri sono binari.
* **File `.hxl`**: la song in JSON compresso gzip (`CompressionStream`).
  Il campo `version` permette le migrazioni. Su Chromium "Salva" sovrascrive
  il file tramite File System Access API; altrove si scarica.
* **Export WAV**: render offline con lo stesso Engine.
* **Più avanti**: import `.sng` di GoatTracker; `.xm`/`.mod` quando ci sarà
  un device sampler; export `.sid` (richiede un player 6502).

## UI

Pannelli in stile FT2 con grafica propria: in alto trasporto, song e order
list; a destra la lista strumenti; al centro il pattern editor su canvas
(font monospazio, cursore, riga in riproduzione centrata). Il pulsante
**Text** mette al suo posto la vista testo: gli stessi pattern scritti in un
piccolo linguaggio, una riga per traccia ([text.md](text.md)).

Tastiera:

| Tasto | Azione |
|---|---|
| `Z S X D C V G B H N J M` / `Q 2 W 3 E R 5 T 6 Y 7 U I` | note, due ottave dall'ottava corrente |
| `1` (colonna nota) | note off |
| `0`–`9`, `A`–`F` | cifre esadecimali nelle altre colonne (lettere `G`–`Z` nella colonna effetto); il cursore passa alla cifra successiva del campo e, dopo l'ultima, scende di `step` righe |
| frecce, `Tab`/`Shift+Tab`, `PgUp`/`PgDn`, `Home`/`End` | movimento |
| `Canc` | svuota il campo (`Shift+Canc` la cella) |
| `Spazio` | stop, oppure attiva/disattiva la modalità edit |
| `Invio` | play della song dalla posizione corrente |
| `Ctrl+Invio` | play del pattern corrente |
| `Ctrl+↑/↓` | ottava |
| `Ctrl+←/→` | strumento corrente |
| `-` / `=` | edit step |
| `[` / `]` | posizione nell'order list |
| `Shift+frecce` | selezione a blocchi; `Ctrl+C/X/V` copia, taglia, incolla |
| `Ctrl+Shift+↑/↓` / `←/→` | trasponi semitono / ottava |
| `Ins` / `Backspace` | inserisci / cancella riga nella traccia |
| `Ctrl+I` | interpola la colonna volume o parametro tra la prima e l'ultima riga del blocco |
| `Ctrl+Z` / `Ctrl+Y` | undo / redo |
| clic sull'intestazione traccia | mute (`Shift`+clic: solo) |

Dopo un clic su slider, checkbox o pulsanti i tasti tornano al pattern
editor: si può muovere un parametro dello strumento e suonarlo subito con la
tastiera. Ogni intestazione di traccia ha un oscilloscopio e un VU (dopo
volume e mute); in alto una riga descrive l'effetto sotto il cursore.

Alcuni tasti (F5, Ctrl+W, Ctrl+T) il browser non li cede: per questo le
scorciatoie usano combinazioni sicure.

### Comandi, aiuto, informazioni

* **Pannello comandi** (`Ctrl+K`, pulsante Commands): tutto ciò che Hexline
  fa, per nome; si scrive qualche lettera (anche in italiano), frecce e
  Invio. L'elenco è in `src/ui/commands.js` e si costruisce all'apertura, così
  segue device e demo.
* **Piano roll** (pulsante Roll): una traccia del pattern come note su una
  tastiera, con una corsia per il volume delle note o per un inviluppo, cioè
  uno slider della traccia o dello strumento disegnato lungo il pattern, che
  il motore segue mentre suona. Tutto in [roll.md](roll.md).
* **Brani** (pulsante Songs…): i brani salvati nel browser e i demo in due
  schede, con un campo di ricerca su titolo, stile, genere e BPM; i demo
  sono raggruppati per stile (`style` in `src/demos/index.js`). Frecce per
  muoversi, Tab cambia scheda, Invio apre. Sta in `src/ui/songs.js`.
* **Aiuto in linea**: la riga in alto descrive ciò che sta sotto il cursore,
  la colonna o l'effetto nella griglia (`src/ui/effects-help.js`), il token
  nella vista testo (`src/text/describe.js`).
* **Help** (`F1`): tasti della griglia, colonna effetto, comandi dei device,
  linguaggio della vista testo, tutto generato dalle stesse tabelle del
  programma (`src/ui/help.js`).
* **About**: cos'è Hexline, le librerie di cui è fatto, la licenza
  (`src/ui/about.js`).
