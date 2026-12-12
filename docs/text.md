# La vista testo: i pattern scritti come testo

Il pulsante **Text** mette al posto della griglia un editor di testo: la song
si legge e si scrive in un piccolo linguaggio, una riga per traccia. Il
modello resta la song di sempre ([design.md](design.md)): il testo è scritto
dalla song quando la vista si apre o quando la song cambia altrove (griglia,
undo, una song aperta), e ogni modifica che si legge senza errori è applicata
alla song. Play, undo, autosave, file `.hxl` ed export WAV sono gli stessi
della griglia; i suoni restano negli strumenti, che il testo chiama per nome.

```
song "First Light" by "Hexline"
tempo 125 speed 6
order 00 01 00 02 restart 00

pattern 00 rows 64 step 4
  Bass  @Bass       | A2 . A3 . | F2 . G2 - |
  Lead  @"Tri lead" | E5 . . .  | C5 D5:20 E5 . |
  3     @Pad        | A3+C4+E4 . . . | F3+A3+C4 . . - |
  4     @Kit        (C4 . F#4 .)*4
```

## Parole chiave

Ogni parola chiave ha una gemella italiana; si possono mescolare.

| Inglese | Italiano | Dove |
|---|---|---|
| `song` | `brano` | titolo della song |
| `by` | `di` | autore, dopo il titolo |
| `tempo` | `bpm` | BPM |
| `speed` | `velocita` | tick per riga |
| `order` | `ordine` | lista degli ordini |
| `restart` | `riparti` | posizione da cui la song riparte |
| `pattern` | `motivo` | apre un pattern |
| `rows` | `righe` | lunghezza del pattern |
| `step` | `passo` | righe occupate da ogni token |

## La song

| Riga | Significato |
|---|---|
| `song "Title" by "Author"` | Titolo e autore. Facoltativa, come ogni riga: ciò che il testo non dice resta com'è nella song. |
| `tempo 125 speed 6` | BPM (32–255) e tick per riga (1–31). A 125 BPM e speed 6 una riga è un sedicesimo. |
| `order 00 01 00 02 restart 00` | La lista degli ordini: numeri di pattern in esadecimale, come nel pannello Orders, e la posizione da cui la song riparte. |
| `# comment` | Da `#` o `//` alla fine della riga. Il `#` deve seguire uno spazio o aprire la riga: `C#4` è una nota. |

## I pattern

| Riga | Significato |
|---|---|
| `pattern 00 rows 64 step 4` | Apre un pattern (numero in esadecimale). `rows`: la sua lunghezza; se manca, quella della traccia più lunga. `step`: righe occupate da ogni token; 1 se manca. Le righe sotto, una per traccia, **sostituiscono tutto il pattern**; i pattern che il testo non nomina non sono toccati. Un numero nuovo crea il pattern. |
| `1 @Bass \| A2 . A3 . \|` | Una riga di traccia: la traccia (il suo numero da 1, o il suo nome, tra virgolette se ha spazi), poi un token per passo. Altre righe per la stessa traccia continuano da dove è finita l'ultima. |

## I token

| Token | Significato |
|---|---|
| `C4  C#4  Db4  C-4` | Una nota, ottave da 0 a 7 (`C4` è il `C-4` della griglia, MIDI 60). |
| `.` | Niente su questo passo: la nota di prima continua a suonare. |
| `-` | Note off (anche `===` o `off`). |
| `@Bass  @"Warm pad"  @0A` | Lo strumento delle note che seguono su questa traccia, per nome o per il suo numero esadecimale nella lista Instruments. Non occupa un passo. `@.` vuol dire nessuno: la nota suona con lo strumento che la traccia aveva già, senza riportarne il volume al massimo. |
| `C4@Lead` | Una sola nota con un altro strumento. |
| `C4:20` | Colonna volume, esadecimale da 00 a 40. |
| `C4!P80  .!A0F` | Colonna effetto: la lettera del comando e due cifre esadecimali ([design.md](design.md) § Effetti, [devices.md](devices.md) § Comandi). Su un punto è un effetto senza nota. |
| `C4+E4+G4` | Un accordo, sugli strumenti il cui device ha il comando `H` (pad, organo, Ottomila): la prima nota, poi fino a due note sopra di lei, a 15 semitoni al massimo. Usa la colonna effetto. |
| `\|` | Una stanghetta. Non cambia niente; una battuta di lunghezza diversa dalle altre della riga è segnalata. |
| `/8` | Da qui in poi, su questa riga, un token occupa 8 righe. |
| `(A2 . A3 .)*4` | Ripete ciò che sta tra parentesi; le parentesi si possono annidare. |

Uno strumento con lo stesso nome di un altro si chiama per numero; una
traccia con il nome di fabbrica (`Track 1`) o con un nome ripetuto, pure.

## Errori e segnalazioni

Sotto l'editor c'è l'elenco di ciò che non torna, con la riga; un clic porta
lì. Con un **errore** (una nota che non esiste, uno strumento o una traccia
che la song non ha, una traccia più lunga del pattern) il testo non è
applicato e la song resta com'era. Una **segnalazione** (una battuta più
corta delle altre) non ferma niente.

## Tasti

| Tasto | Azione |
|---|---|
| `Ctrl+Invio` | suona la song dal pattern sotto il cursore |
| `Ctrl+Shift+Invio` | suona in loop il pattern sotto il cursore |
| `Esc` | stop (`Shift+Esc` panic) |
| `Tab` | due spazi, o accetta il suggerimento |
| `↑` `↓` `Invio` | scelgono e accettano un suggerimento (parole chiave, tracce, strumenti dopo `@`) |

Mentre la vista testo è aperta la modalità edit della griglia è spenta: i
tasti delle note fuori dall'editor suonano soltanto.

## Dentro

`src/text/` è puro calcolo, provato in Node (`test/text.test.mjs`):
`reference.js` (parole chiave e riferimento, letti dal parser, dall'editor e
da questa pagina: un test fallisce se una parola chiave manca qui),
`scan.js` (token), `parse.js` (`applyText(song, text)` → song nuova e
diagnostiche), `write.js` (`songToText(song)`). `src/ui/text-view.js` è
l'editor: una `textarea` sopra un livello colorato, senza librerie.
