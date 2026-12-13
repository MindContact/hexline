# Piano roll e inviluppi

Il pulsante **Roll** (o `Ctrl+K` → «Piano roll») mostra, al posto della
griglia, una traccia del pattern corrente come note su una tastiera: il
tempo va da sinistra a destra (una colonna per riga del pattern), le note
dal basso all'alto. Sotto c'è una **corsia** per il volume delle note o per
un inviluppo.

La song resta l'unico modello: le note del piano roll sono le celle della
traccia, quindi griglia, vista testo, undo, autosave e riproduzione vedono
ogni modifica. Roll, Text e griglia sono tre viste della stessa cosa; in
Roll e Text la modalità Edit è spenta e i tasti delle note suonano soltanto.

## Note

Una traccia suona **una nota alla volta**: una nota dura fino alla nota
successiva, a un note off (`===`) o alla fine del pattern. Il piano roll
scrive le note con la loro lunghezza mettendo il note off dove serve.

| Gesto | Effetto |
|---|---|
| clic su uno spazio vuoto | nota nuova, con lo strumento corrente e la lunghezza scelta in «New note»; trascinando subito la si allunga |
| trascinare una nota | la sposta nel tempo e in altezza |
| trascinare la fine di una nota | la allunga o la accorcia; si ferma alla nota successiva |
| clic destro su una nota, o `Del` sulla nota selezionata | la cancella |
| clic sulla tastiera a sinistra | suona il tasto |
| rotella / `Shift`+rotella | scorre in altezza / nel tempo |
| ◀ ▶, o le frecce sinistra e destra | cambia traccia |

Una nota messa sopra un'altra la taglia o la sostituisce, perché la traccia
è monofonica; gli accordi si fanno con `Hxy` nella colonna effetto (dove lo
strumento lo prevede) o su più tracce. Le note delle altre tracce si vedono
in trasparenza. Spostare o allungare una nota non tocca la colonna effetto.

La riga chiara è il cursore (da lì parte `Enter`), quella verde la
riproduzione.

## Corsia: volume delle note

Con «Note volume» ogni nota ha una barra: trascinando sopra le note si
scrive la loro colonna volume (`00`–`40`). Le barre scure sono note senza
volume scritto, che suonano al massimo.

## Corsia: inviluppi

Un **inviluppo** è un valore della song disegnato lungo il pattern: il
volume, il pan o le mandate della traccia, oppure un controllo dello
strumento (cutoff, risonanza, detune…). Mentre il pattern suona, il motore
imposta quel valore a ogni tick, come se si muovesse il suo slider.

1. Nel menu **Lane** scegliere una voce sotto «Add an envelope for»: sono gli
   slider della traccia del cursore e dello strumento corrente (gli stessi
   che si possono legare a un controller MIDI). Per un controllo di un altro
   strumento, selezionarlo prima nella lista degli strumenti.
2. Clic nella corsia per aggiungere un punto, trascinare per spostarlo, clic
   destro per toglierlo. In alto c'è il massimo del controllo, in basso il
   minimo.
3. «Lines» unisce i punti con una retta, «Steps» tiene il valore fino al
   punto successivo. «Delete envelope» lo toglie.

Regole:

* Un inviluppo appartiene a **un pattern**: ogni pattern ha i suoi. Si vede
  sotto la traccia in cui è stato creato.
* Prima del primo punto vale il valore del primo, dopo l'ultimo quello
  dell'ultimo. Senza punti l'inviluppo non fa niente.
* Quando la riproduzione si ferma, i valori tornano quelli della song: gli
  slider non si spostano. Un pattern senza inviluppo per un valore lo lascia
  dove l'ha messo il pattern prima.
* Un inviluppo su un controllo dello strumento vale per tutte le tracce che
  usano quello strumento. Alcuni controlli si sentono subito, altri alla
  nota successiva: dipende dal synth, come muovendo lo slider a mano.
* Togliere una traccia o uno strumento toglie i suoi inviluppi; cambiare il
  numero di righe toglie i punti rimasti fuori.

## Nel file

Gli inviluppi stanno nel pattern, nel campo `envelopes` (assente se non ce
ne sono):

```js
{ rows: 64, tracks: [...], envelopes: [{
  track: 0,                         // la traccia sotto cui si mostra
  name: 'Track · Volume',
  path: ['tracks', 0, 'volume'],    // il valore, come lo nomina uno slider
  min: 0, max: 1.5, step: 0.01,
  curve: 'linear',                  // o 'step'
  points: [[0, 1], [48, 0.2]],      // [riga, valore 0..1 tra min e max]
}] }
```

La vista testo non scrive gli inviluppi e non li tocca. Il codice:
`src/engine/envelopes.js` (curva e controlli, puro), `src/roll/notes.js`
(note con lunghezza e modifiche, puro), `src/ui/roll-view.js` (la vista).
