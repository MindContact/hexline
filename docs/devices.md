# Device: l'interfaccia dei synth

Un **device** è un synth che Hexline può suonare (SID, AY/YM, sampler,
theremin, pad, drum kit, organo, Ottomila) oppure un **effetto** per i bus send e la
catena master (delay, riverbero, chorus, crusher, limiter). In futuro altri,
anche scritti da altri. Ogni strumento della song dice quale
device lo suona (`instrument.device`, es. `'sid'`). Questa pagina è il
contratto tra Hexline e un device: chi lo rispetta può aggiungere un synth
senza toccare il resto del programma.

## Dove sta un device

```
src/devices/
  index.js          registro dei device (gira nel worklet e in Node)
  editors.js        registro degli editor (gira nella pagina)
  <id>/
    device.js       il synth: puro calcolo, nessuna Web API
    editor.js       l'editor dello strumento (DOM)
    effect.js       per un effetto, al posto dei due sopra
lib/<libreria>/src/
    device.js       il synth, quando è un plugin a sé
    editor.js       il suo editor
```

Un synth è un **plugin**: due moduli, `device.js` per il thread audio e
`editor.js` per la pagina. Quasi tutti vivono in un repository a parte
(submodule in `lib/`), che fuori da Hexline si usa anche da solo, con un suo
worklet a più voci (vedi il README di ciascuno). Per aggiungerne uno: il
submodule e una riga in ciascuno dei due registri,

```js
import pad from '../../lib/tappeto/src/device.js';     // src/devices/index.js
import pad from '../../lib/tappeto/src/editor.js';     // src/devices/editors.js
```

più `registerDevice(pad)` e `registerEditor(pad)`. Un device può anche stare
qui, in `src/devices/<id>/`: è così per il SID, che usa il chip di sidicio.

| Device | Libreria |
|---|---|
| `sid` | `src/devices/sid/device.js` su `lib/sidicio` |
| `sampler` | `lib/campione` |
| `ay` | `lib/ayemme` |
| `theremin` | `lib/eterofono` |
| `pad` | `lib/tappeto` |
| `drums` | `lib/tamburo` |
| `tonewheel` | `lib/ruotafonica` |
| `ottomila` | `lib/ottomila` |

`device.js` gira **dentro l'AudioWorklet** e in Node (test, export WAV): non
può usare `window`, `document`, `fetch`, `atob` né altre Web API, solo
JavaScript puro. `editor.js` gira nella pagina e può usare il DOM.

## `device.js`: il descrittore

Il modulo esporta come default un oggetto:

```js
export default {
  api: 1,                 // versione dell'interfaccia (questa pagina)
  id: 'sid',              // uguale al nome della cartella e a instrument.device
  name: 'SID',            // nome per l'interfaccia
  tag: 'SID',             // etichetta corta (max 3 caratteri) nella lista strumenti
  channels: 1,            // 2 = stereo: render(left, right, n); default mono

  // Strumento nuovo con i valori di default. Dati JSON puri: finiscono nella
  // song, in IndexedDB e nei file .hxl. Hexline aggiunge `name` e `device`.
  createInstrument() { return { ... }; },

  // Preset di fabbrica, { name, ...dati }: compaiono nel menu preset
  // dell'editor. Fortemente consigliati: un device nasce con dei suoni.
  presets() { return [ ... ]; },

  // Comandi della colonna effetto che il device gestisce, per lettera.
  commands: {
    P: { name: 'pulse width', describe: (p) => `pulse width ${p << 4}` },
  },

  // Un'istanza per traccia, creata la prima volta che la traccia suona uno
  // strumento di questo device.
  create(sampleRate) { return new MyDevice(sampleRate); },
};
```

`createInstrument()` serve anche per le migrazioni: quando si apre una song
vecchia, i campi che mancano a uno strumento si prendono da qui. Un campo
nuovo con un buon default quindi non rompe le song esistenti.

## L'istanza: cosa chiama Hexline

Un'istanza suona **una nota alla volta** (una traccia è un canale
monofonico). Hexline la chiama sempre dallo stesso thread, in quest'ordine:
messaggi di riga → `tick` una volta per tick → `render` a blocchi.

| Metodo | Quando |
|---|---|
| `configure(track)` | alla creazione e quando cambiano le impostazioni della traccia (`track.model` ecc.). |
| `noteOn(instrument, pitch)` | nuova nota. `instrument` è l'oggetto dello strumento dalla song; `pitch` è la nota MIDI (C-4 = 60). Ripartono inviluppo e programmi dello strumento. |
| `noteOff()` | rilascio: l'inviluppo va in release, il suono si spegne da solo. |
| `command(letter, param)` | un comando della colonna effetto del device, al tick 0 della riga. `letter` è la lettera (`'P'`), `param` 0–255. |
| `tick(pitch)` | una volta per tick, sempre (anche a nota rilasciata). `pitch` è la nota MIDI **frazionaria** con arpeggio, slide e vibrato del pattern già applicati. Qui girano i programmi per tick dello strumento. |
| `render(buffer, n)` | scrivere `n` campioni mono in `buffer` (Float32Array), più o meno in [-1, 1]. Mai lasciare valori vecchi: se è muto, scrive zeri. Un device stereo (`channels: 2`) riceve `render(left, right, n)`. |

Volume della nota, volume e pan della traccia, mute e oscilloscopi li fa
Hexline dopo `render`: il device non deve occuparsene.

