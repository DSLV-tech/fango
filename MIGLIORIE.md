# Fango — possibili migliorie

Elenco ricavato dal codice attuale (commit `4cd2d29`). Ogni voce ha una stima:
**impatto** (quanto si nota giocando) e **sforzo** (S = qualche ora, M = una giornata, L = di più).
Per la grafica vale la regola del progetto: gli asset nuovi li disegna Gemini, il codice li segue.

---

## 1. Estetica — in pista

### Auto
- **Ripartenza con un gancio.** Quando un'auto incastrata viene rimessa in pista (`unstick`),
  un'animazione breve (gru, elicottero o una mano dall'alto, da Gemini) invece del lampeggio. *Basso · M*

### Superfici ed effetti
- **Luce e atmosfera per pista.** Velo caldo sulla Cava, nebbiolina che scorre sulla Palude, vento
  di sabbia sulle Dune: uno strato animato sopra lo sfondo. *Medio · M*
- **Meteo e ora del giorno.** Pioggia (meno aderenza, pozze più larghe) o notte coi fari: varianti
  che moltiplicano le piste senza ridisegnarle. *Alto · L*

### Piste
- **Ostacoli che cambiano a ogni giro** (rimasto dalla lista precedente): pozze che si allargano,
  un tronco che cade nella palude, una duna che si sposta. *Alto · M*
- **Più piste.** Il formato `TRACKS` rende facile aggiungerne: servono i punti della linea centrale,
  le zone e i tre fogli di Gemini (terreno, strada, oggetti). Con nove piste la coppa intera è
  lunga (circa 7 minuti): il menu oggi offre la coppa intera o una pista sola, una coppa corta da 3
  piste starebbe in mezzo. *Alto · M per pista*
  Da rifinire:
  - A Fiume Torto il fiume è disegnato in codice, coi colori del bozzetto: una texture d'acqua di
    Gemini lo renderebbe più fedele. I guadi usano 2 delle 3 celle di `guadi.webp` (nella prima la
    corrente si vede poco), schiacciate di circa una volta e mezza: un foglio coi guadi già nelle
    proporzioni giuste, più largo che lungo, starebbe meglio.
  - Nella Valle dei Soffioni la texture del terreno è quasi tutta grigia (nel bozzetto è più ocra,
    con più zolfo) e nella strada ho attenuato le strisce dei solchi, che specchiate diventavano
    bande regolari: una texture di strada senza solchi starebbe meglio.
  - Al Cantiere l'asfalto finisce con un taglio dritto di traverso; nel bozzetto sfuma nella terra
    con un bordo frastagliato, che si potrebbe chiedere a Gemini come foglio a parte. Il foglio delle
    texture era venuto con le scritte in inglese sopra i riquadri: ho ritagliato sotto.
  - La galleria della Miniera Buia: le lanterne di `galleria.webp` hanno il vetro rosato (il magenta
    dietro il vetro), che a 9 px non si nota. L'immagine `assets/readme/piste.webp` del README mostra
    ancora le otto piste di prima: va rifatta dai sorgenti in `assets/readme/source/`.

---

## 2. Estetica — interfaccia TV


## 3. Estetica — telefono

- **Bozzetto di Gemini per la schermata di gara.** La colonna centrale con posizione e distacco è
  solo tipografica: farla ridisegnare e seguirla. *Medio · S*
- **Colore dell'auto più presente.** Sfondo del telefono tinto col colore del pilota, così ognuno
  riconosce il suo telefono sul divano. *Basso · S*
- **Vibrazioni con un carattere.** Schemi diversi per urto, atterraggio, nitro, record (oggi cambia
  solo la durata). *Medio · S*
- **Schermata dei risultati sul telefono**: piazzamento, punti della coppa e giro migliore in grande,
  invece della riga di testo. *Medio · S*

## 4. Audio

- **Motore campionato** al posto dell'oscillatore a dente di sega, con un suono diverso per ogni
  auto. *Alto · M*
- **Musica** per sala d'attesa e gara, con volume regolabile. *Medio · M*
- **Motori del computer udibili piano.** Ora suonano solo le auto dei giocatori (`engineSound`),
  quindi in solitario la pista è muta. *Basso · S*

---

## 5. Gioco

