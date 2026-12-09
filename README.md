<p align="center">
  <img src="./assets/readme/hero.webp" width="100%" alt="Fango: corse fuoristrada viste dall'alto, fino a 4 giocatori sulla stessa TV, guidate col telefono. A destra una gara vera su Cava Rossa e il volante sul telefono.">
</p>

<p align="center">
  <a href="https://dslv-tech.github.io/fango/"><b>▶ Gioca subito: dslv-tech.github.io/fango</b></a>
</p>

Corse fuoristrada viste dall'alto, una pista per schermata, fino a 4 giocatori
sulla stessa TV. Ognuno guida col proprio telefono: nessuna app da installare,
basta inquadrare il QR. I posti vuoti li guida il computer.

## Le piste

<p align="center">
  <img src="./assets/readme/piste.webp" width="100%" alt="Le 8 piste in gara: Cava Rossa, Palude Vecchia, Dune Alte, Lago Gelato, Crocevia, Fiume Torto, Valle dei Soffioni, Cantiere.">
</p>

Nove piste da 3 giri. In sala d'attesa si sceglie la coppa su tutte, in fila, o una pista sola, e
se correrla al contrario.

- **Cava Rossa, Palude Vecchia, Dune Alte** — salti, fango, acqua e dossi che cambiano
  aderenza e velocità.
- **Lago Gelato** — sulle lastre di ghiaccio le gomme non mordono e in curva l'auto pattina di traverso.
- **Crocevia** — un otto che si incrocia in piano: all'incrocio si può trovare un'auto di
  traverso, e chi viene preso di fianco fa testacoda. L'anello piccolo è un quarto di giro,
  così ci si incontra con chi è poco più avanti o poco più indietro, non solo coi doppiati.
- **Fiume Torto** — gira attorno a due torrenti che si uniscono e li guada tre volte: nei guadi la
  corrente spinge le auto di lato, verso valle, e chi non corregge finisce contro il bordo di sassi.
- **Valle dei Soffioni** — quattro bocche su un lato della strada ribollono e poi sparano un getto
  di vapore, a turno: chi ci passa sopra vola in aria girando e perde metà della velocità. Si passa
  dall'altra parte, o sopra in volo: il secondo soffione viene subito dopo un salto.
- **Cantiere** — l'anello esterno è già asfaltato, dove le gomme mordono e si corre più forte, con
  una S di terra battuta nel mezzo. Sull'asfalto ci sono chiazze d'olio: dritti si scivola un po', ma
  chi ci entra sterzando e la prende in pieno fa mezzo testacoda. Tre sono all'interno delle curve,
  dove passa chi taglia, e una all'esterno.
- **Miniera Buia** — i due tornanti alle estremità passano in galleria: dentro è buio pesto e si vede
  solo dove arrivano i fari, e qualche lanterna sulle pareti. Nella galleria a destra c'è una pozza che
  si vede all'ultimo; nella S in mezzo i binari fanno da dossi.

## Come si gioca

1. Apri **<https://dslv-tech.github.io/fango/>** sul browser della TV (o di un computer collegato alla TV).
2. Ogni giocatore inquadra il QR, scrive il nome e preme **Entra**.
3. Sulla schermata iniziale **START** (o Invio sulla TV) porta in sala d'attesa. Lì ◀ ▶ scelgono la
   coppa o una pista, ▼ RETRO la mette al contrario, **START** fa partire la gara.

