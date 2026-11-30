# Fango

Corse fuoristrada viste dall'alto, una pista per schermata, fino a 4 giocatori
sulla stessa TV. Ognuno guida col proprio telefono: nessuna app da installare,
basta inquadrare il QR. I posti vuoti li guida il computer.

- 4 piloti, ognuno con la sua auto: Rocco (rossa), Nina (blu), Bruno (gialla), Tina (verde);
  chi entra dal telefono guida l'auto del posto che gli tocca, col proprio nome
- 8 piste (Cava Rossa, Palude Vecchia, Dune Alte, Lago Gelato, Crocevia, Fiume Torto, Valle dei
  Soffioni, Cantiere), 3 giri ciascuna
- coppa sulle 8 piste in fila: 10, 6, 3 e 1 punti per piazzamento, a pari punti
  conta l'ultima gara; tornando alla sala d'attesa la coppa ricomincia. Dalla seconda
  gara si parte al contrario della classifica: l'ultimo in pole, il primo in fondo
- salti, fango, acqua e dossi che cambiano aderenza e velocità; sulle lastre di ghiaccio del
  Lago Gelato le gomme non mordono e in curva l'auto pattina di traverso
- Crocevia è un otto che si incrocia in piano: all'incrocio si può trovare un'auto di
  traverso, e chi viene preso di fianco fa testacoda. L'anello piccolo è un quarto di giro,
  così ci si incontra con chi è poco più avanti o poco più indietro, non solo coi doppiati
- Fiume Torto gira attorno a due torrenti che si uniscono e li guada tre volte: nei guadi la
  corrente spinge le auto di lato, verso valle, e chi non corregge finisce contro il bordo di sassi
- nella Valle dei Soffioni quattro bocche su un lato della strada ribollono e poi sparano un getto
  di vapore, a turno: chi ci passa sopra vola in aria girando e perde metà della velocità. Si passa
  dall'altra parte, o sopra in volo: il secondo soffione viene subito dopo un salto
- il Cantiere ha l'anello esterno già asfaltato, dove le gomme mordono e si corre più forte, e una
  S di terra battuta nel mezzo. Sull'asfalto ci sono chiazze d'olio: dritti si scivola un po', ma chi
  ci entra sterzando e la prende in pieno fa mezzo testacoda. Tre sono all'interno delle curve,
  dove passa chi taglia, e una all'esterno
- le auto si sporcano passando nel fango e l'acqua ne lava via una parte: si vede
  chi ha preso la strada peggiore; entrando in una pozza l'acqua schizza ai lati
- suoni delle superfici: ciaff nel fango, splash nell'acqua, ghiaia sui dossi, cric e fruscio sul ghiaccio,
  sgommata nel testacoda, il soffio dei soffioni, il fruscio viscido dell'olio
- nitro: 3 a testa, altre bombolette compaiono sulla pista
- urti tra auto, vibrazione sul telefono a urti, atterraggi e traguardo; chi viene
  colpito forte di fianco fa un breve testacoda
- una coppa sì e una no le piste si corrono al contrario
- record del giro per pista e verso, salvati sulla TV col nome di chi l'ha fatto
  (contano solo i giri di chi guida davvero, non del computer); il fantasma del record,
  un'auto trasparente, rifà quel giro insieme al giocatore più avanti
- «ULTIMO GIRO!» a tutto schermo quando la prima auto entra nell'ultimo giro
- frecce verdi e rosse sui riquadri a ogni sorpasso
- ogni auto ha il suo numero (quello sul tetto) su riquadri, risultati e telefono, e
  un'etichetta sopra l'auto alla partenza: si riconosce anche senza distinguere rosso e verde
- podio nei risultati coi primi tre, coriandoli, e la coppa per chi vince la coppa
- nel testacoda l'auto gira dentro un vortice di polvere, con le stelline sopra
- dietro le ruote sbuffi di polvere, zolle nel fango e gocce nell'acqua; atterrando da un salto
  si apre un anello di polvere, e per chi guida lo schermo trema un attimo
- avviso «contromano» sulla TV e sul telefono a chi va nel verso sbagliato
- prova a tempo: NITRO in sala d'attesa e si corre da soli contro il fantasma del record;
  nei risultati START riprova, NITRO passa alla pista dopo
- rimonta soft: chi guida ed è staccato accelera un po' di più, il computer molto
  davanti al primo giocatore rallenta; il computer usa il nitro per sorpassare,
  rimontare o nell'ultimo giro