- **I record e la rimonta.** La rimonta dà fino al 14% di accelerazione: un record fatto da ultimo
  è aiutato. Si può spegnerla nel giro in corso per chi è vicino al record, oppure segnare il record
  come «assistito». *Basso · S*
- **Impostazioni nella sala d'attesa** scelte dal telefono: numero di giri, bravura del computer,
  rimonta sì/no, verso della pista. *Medio · M*
- **Pausa automatica** quando un telefono si scollega a metà gara. *Medio · S*
- **IA che evita le altre auto** invece di seguire solo la linea centrale con un offset fisso: un
  sorpasso vero (si sposta di lato se c'è qualcuno davanti). *Medio · M*

---

## 6. Tecnica

### Struttura del codice
- **Dividere `game.js`** (~570 righe in un'unica funzione; la gara è già a parte in `sim.js`) in
  moduli: disegno della pista, disegno in gara, interfaccia, audio. *Medio · M*
- **Cache delle versioni automatica.** I `?v=14` negli `<script>` vanno aggiornati a mano: un hash
  calcolato da uno script, o un service worker che gestisce gli aggiornamenti. *Basso · S*
- **Pannello di debug** (tasto F3): passo della fisica, rimonta, bersaglio dell'IA, indice sulla
  pista, FPS. Avrebbe accorciato molto le verifiche. *Medio · S*

### Disegno e prestazioni
- **Piste disegnate una volta sola.** `paintTrack` rifà tutto a ogni gara (cordoli con `locate`
  su tutta la pista per ogni punto). Tenere in memoria lo sfondo per pista e verso. *Medio · S*
- **Particelle riusate.** Lo `splice` non c'è più, ma ogni particella è ancora un oggetto nuovo:
  un array a dimensione fissa con riuso evita lavoro al garbage collector delle smart TV. *Basso · S*

### Fisica
- **Urti tra rettangoli.** Le auto sono cerchi: niente rotazione dall'urto e contatti strani sui
  fianchi. Rettangoli orientati con impulso angolare danno testacoda naturali al posto di quello
  scritto a mano. *Medio · M*
- **Bordi con attrito.** Strisciare lungo il bordo ora ha solo un rimbalzo e un calo di velocità;
  aggiungere attrito tangenziale e scintille rende chiaro il contatto. *Basso · S*

### Rete e telefoni
- **Server TURN.** Senza TURN alcuni telefoni (rete ospiti, 4G, NAT rigidi) non si collegano mai.
  *Alto · S–M (serve un servizio)*
- **Dipendenza dal server pubblico di PeerJS.** Se è giù, non si gioca. Alternativa: un piccolo
  server di segnalazione proprio, o un collegamento in locale come riserva. *Medio · M*
- **Ritardo misurato.** Mostrare nella sala d'attesa il ping di ogni telefono, così si vede subito
  chi ha una rete debole. *Basso · S*

### Compatibilità
- **Browser delle smart TV.** Il CSS usa `color-mix()` e le unità `cqw`; il canvas usa `roundRect`
  e `DOMMatrix` sui pattern. Su Tizen e webOS più vecchi possono mancare: servono un fallback per
  ognuno e una prova su una TV vera. *Alto · S*
- **Font senza Internet.** Barlow Condensed arriva da Google Fonts: senza rete si ripiega su un
  carattere di sistema molto diverso. Mettere il font nel repo. *Medio · S*
- **App installabile (PWA).** Manifest e service worker: la TV funziona anche offline (tranne il
  collegamento dei telefoni) e il volante si installa sulla home del telefono. *Medio · M*

### Dati
- **Record più robusti.** Stanno solo in `localStorage` della TV: se si cancellano i dati del
  browser spariscono. Esportarli e importarli con un codice o un file, e azzerarli dalla sala
  d'attesa. *Basso · S*
- **Versione nei dati salvati.** Aggiungere un numero di versione a `fango.records`, così un
  cambio di formato non butta via i record esistenti. *Basso · S*

### Accessibilità e lingua
- **Testi solo in italiano.** Raccogliere le stringhe in un unico oggetto apre a una traduzione.
  *Basso · M*
- **Movimento ridotto.** Nel canvas lo rispetta già la scossa degli atterraggi; manca il
  lampeggio dell'auto rimessa in pista. *Basso · S*

---

## Da dove partirei

1. Browser delle smart TV: da provare su una TV vera, insieme all'interpolazione.

## Fatto

- **Classifica dei record più ricca.** Per pista e verso si tengono i 3 giri migliori, uno per
  nome: chi migliora il proprio tempo sale, chi fa peggio del suo non cambia niente. La sala
  d'attesa mostra il 2° e il 3° sotto il record, e i risultati dicono chi è entrato in classifica.
  Solo il record tiene il giro per il fantasma. L'archivio di prima (un oggetto per pista) diventa
  il primo della lista. In `sim.js` l'evento `lap` dice se il giro vale (`ranked`).
- **Transizioni tra le schermate.** `show()` non accende e spegne più di colpo: le schermate
  entrano in dissolvenza in 200 ms ed escono in 150 ms (Web Animations), e se si cambia idea a metà
  ripartono dall'opacità a cui erano arrivate. L'HUD resta fermo tra conto alla rovescia, gara e
  pausa. Con `prefers-reduced-motion`, o senza `el.animate`, il cambio resta secco.
- **Le bombolette compaiono.** Crescono da zero in 0,35 s con un piccolo rimbalzo oltre la misura
  giusta, il bagliore parte bianco e torna azzurro, e un anello chiaro si allarga e svanisce in
  0,4 s. Con `prefers-reduced-motion` compaiono solo in dissolvenza.
- **Rollio e beccheggio finti.** La scocca si sposta fino a 1 px contro l'accelerazione (fuori in
  curva, avanti in frenata, indietro in partenza) e si schiaccia al massimo del 3% su quell'asse,
  mentre l'ombra resta sulle ruote. La guida una molla poco smorzata per auto, così dopo una frenata
  il muso dondola e torna a posto; in aria e appena rimessa in pista torna a riposo. Solo disegno.
- **I segni delle gomme sbiadiscono.** Ogni 2 secondi di gara il foglio `skid` perde il 13%
  dell'opacità (`destination-out`), con mezza vita di circa 10 secondi: sulla traiettoria buona
  restano scuri finché ci si passa, altrove svaniscono in un giro o due. Prima accumulavano per
  sempre e dopo tre giri il fango era tutto nero.
- **Il volante resta in orizzontale anche col telefono girato.** Sterzando con INCLINA si passa
  facilmente il punto in cui il sistema gira lo schermo in verticale, e lì «Gira il telefono in
  orizzontale» copriva tutto il volante (sull'iPhone non si può bloccare la rotazione). Ora in
  verticale il volante è girato di 90° al contrario di come ha girato lo schermo, quindi resta
  dov'era: `pad.js` si ricorda l'ultimo orizzontale (`screen.orientation.angle`, o
  `window.orientation` sui vecchi iPhone) e mette `.ccw` quando il giro va in senso antiorario.
  Dentro il volante le misure sono in `cqh`/`cqw` del volante stesso e i bordi sicuri passano da
  `--sa-*`, scambiati col giro; lo sterzo coi tasti sceglie il tasto più vicino al dito invece
  della metà sinistra dello schermo. Da provare a mano sul telefono: il giro vero (il browser
  del Mac non ha la tacca, né `screen.orientation.angle` a 270).

- **Lago Gelato, una pista di ghiaccio.** La quarta pista della coppa: neve battuta attorno a un
  lago ghiacciato, con tre tratti di ghiaccio (due nelle curve in alto, uno sul rettilineo in
  fondo), due salti e dei dossi. Il ghiaccio è la superficie 4 di `sim.js`: si accelera piano, si
  scivola a lungo e, novità della fisica, la velocità segue la sterzata solo per il 30%
  (`slide: 0.7`); il resto resta di traverso e lo smaltisce la poca presa. Prima la velocità
  girava sempre tutta con l'auto, quindi abbassare la presa non bastava a far scivolare: il
  computer andava di traverso in media a 3 px/s, ora a ~28. Su 40 gare tra computer: ~2 urti
  contro il bordo sul ghiaccio per gara, nessuna rimessa in pista, gare di 48 s contro i 43-46
  delle altre piste. Un test fissa la differenza: stessa sterzata, 14° di traverso sul ghiaccio,
  0° sulla terra. Grafica di Gemini (`design/pista-lago-gelato.webp`, `img/lago-*.webp`,
  `img/ghiaccio.webp`); sul ghiaccio i segni delle gomme sono graffi bianchi, i trucioli
  escono solo pattinando, e suonano un cric all'ingresso e un fruscio sotto le ruote. Ogni pista
  può avere i suoi colori del terrapieno (`edge`), dei bordi (`shade`) e quanto la polvere prende
  il colore della terra (`dustTint`): qui è neve.
  Da provare a mano: come si guida sul ghiaccio col telefono, che nei test non si vede.

- **Polvere, zolle e gocce di Gemini, atterraggi più forti.** Le particelle non sono più
  quadratini: la polvere sono gli sbuffi di `testacoda.webp` (celle 2-5), tinti un po' col colore
  della terra della pista, che si allargano e svaniscono; nel fango le zolle sono le chiazze di
  `schizzi.webp`, nell'acqua le gocce sparse di `spruzzi.webp`, e fanno un piccolo arco come
  lanciate in aria. Sono rimpicciolite una volta per gara (da 160 a 40 px in due dimezzamenti, che
  non sgranano) e disegnate senza `save`/`restore`. Le scintille di nitro e bombolette restano
  pallini. `sim.js` ora segnala ogni atterraggio da un salto (prima solo quelli sopra 90 di
  velocità verticale) con velocità e superficie: su terra si allarga un anello di polvere (i vortici
  del testacoda) con sbuffi intorno, nel fango schizzano zolle; chi guida, atterrando forte, fa una
  scossa dello schermo di al più 1,5 px di gioco che finisce in ~0,35 s (misurata), niente con
  `prefers-reduced-motion`.

- **Testacoda leggibile.** Gemini ha disegnato vortici di polvere, sbuffi e stelline
  (`img/testacoda.webp`, 8 celle da 160 px). Al testacoda gli sbuffi si aprono dove l'auto è stata
  colpita, un vortice di polvere le gira sotto nel suo verso e la segue per 0,8 s, e un giro di
  stelline le ruota sopra la «testa» per 1,4 s. Con la sgommata che c'era già. Gli spruzzi
  d'acqua e gli sbuffi ora usano lo stesso codice, con l'immagine scelta per ognuno.

- **Il computer riparte da solo dopo un testacoda contro il bordo.** Da fermo girava il muso verso
  la pista, poi dopo 0,8 s faceva retromarcia sterzando «al contrario»; ma la fisica inverte lo
  sterzo solo quando l'auto va davvero indietro (sotto −5), e a inizio manovra quasi non si muove:
  così la retromarcia lo rigirava dalla parte sbagliata, in altalena, fino a 8 s o alla rimessa in
  pista. Ora sterza secondo la velocità vera (`P.steerBack`, la stessa soglia della fisica).
  Girato di traverso o all'indietro contro il bordo, riparte in al più 4,1 s invece di 8; in 240
  gare tra computer nessuna rimessa in pista.
- **Ombra vera delle auto.** Al posto del rettangolo, la sagoma di ogni auto annerita e sfocata,
  calcolata una volta al caricamento. La sfocatura è un rimpicciolimento seguito da un
  ingrandimento, quindi va anche sui browser delle TV senza `ctx.filter`. In aria l'ombra si
  allontana e schiarisce.

- **Auto bloccate nelle curve a V.** Tre curve di Cava Rossa avevano un raggio di 15-17 px su una
  mezza larghezza di 25: il bordo interno si ripiegava in una punta dove il muso si incastrava. Ora
  `buildTrack` ammorbidisce la linea centrale dove curva più stretta della mezza larghezza (+3 px),
  solo lì e in modo simmetrico, quindi disegno e fisica cambiano insieme e il verso contrario resta
  la stessa strada. Cava Rossa si accorcia di circa 100 px: i suoi record vecchi valgono su una
  pista un po' più lunga. In più il computer, davanti alle V, aveva una velocità limite negativa e
  smetteva di dare gas: ora ha un minimo. Su Cava Rossa il tempo di auto quasi ferme passa da 7-10 s
  a 0,2-1 s per gara, e le rimesse in pista da 8 su 40 gare a nessuna.
- **Semaforo di partenza e fiamma del nitro di Gemini.** Il conto alla rovescia è il semaforo
  (`img/semaforo.webp`, 6 stati: spento, 1-2-3 rosse, verde, verde col lampo del via, scalati e
  appoggiati sulla stessa traversa perché Gemini li aveva disegnati di misure diverse), con «VIA!»
  sotto. La fiammata del nitro (`img/nitro-fiamma.webp`, 4×2 fotogrammi con l'attacco sul bordo
  destro) fa lo scoppio all'accensione e poi tremola in loop, attaccata al paraurti posteriore; va
  col tempo della gara, quindi in pausa si ferma, e si spegne in 0,15 s.

- **Daltonismo.** Rossa e verde (Rocco e Tina) per un daltonico rosso-verde sono dello stesso
  oliva. Il numero che Gemini ha dipinto sul tetto (1 rossa, 2 blu, 3 gialla, 4 verde) ora è il
  segno di ogni auto ovunque: un pallino numerato del suo colore nei riquadri in gara, in sala
  d'attesa, nei risultati, sul podio e sul telefono, e un'etichetta col numero sopra le auto
  durante il conto alla rovescia, nei primi 3 s e per 2,5 s dopo una rimessa in pista. Provato
  con un filtro che simula la deuteranopia.

- **Podio nei risultati.** Gemini ha disegnato i tre gradini, la coppa e i coriandoli
  (`img/podio.webp`: gradini 1, 2, 3 e coppa in 4 celle uguali, appoggiati sul fondo;
  `img/coriandoli.webp`: 62 pezzetti in celle da 48 px). Nei risultati i primi tre (della gara, o
  della coppa all'ultima pista) stanno sui gradini 2-1-3 col ritratto e il nome, il vincitore della
  coppa ha la coppa sopra la testa, e i coriandoli cadono girando dietro al testo (24 a fine gara,
  48 a fine coppa; niente con `prefers-reduced-motion`). Nella prova a tempo resta il ritratto.

- **Cambi di posizione.** Nel riquadro di chi sorpassa compare per 1,5 s una freccia verde ▲
  accanto alla posizione, in quello di chi viene sorpassato una rossa ▼. La posizione mostrata
  cambia solo se la nuova tiene per 0,3 s: due auto affiancate non fanno più ballare i numeri (in
  una gara di prova 24 cambi veri, 18 mostrati). Nei primi 2 s di gara il gruppo si sistema
  senza frecce.

- **Griglia di partenza a rotazione.** Dalla seconda gara della coppa si parte al contrario della
  classifica: l'ultimo in pole, il primo in fondo. In `sim.js` è `race({ grid })`, i posti
  nell'ordine di partenza; `cars` segue la griglia e il posto di un'auto resta `c.i`, quindi i
  riquadri della TV sono ordinati per posto. La prima gara parte come sempre (0, 1, 2, 3).

- **Avviso «contromano».** Se l'auto di chi guida va nel verso sbagliato per più di un secondo
  (muso e moto entrambi contro il verso della pista), il suo riquadro sulla TV diventa rosso e
  lampeggia con «contromano!», suona un doppio bip che scende e il telefono vibra e mostra in
  grande «CONTROMANO! Gira l'auto». La retromarcia per disincastrarsi (muso nel verso giusto) e i
  testacoda non lo fanno scattare; si spegne appena si torna nel verso giusto. Niente lampeggio
  con `prefers-reduced-motion`.

- **Prova a tempo.** In sala d'attesa NITRO (sul telefono, Shift/Q da tastiera, X sul gamepad)
  fa partire chi l'ha premuto da solo: 3 giri senza avversari, contro il fantasma del record. In
  `sim.js` è `race({ solo })`, una gara con la sola auto di quel posto, in pole. I giri valgono
  per i record come in coppa. Il telefono mostra il giro, il tempo del giro e il distacco dal
  fantasma (il punto del giro del record più vicino all'auto); gli altri telefoni dicono di
  guardare la TV. Nei risultati i 3 giri col distacco dal record; START riprova, NITRO passa alla
  pista dopo.

- **Passi fissi e interpolazione.** Prima l'avanzo di ogni fotogramma diventava un passo di
  fisica più corto: la gara cambiava col refresh della TV e non era più quella di `sim.js`. Ora i
  passi sono tutti da 1/120 s, il tempo che avanza resta per il fotogramma dopo, e le auto (e il
  fantasma) si disegnano tra gli ultimi due passi. A 50 Hz il movimento per fotogramma passava da
  scatti alterni 2–3 passi (rapporto 1,5) a uniforme (1,01); la gara nel browser è identica, al
  decimale, a quella rifatta da `sim.js` con lo stesso seme. Un salto di più di 20 px in un passo
  (rimessa in pista, nuova gara) non viene interpolato.

- **Fantasma del record.** L'auto di chi ha fatto il record, trasparente, rifà il suo giro
  partendo col giro in corso del giocatore più avanti: se è davanti si è sotto il record. Il giro
  lo registra `sim.js` (x, y e angolo ogni 1/30 s, consegnati con l'evento `record`), la TV lo
  salva insieme al record (pochi KB per pista) e lo disegna interpolando tra i campioni; quando il
  fantasma arriva sparisce. I record salvati prima non hanno il giro e restano senza fantasma.
- **«ULTIMO GIRO!»** a tutto schermo per 1,6 s, con una fanfara, quando la prima auto entra
  nell'ultimo giro; senza animazione con `prefers-reduced-motion`, nascosto in pausa.

- **Canale dei comandi senza ordine e senza ritrasmissioni.** PeerJS 1.5.5 apriva il canale con
  `ordered: false` ma ritrasmetteva tutto: uno stato vecchio poteva arrivare dopo uno nuovo e
  sovrascriverlo. Ora lo stato dei comandi viaggia su un secondo canale pre-negoziato sulla stessa
  connessione (`ordered: false, maxRetransmits: 0`), con un numero d'ordine che scarta i pacchetti
  vecchi e due contatori che fanno arrivare NITRO e START anche se si perde il pacchetto col tasto
  giù. Il canale di PeerJS, ora affidabile e ordinato, resta per hello, HUD e vibrazioni; un
  telefono con la pagina vecchia funziona lo stesso. Dettagli in cima a `net.js`.
- **Risoluzione adattiva.** Il canvas segue i pixel veri dello schermo (grandezza a video ×
  `devicePixelRatio`), da 1280×720 a un tetto di 1920×1080 per le TV lente; texture della stessa
  grandezza a ogni risoluzione, pista ridisegnata se la finestra cambia.

- **Suoni delle superfici**, sintetizzati come gli altri: ciaff entrando nel fango, splash
  nell'acqua, ghiaia sui dossi (più forti quanto più si arriva veloci) e sgommata nel testacoda,
  per tutte le auto. Per chi guida, come i motori, anche il fondo sotto le ruote: risucchio con
  qualche ciaff nel fango, fruscio nell'acqua, crepitio sui dossi. `sim.js` manda l'evento
  `enter` quando un'auto entra su fango, acqua o dossi; tutti i suoni a
  rumore usano un solo buffer invece di crearne uno a ogni colpo.

- **Schizzi nell'acqua.** Gemini ha disegnato 8 spruzzi (`img/spruzzi.webp`: anelli d'onda,
  ventagli, corone, gocce). Entrando in una pozza, o atterrandoci, `sim.js` manda l'evento
  di ingresso in acqua e la TV fa partire ventagli ai lati, corona e gocce sopra l'auto e un anello che si
  allarga sotto, tanto più grandi quanto più l'auto è veloce. In pausa si fermano anche spruzzi e
  polvere.

- **Le auto si sporcano di fango.** Gemini ha ridisegnato le 4 auto pulite (`img/auto.webp`; prima
  la blu e la verde partivano già infangate) e 8 schizzi di fango (`img/schizzi.webp`). Ogni
  secondo nel fango aggiunge schizzi sulla carrozzeria, ritagliati sulla sagoma dell'auto: prima
  fiancate vicino alle ruote e paraurti, poi cofano e tetto. L'acqua ne lava via una parte, ogni
  gara si riparte puliti.

- **Simulazione deterministica.** La gara (piste, fisica, IA, giri, record) è in `sim.js`, senza
  disegno né DOM, e il caso viene da un generatore col seme della gara: stesso seme, stessi comandi
  e stessi passi danno la stessa gara. Le particelle restano in `game.js` con `Math.random`: sono
  solo disegno. La gara comunica con la TV per eventi (urti, giri, record…).
- **Test automatici** in `test/`, con `node --test`: stesso seme stessa gara, il computer chiude i
  3 giri su ogni pista nei due versi, nessun giro rubato tornando sul traguardo, auto incastrata
  rimessa in pista (su terra, più indietro, mai dietro il traguardo), record solo per chi guida
  davvero, piste al contrario con le zone negli stessi punti.