| | Telefono | Tastiera TV (G1 / G2) | Gamepad |
|---|---|---|---|
| Sterzo | ◀ ▶ (il pollice scorre tra i due), o **INCLINA** e si gira il telefono come un volante | ← → / A D | levetta o croce |
| Avanti | ▲ AVANTI | ↑ / W | A o RT |
| Retromarcia (prima frena) | ▼ RETRO | ↓ / S | B o LT |
| Nitro | NITRO | Shift destro / Q | X o RB |
| Scelta della pista (in sala d'attesa) | ◀ ▶ | ← → / A D | levetta o croce |
| Al contrario (in sala d'attesa) | ▼ RETRO | ↓ / S | B o LT |
| Partenza / pausa | START | Invio (pausa anche Esc) | Start |
| Prova a tempo (in sala d'attesa) | NITRO | Shift destro / Q | X o RB |

Serve Internet: il server pubblico di PeerJS presenta i telefoni alla TV, poi i
comandi viaggiano diretti (WebRTC). Chi si scollega a metà gara ritrova la sua
auto ricollegandosi; nel frattempo la guida il computer.

### In locale

I telefoni devono raggiungere la pagina, quindi niente `localhost`: servila sulla
rete e aprila dall'indirizzo del computer.

```bash
python3 -m http.server 4410 --bind 0.0.0.0
```

Poi sulla TV `http://<IP del computer>:4410` (su macOS l'IP è `ipconfig getifaddr en0`).

## In gara

**Piloti e coppa**

- 4 piloti, ognuno con la sua auto: Rocco (rossa), Nina (blu), Bruno (gialla), Tina (verde);
  chi entra dal telefono guida l'auto del posto che gli tocca, col proprio nome
- coppa sulle 9 piste: 10, 6, 3 e 1 punti per piazzamento, a pari punti conta l'ultima gara;
  tornando alla sala d'attesa la coppa ricomincia. Dalla seconda gara si parte al contrario
  della classifica: l'ultimo in pole, il primo in fondo
- o una gara sola sulla pista scelta: nei risultati START la rigioca
- podio nei risultati coi primi tre, coriandoli, e la coppa per chi vince la coppa
- prova a tempo: NITRO in sala d'attesa e si corre da soli, sulla pista scelta, contro il fantasma del record;
  nei risultati START riprova, NITRO passa alla pista dopo
- i 3 giri migliori per pista e verso, uno per nome, salvati sulla TV col nome di chi li ha fatti
  (contano solo i giri di chi guida davvero, non del computer); il fantasma del record,
  un'auto trasparente, rifà quel giro insieme al giocatore più avanti

**Guida**

- nitro: 3 a testa, altre bombolette compaiono sulla pista
- urti tra auto; chi viene colpito forte di fianco fa un breve testacoda
- rimonta soft: chi guida ed è staccato accelera un po' di più, il computer molto
  davanti al primo giocatore rallenta; il computer usa il nitro per sorpassare,
  rimontare o nell'ultimo giro
- un'auto incastrata per 4 s torna in mezzo alla pista, poco più indietro
- pausa in gara: START (sul telefono diventa PAUSA) o Esc sulla TV

**Sulla TV**

- all'apertura una schermata iniziale con «come si gioca», e dietro una gara del computer su una
  pista a caso; in sala d'attesa le miniature delle piste, e dietro la pista scelta
- nelle gallerie della Miniera Buia è buio: un velo nero bucato dai fari gialli di ogni auto, dalle
  lanterne e dalle bombolette, e in galleria si vedono i fanalini rossi
- le auto si sporcano passando nel fango e l'acqua ne lava via una parte: si vede
  chi ha preso la strada peggiore; entrando in una pozza l'acqua schizza ai lati
- dietro le ruote sbuffi di polvere, zolle nel fango e gocce nell'acqua; atterrando da un salto
  si apre un anello di polvere, e per chi guida lo schermo trema un attimo
- nel testacoda l'auto gira dentro un vortice di polvere, con le stelline sopra
- suoni delle superfici: ciaff nel fango, splash nell'acqua, ghiaia sui dossi, cric e fruscio sul ghiaccio,
  sgommata nel testacoda, il soffio dei soffioni, il fruscio viscido dell'olio
- «ULTIMO GIRO!» a tutto schermo quando la prima auto entra nell'ultimo giro
- frecce verdi e rosse sui riquadri a ogni sorpasso
- ogni auto ha il suo numero (quello sul tetto) su riquadri, risultati e telefono, e
  un'etichetta sopra l'auto alla partenza: si riconosce anche senza distinguere rosso e verde
- avviso «contromano» sulla TV e sul telefono a chi va nel verso sbagliato
- il disegno segue la risoluzione dello schermo, da 1280×720 fino a 1920×1080

**Sul telefono**

- in gara mostra in grande posizione, distacco e giro
- vibra a urti, atterraggi e traguardo

## File

- `index.html`, `game.js` — la TV: disegno, suoni, interfaccia e flusso della coppa
- `sim.js` — la gara senza disegno: piste, fisica, IA, giri e record. Il caso viene dal seme
  della gara, quindi stesso seme e stessi comandi danno la stessa gara
- `test/` — i test della gara, in Node (20 o più): `node --test`
- `net.js` — telefoni (PeerJS), tastiera e gamepad → 4 posti; il protocollo è
  descritto in cima al file
- `pad.html`, `pad.js` — il volante sul telefono
- `vendor/` — PeerJS 1.5.5 e il generatore di QR (MIT), presi da Codalume
- `design/` — i bozzetti di Gemini (logo, auto, piloti, piste, TV: schermata iniziale, sala d'attesa e gara, telefono): sono il
  riferimento della grafica, il gioco li segue
- `assets/readme/` — le immagini di questo README, fatte con schermate vere del gioco;
  in `source/` i layout SVG e le schermate da cui sono composte

<details>
<summary><code>img/</code> — gli asset disegnati da Gemini e scontornati</summary>

- `auto.webp` e `piloti.webp` (4 celle, nell'ordine dei posti)
- `*-oggetti.webp` (8 celle da 160 px)
- `*-terreno.webp`, `*-strada.webp` e `cantiere-asfalto.webp` (texture ripetute)
- `fango.webp`, `pozzanghere.webp` e `ghiaccio.webp` (6 celle da 200 px, nei tratti di fango, d'acqua e di ghiaccio)
- `guadi.webp` (3 celle da 200 px, i guadi di Fiume Torto; l'acqua scorre verso destra)
- `soffione.webp` (8 celle da 200 px: la bocca spenta e che ribolle, il getto, le nuvolette di vapore)
- `olio.webp` (6 celle da 200 px, le chiazze d'olio del Cantiere)
- `galleria.webp` (6 celle da 200 px: due ingressi con l'apertura trasparente, due lanterne, una trave, rocce)
- `piste.webp` (le 9 miniature dei bozzetti delle piste, 3×3, per il menu) e `come.webp` (le 3 icone di «come si gioca»)
- `schizzi.webp` (8 celle da 160 px, il fango che sporca le auto)
- `spruzzi.webp` (8 celle da 160 px, l'acqua che schizza entrando nelle pozze)
- `semaforo.webp` (6 stati del conto alla rovescia)
- `testacoda.webp` (8 celle da 160 px: vortici, sbuffi di polvere, stelline; anche la polvere e gli atterraggi)
- `nitro-fiamma.webp` (4×2 fotogrammi: tremolio e scoppio)
- `podio.webp` (gradini 1, 2, 3 e coppa, 4 celle uguali) e `coriandoli.webp` (62 pezzetti in celle da 48 px) per i risultati
- `logo`, `nitro`, `volante`

</details>