- un'auto incastrata per 4 s torna in mezzo alla pista, poco più indietro
- pausa in gara: START (sul telefono diventa PAUSA) o Esc sulla TV
- in gara il telefono mostra in grande posizione, distacco e giro
- il disegno segue la risoluzione dello schermo, da 1280×720 fino a 1920×1080

## Giocare

Online: apri **<https://dslv-tech.github.io/fango/>** sul browser della TV (o di
un computer collegato alla TV) e segui i passi 2 e 3. Per provarlo in locale:

1. Apri `index.html` sulla TV (browser della smart TV, o un computer collegato
   alla TV). I telefoni devono raggiungere quella pagina, quindi niente
   `localhost`: servila sulla rete e aprila dall'indirizzo del computer.

   ```bash
   python3 -m http.server 4410 --bind 0.0.0.0
   ```

   poi sulla TV `http://<IP del computer>:4410` (su macOS l'IP è
   `ipconfig getifaddr en0`).
2. Ogni giocatore inquadra il QR, scrive il nome e preme **Entra**.
3. **START** su un telefono (o Invio sulla TV) fa partire la gara.

| | Telefono | Tastiera TV (G1 / G2) | Gamepad |
|---|---|---|---|
| Sterzo | ◀ ▶ (il pollice scorre tra i due), o **INCLINA** e si gira il telefono come un volante | ← → / A D | levetta o croce |
| Avanti | ▲ AVANTI | ↑ / W | A o RT |
| Retromarcia (prima frena) | ▼ RETRO | ↓ / S | B o LT |
| Nitro | NITRO | Shift destro / Q | X o RB |
| Partenza / pausa | START | Invio (pausa anche Esc) | Start |
| Prova a tempo (in sala d'attesa) | NITRO | Shift destro / Q | X o RB |

Serve Internet: il server pubblico di PeerJS presenta i telefoni alla TV, poi i
comandi viaggiano diretti (WebRTC). Chi si scollega a metà gara ritrova la sua
auto ricollegandosi; nel frattempo la guida il computer.

## File

- `index.html`, `game.js` — la TV: disegno, suoni, interfaccia e flusso della coppa
- `sim.js` — la gara senza disegno: piste, fisica, IA, giri e record. Il caso viene dal seme
  della gara, quindi stesso seme e stessi comandi danno la stessa gara
- `test/` — i test della gara, in Node (20 o più): `node --test`
- `net.js` — telefoni (PeerJS), tastiera e gamepad → 4 posti; il protocollo è
  descritto in cima al file
- `pad.html`, `pad.js` — il volante sul telefono
- `vendor/` — PeerJS 1.5.5 e il generatore di QR (MIT), presi da Codalume
- `design/` — i bozzetti di Gemini (logo, auto, piloti, piste, TV, telefono): sono il
  riferimento della grafica, il gioco li segue
- `img/` — gli asset disegnati da Gemini e scontornati: `auto.webp` e `piloti.webp`
  (4 celle, nell'ordine dei posti), `*-oggetti.webp` (8 celle da 160 px),
  `*-terreno.webp`, `*-strada.webp` e `cantiere-asfalto.webp` (texture ripetute), `fango.webp`,
  `pozzanghere.webp` e `ghiaccio.webp` (6 celle da 200 px, nei tratti di fango, d'acqua e di
  ghiaccio), `guadi.webp` (3 celle da 200 px, i guadi di Fiume Torto; l'acqua scorre verso destra),
  `soffione.webp` (8 celle da 200 px: la bocca spenta e che ribolle, il getto, le nuvolette di vapore),
  `olio.webp` (6 celle da 200 px, le chiazze d'olio del Cantiere),
  `schizzi.webp`
  (8 celle da 160 px, il fango che sporca le auto), `spruzzi.webp` (8 celle da 160 px,
  l'acqua che schizza entrando nelle pozze), `semaforo.webp` (6 stati del conto alla rovescia), `testacoda.webp`
  (8 celle da 160 px: vortici, sbuffi di polvere, stelline; anche la polvere e gli atterraggi), `nitro-fiamma.webp`
  (4×2 fotogrammi: tremolio e scoppio), `podio.webp` (gradini 1, 2, 3 e coppa, 4 celle uguali) e
  `coriandoli.webp` (62 pezzetti in celle da 48 px) per i risultati, `logo`, `nitro`, `volante`