Le istanze di una traccia restano vive: se uno strumento SID segue uno
strumento sampler sulla stessa traccia, il sampler riceve `noteOff()` e
continua a essere renderizzato finché il suo rilascio finisce.

Il **panic** non chiede niente al device: Hexline butta via tutte le
istanze e ne crea di nuove. Un device non deve quindi gestirlo, e non può
bloccarlo.

## Comandi

Le lettere della colonna effetto sono divise così:

| Lettere | Di chi |
|---|---|
| `0`–`8`, `A`–`F`, `K` | Hexline (effetti FastTracker 2: pitch, volume, salti, tempo). |
| `9`, `G`–`J`, `L`–`Z` | del device dello strumento che suona sulla traccia. |

Lo stesso comando può voler dire cose diverse per device diversi (`P` è la
pulse width per il SID, per un altro synth potrebbe essere altro). La riga
di aiuto sopra il pattern mostra `describe(param)` del device dello
strumento della cella, o di quello corrente. Il registro rifiuta un device
che dichiara una lettera di Hexline.

Convenzioni dei device inclusi, da seguire se hanno senso anche per il
proprio: `Hxy` = accordo (nota + x + y semitoni, solo sulla riga della
nota), `9xx` = punto di partenza nel sample.

| Device | Comandi |
|---|---|
| SID | `P` pulse width, `W` forma d'onda/ring/sync, `L` cutoff, `R` filtro e risonanza, `U` attack/decay, `V` sustain/release |
| AY/YM | `N` periodo rumore, `Y` forma inviluppo (lo riavvia), `Z` rapporto inviluppo/nota |
| Sampler | `9` offset |
| Pad | `H` accordo |
| Tonewheel | `H` accordo, `S` rotary (00 lento, 01 veloce, 02 freno) |
| Ottomila | `H` accordo (una patch mono fa invece un glide tra le righe) |
| Theremin, Drums | nessuno |

## `editor.js`: l'editor dello strumento

```js
export default {
  id: 'sid',
  build(kit, instrument) { return [ /* elementi DOM */ ]; },
};
```

`build` restituisce gli elementi da mettere sotto il nome dello strumento.
`kit` dà controlli già collegati a undo, autosave e motore audio; ogni
`get`/`set` riceve lo strumento corrente:

| Metodo | Risultato |
|---|---|
| `kit.section(title, ...children)` | un riquadro con titolo |
| `kit.row(label, ...controls)` | una riga etichetta + controlli |
| `kit.range(label, min, max, step, get, set, show?)` | slider con valore |
| `kit.check(label, get, set)` | checkbox |
| `kit.select(label, options, get, set)` | menu; `options` = `[[valore, testo], ...]` |
| `kit.el(tag, props, ...children)` | crea un elemento qualsiasi |
| `kit.edit(target, fn)` | modifica a mano: `fn(instrument)`, un passo di undo per controllo |
| `kit.rebuild()` | ricostruisce l'editor (dopo modifiche alla struttura) |
| `kit.onRefresh(fn)` | `fn` viene chiamata quando lo strumento cambia da fuori (undo) |
| `kit.status(text)` | messaggio nella barra in alto |

Ogni controllo del kit è **mappabile via MIDI** senza lavoro da parte del
device: Hexline scopre quale campo dello strumento scrive il `set`
(facendolo girare su un Proxy che registra il percorso) e lo usa come
destinazione della mappatura. Funziona se `set` scrive un solo campo.

## Effetti

Un effetto sta in `src/devices/<id>/effect.js` e si registra in `index.js`
come i synth. Non ha editor: l'interfaccia la genera Hexline dai parametri
dichiarati, e così anche la mappatura MIDI.

```js
export default {
  api: 1,
  kind: 'effect',
  id: 'delay',
  name: 'Delay',
  params: [
    { id: 'time', name: 'Time ms', min: 1, max: 2000, step: 1, default: 375, unit: 'ms' },
    { id: 'sync', name: 'Sync', options: [[0, 'ms'], [1, 'rows']], default: 1 },
  ],
  create(sampleRate) { return new Delay(sampleRate); },
};
```

Anche un effetto può dichiarare `presets()`: `[{ name, ...valori dei parametri }]`.

| Metodo | Quando |
|---|---|
| `set(params, env)` | alla creazione e a ogni cambio: `params` = `{ id: valore }`, `env` = `{ bpm, speed, sampleRate }` (cambia anche con `Fxx`). |
| `process(left, right, n)` | elabora `n` campioni stereo **sul posto**. |
| `reset()` | svuota code e linee di ritardo. |

Sui bus send l'effetto riceve solo il segnale mandato dalle tracce e va
usato tutto "wet" (`mix` 1); il livello di ritorno è del bus. Nella catena
master lavora in serie sul mix.

## Test

Un device si prova in Node senza browser: si crea con `create(48000)`, si
chiama `noteOn` / `tick` / `render` e si guardano i campioni.
`test/devices.test.mjs` controlla **ogni device registrato** contro questo
contratto (descrittore, strumento JSON, preset che suonano, valori finiti,
silenzio dopo il rilascio): un device nuovo lo passa o sa cosa sistemare. Le
prove proprie di un synth stanno nella sua libreria. In
`test/effects.test.mjs` c'è un device "sonda" minimo che registra le
chiamate: è anche l'esempio più corto di device completo.
