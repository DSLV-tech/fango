// Fango — la gara senza disegno: piste, fisica, IA, giri e record.
// Gira uguale nel browser (window.FangoSim, caricato prima di game.js) e in Node
// (i test in test/). Il caso viene da un generatore col seme della gara: stesso
// seme, stessi comandi e stessi passi danno la stessa gara, al decimale.
// Chi la usa riceve eventi (urti, giri, record…) e ne ricava suoni, vibrazioni e
// particelle: qui dentro niente schermo, audio o rete.
(function (make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else window.FangoSim = make();
})(function () {
  "use strict";
  const LAPS = 3, CARS = 4;
  const STEP = 4;                        // passo della linea centrale ricampionata, in px
  const DT = 1 / 120;                    // passo della fisica
  // il giro di ogni auto, per il fantasma del record: un campione [x, y, a] ogni PATH_DT
  // dalla partenza del giro, al più PATH_MAX (2 minuti: oltre non è un giro da record)
  const PATH_DT = 1 / 30, PATH_MAX = 3600;

  // ------------------------------------------------------------ piste
  // pts: punti di controllo della linea centrale (chiusa, Catmull-Rom); w: larghezza.
  // Le zone sono frazioni della lunghezza del giro (0 = traguardo).
  // art, ground, dirt, edge (terrapieno scuro e chiaro), shade (bordi dello schermo) e dustTint
  // (quanto la polvere prende il colore dirt) servono solo al disegno; gli ultimi tre hanno un
  // valore di serie, per le piste di terra. river è il fiume coi suoi guadi (vedi river più sotto);
  // bank, anche questo solo per il disegno, le celle del foglio degli oggetti che stanno sulle rive.
  const TRACKS = [
    {
      name: "Cava Rossa", art: "cava", w: 50, ground: ["#6b3f26", "#7a4a2c", "#5c3520"], dirt: "#c58a52",
      pts: [[90, 285], [80, 110], [160, 52], [262, 80], [300, 175], [362, 95], [470, 52], [572, 88], [585, 185], [505, 225], [565, 292], [455, 322], [320, 300], [200, 322]],
      zones: [{ t: "jump", f: 0.13 }, { t: "mud", a: 0.30, b: 0.36 }, { t: "bumps", a: 0.52, b: 0.58 }, { t: "jump", f: 0.70 }, { t: "water", a: 0.86, b: 0.91 }],
    },
    {
      name: "Palude Vecchia", art: "palude", w: 52, ground: ["#2f4a2a", "#3a5a30", "#263d22"], dirt: "#9a7a4a",
      pts: [[95, 190], [112, 72], [250, 50], [330, 122], [402, 60], [540, 60], [585, 152], [540, 236], [430, 215], [380, 290], [250, 325], [150, 312]],
      zones: [{ t: "mud", a: 0.06, b: 0.12 }, { t: "water", a: 0.24, b: 0.29 }, { t: "jump", f: 0.40 }, { t: "mud", a: 0.58, b: 0.66 }, { t: "water", a: 0.78, b: 0.82 }, { t: "bumps", a: 0.88, b: 0.94 }],
    },
    {
      name: "Dune Alte", art: "dune", w: 48, ground: ["#c9a46a", "#d4b078", "#b8915a"], dirt: "#e6c690",
      pts: [[72, 205], [92, 82], [200, 58], [232, 160], [322, 196], [360, 92], [470, 58], [580, 100], [572, 222], [500, 265], [380, 322], [252, 282], [132, 322]],
      zones: [{ t: "jump", f: 0.08 }, { t: "bumps", a: 0.20, b: 0.27 }, { t: "jump", f: 0.42 }, { t: "mud", a: 0.55, b: 0.60 }, { t: "jump", f: 0.74 }, { t: "bumps", a: 0.84, b: 0.92 }],
    },
    {
      // neve battuta e tre lastre di ghiaccio: due nelle curve in alto, dove si pattina di
      // traverso, e una sul rettilineo in fondo
      name: "Lago Gelato", art: "lago", w: 52, ground: ["#dfe8f0", "#eef3f8", "#c9d6e2"], dirt: "#eef4fa",
      edge: ["#3e4c5e", "#a9bccd"], shade: "rgba(12,22,40,.5)", dustTint: 0.75,
      pts: [[100, 290], [78, 170], [110, 70], [230, 60], [290, 130], [250, 210], [330, 235], [420, 190], [400, 90], [500, 55], [585, 110], [570, 230], [480, 300], [330, 325], [200, 318]],
      zones: [{ t: "ice", a: 0.14, b: 0.27 }, { t: "jump", f: 0.36 }, { t: "ice", a: 0.46, b: 0.57 }, { t: "bumps", a: 0.64, b: 0.70 }, { t: "jump", f: 0.76 }, { t: "ice", a: 0.83, b: 0.93 }],
    },
    {
      // un otto che si incrocia in piano: chi arriva all'incrocio può trovarsi un'auto di
      // traverso. L'anello piccolo a destra è un quarto di giro, così all'incrocio si
      // incontrano auto vicine in classifica e non solo i doppiati; con l'otto simmetrico i
      // due passaggi distavano mezzo giro e non si incontrava quasi nessuno. All'incrocio ogni
      // auto resta sulla sua strada (locate cerca attorno all'indice di prima) e non si può
      // svoltare sull'altra. Niente zone vicino all'incrocio, né salti che lo scavalchino.
      // È uno sfasciacarrozze: terra grigio-bruna, gomme e carcasse arrugginite.
      name: "Crocevia", art: "crocevia", w: 50, ground: ["#675f55", "#8e8376", "#4a4239"], dirt: "#9b8e7d",
      edge: ["#2e2a25", "#7a6e5e"],
      pts: [[75, 200], [90, 95], [210, 55], [350, 62], [428, 130], [480, 190], [518, 240], [572, 245], [595, 190], [572, 135], [518, 140], [480, 190], [428, 250], [355, 315], [275, 282], [185, 322], [90, 295]],
      zones: [{ t: "jump", f: 0.18 }, { t: "bumps", a: 0.24, b: 0.30 }, { t: "water", a: 0.46, b: 0.52 }, { t: "mud", a: 0.72, b: 0.78 }, { t: "water", a: 0.88, b: 0.92 }],
    },
    {
      // un circuito di campagna attorno al punto in cui due torrenti si uniscono: il fiume ha tre
      // bracci, da sinistra, da destra e verso il basso, e la pista li guada tutti e tre (un giro
      // chiuso che attraversa un fiume da un bordo all'altro lo guaderebbe un numero pari di
      // volte). I guadi sono di traverso alla corrente, che spinge di lato: nel primo e nel terzo
      // verso l'interno del giro, nel secondo verso l'esterno. Al contrario il fiume è lo stesso e
      // spinge verso le stesse parti del giro.
      name: "Fiume Torto", art: "fiume", w: 50, ground: ["#72af2d", "#80b041", "#5e9426"], dirt: "#a5998a",
      edge: ["#2b2418", "#6f6046"], bank: [1, 3, 5, 6, 7],      // canneto, ciottoli, barca, pontile, airone
      pts: [[230, 58], [330, 56], [395, 78], [415, 135], [470, 152], [525, 116], [565, 68], [607, 104], [604, 185], [590, 268], [545, 318], [440, 322], [322, 322], [190, 324], [100, 312], [60, 255], [62, 165], [72, 100], [120, 62]],
      zones: [{ t: "jump", f: 0.06 }, { t: "mud", a: 0.16, b: 0.21 }, { t: "bumps", a: 0.52, b: 0.565 }, { t: "jump", f: 0.70 }, { t: "mud", a: 0.905, b: 0.95 }],
      river: { w: 44, arms: [
        [[-30, 175], [60, 168], [130, 190], [200, 215], [260, 236], [320, 250]],
        [[670, 182], [600, 182], [540, 196], [480, 230], [410, 236], [360, 246], [320, 250]],
        [[320, 250], [338, 284], [322, 322], [324, 360], [316, 392]],
      ] },
    },
    {
      // una valle vulcanica con quattro soffioni su un lato della strada: quando ribollono si
      // passa dall'altra parte, o si va dritti e si spera. Il secondo viene subito dopo un salto:
      // chi lo prende veloce gli vola sopra anche mentre soffia. Il terzo è appena prima del
      // tornante che rientra dal basso.
      name: "Valle dei Soffioni", art: "soffioni", w: 50, ground: ["#969185", "#a39d90", "#7f7a6f"], dirt: "#a8a096",
      edge: ["#22201e", "#c9c6bb"],
      pts: [[220, 58], [360, 56], [490, 62], [575, 95], [600, 170], [575, 260], [510, 312], [420, 318], [370, 280], [365, 205], [310, 170], [250, 200], [240, 270], [190, 318], [110, 312], [65, 250], [68, 150], [110, 75]],
      zones: [{ t: "jump", f: 0.265 }, { t: "mud", a: 0.37, b: 0.42 }, { t: "bumps", a: 0.62, b: 0.67 }, { t: "jump", f: 0.715 }],
      vents: [{ f: 0.07, o: 0.5 }, { f: 0.295, o: -0.5 }, { f: 0.50, o: 0.5 }, { f: 0.87, o: -0.5 }],
    },
    {
      // un cantiere stradale: l'anello esterno è già asfaltato e veloce, la S nel mezzo è ancora
      // terra battuta. Sull'asfalto ci sono chiazze d'olio: tre all'interno delle curve, dove passa
      // chi taglia, e una all'esterno prima della curva in fondo, così nessuna traiettoria è pulita.
      // Le zone d'asfalto non scavalcano il traguardo (al contrario si specchiano): sono due.
      name: "Cantiere", art: "cantiere", w: 50, ground: ["#9d998e", "#a7a397", "#8d897e"], dirt: "#a29d92",
      edge: ["#24211e", "#b9b3a6"],
      pts: [[260, 55], [400, 54], [520, 62], [592, 105], [606, 190], [596, 268], [548, 312], [478, 310], [436, 262], [414, 205], [366, 166], [312, 156], [258, 182], [226, 228], [196, 272], [146, 292], [96, 262], [70, 196], [74, 118], [118, 68]],
      zones: [{ t: "asphalt", a: 0, b: 0.45 }, { t: "jump", f: 0.085 }, { t: "bumps", a: 0.55, b: 0.6 }, { t: "water", a: 0.7, b: 0.74 }, { t: "asphalt", a: 0.84, b: 1 }],
      oil: [{ f: 0.2, o: 0.5 }, { f: 0.3, o: -0.5 }, { f: 0.36, o: 0.5 }, { f: 0.9, o: 0.5 }],
    },
    {
      // una miniera di carbone: i due tornanti alle estremità passano in galleria, dove è buio e si
      // vede solo dove arrivano i fari (e qualche lanterna sulle pareti). Nella galleria a destra c'è
      // una pozza d'acqua che si vede solo all'ultimo; nella S in mezzo i binari fanno da dossi.
      name: "Miniera Buia", art: "miniera", w: 50, ground: ["#3a3734", "#403c39", "#2f2e2c"], dirt: "#5a4d40",
      edge: ["#141210", "#6b5d4c"], shade: "rgba(0,0,0,.6)",
      pts: [[250, 55], [420, 55], [540, 70], [600, 120], [605, 200], [580, 270], [520, 305], [440, 300], [390, 250], [330, 215], [260, 235], [210, 290], [140, 310], [75, 260], [68, 170], [100, 95], [165, 62]],
      zones: [{ t: "jump", f: 0.07 }, { t: "tunnel", a: 0.13, b: 0.31 }, { t: "water", a: 0.2, b: 0.23 }, { t: "bumps", a: 0.47, b: 0.51 }, { t: "mud", a: 0.6, b: 0.65 }, { t: "tunnel", a: 0.74, b: 0.92 }],
    },
  ];

  // al contrario: stessi punti in ordine inverso (il traguardo resta su pts[0]) e zone
  // specchiate sulla lunghezza del giro. Catmull-Rom è simmetrica, la strada è la stessa.
  function trackDef(no, rev) {
    const d = TRACKS[no];
    if (!rev) return d;
    return { ...d, pts: [d.pts[0], ...d.pts.slice(1).reverse()],
      zones: d.zones.map((z) => (z.t === "jump" ? { t: z.t, f: 1 - z.f } : { t: z.t, a: 1 - z.b, b: 1 - z.a })),
      // soffioni e chiazze d'olio restano dove sono: altro punto del giro e altro lato rispetto al verso di marcia
      vents: flip(d.vents), oil: flip(d.oil) };
  }
  const flip = (spots) => spots && spots.map((v) => ({ f: (1 - v.f) % 1, o: -v.o }));

  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
  }
  // linea chiusa ricampionata a passo costante (circa STEP px); aperta (open) per i bracci del
  // fiume, che hanno un inizio e una fine: lì anche l'ultimo punto è un campione
  function resample(dense, open = false) {
    const n = dense.length, segs = open ? n - 1 : n, cum = [0];
    for (let i = 1; i <= segs; i++) { const a = dense[i - 1], b = dense[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const total = cum[segs], N = Math.floor(total / STEP) + (open ? 1 : 0);
    const x = new Float32Array(N), y = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const d = i * total / (open ? N - 1 : N);
      while (j < segs - 1 && cum[j + 1] < d) j++;
      const u = (d - cum[j]) / (cum[j + 1] - cum[j] || 1), a = dense[j], b = dense[(j + 1) % dense.length];
      x[i] = a[0] + (b[0] - a[0]) * u; y[i] = a[1] + (b[1] - a[1]) * u;
    }
    return { x, y, total, N };
  }

  // raggio di curvatura al punto i: il cerchio per i-K, i, i+K
  const K = 4;
  function radius(x, y, N, i) {
    const a = (i - K + N) % N, b = (i + K) % N;
    const ab = Math.hypot(x[b] - x[a], y[b] - y[a]), ai = Math.hypot(x[i] - x[a], y[i] - y[a]), ib = Math.hypot(x[b] - x[i], y[b] - y[i]);
    const area2 = Math.abs((x[i] - x[a]) * (y[b] - y[a]) - (y[i] - y[a]) * (x[b] - x[a]));
    return area2 < 1e-6 ? Infinity : ab * ai * ib / (2 * area2);
  }
  // Una curva più stretta della mezza larghezza fa ripiegare il bordo interno su sé stesso: una
  // punta in cui il muso si incastra (succedeva in tre curve a V di Cava Rossa, raggio 15 su 25).
  // Lì la linea centrale si ammorbidisce, solo attorno a quei punti e con aggiornamenti
  // simmetrici, così il verso contrario dà la stessa strada; il traguardo non è mai in curva.
  function relax(x, y, rmin) {
    const N = x.length;
    for (let it = 0; it < 400; it++) {
      const hot = [];
      for (let i = 0; i < N; i++) if (radius(x, y, N, i) < rmin) hot.push(i);
      if (!hot.length) break;
      const nx = Float32Array.from(x), ny = Float32Array.from(y), done = new Set();
      for (const i of hot) for (let o = -K; o <= K; o++) {
        const j = (i + o + N) % N;
        if (done.has(j)) continue;
        done.add(j);
        const p = (j - 1 + N) % N, q = (j + 1) % N;
        nx[j] = x[j] + 0.5 * ((x[p] + x[q]) / 2 - x[j]); ny[j] = y[j] + 0.5 * ((y[p] + y[q]) / 2 - y[j]);
      }
      x.set(nx); y.set(ny);
    }
  }

  function buildTrack(def) {
    const P = def.pts, n = P.length, dense = [];
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 30; k++) dense.push(catmull(P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n], k / 30));
    const first = resample(dense);
    relax(first.x, first.y, def.w / 2 + 3);
    const { x, y, total, N } = resample(Array.from(first.x, (v, i) => [v, first.y[i]]));
    const tx = new Float32Array(N), ty = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N, dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1;
      tx[i] = dx / l; ty[i] = dy / l;
    }
    const step = total / N;
    const surf = new Uint8Array(N), jump = new Uint8Array(N);   // 0 terra, 1 fango, 2 acqua, 3 dossi, 4 ghiaccio, 5 asfalto (6, l'olio, viene dalle chiazze)
    // le gallerie (zone tunnel) non cambiano la guida: dentro è buio, e il buio lo disegna la TV
    const dark = new Uint8Array(N);
    const SURF = { mud: 1, water: 2, bumps: 3, ice: 4, asphalt: 5 };
    for (const z of def.zones) {
      if (z.t === "jump") { const i = Math.round(z.f * N); for (let k = 0; k < 3; k++) jump[(i + k) % N] = 1; continue; }
      if (z.t === "tunnel") { for (let i = Math.round(z.a * N); i < Math.round(z.b * N); i++) dark[i % N] = 1; continue; }
      for (let i = Math.round(z.a * N); i < Math.round(z.b * N); i++) surf[i % N] = SURF[z.t];
    }
    const hw = def.w / 2;
    // soffioni e chiazze d'olio: punto della pista più vicino, di quanto stanno di lato (o, in px) e dove sono
    const spots = (list) => (list || []).map((v) => {
      const i = Math.round(v.f * N) % N, o = v.o * hw;
      return { i, o, x: x[i] - ty[i] * o, y: y[i] + tx[i] * o };
    });
    return { def, N, x, y, tx, ty, L: total, step, surf, jump, dark, hw, vents: spots(def.vents), oil: spots(def.oil), ...river(def, x, y, surf) };
  }

  // Il fiume (def.river): bracci aperti che scorrono dal primo all'ultimo punto, larghi w. Dove
  // la pista lo attraversa c'è un guado: acqua (superficie 2) e una corrente che spinge le auto
  // a valle, cx e cy in px/s² per ogni punto della pista. È più forte in mezzo al fiume e si
  // spegne verso le rive. Il fiume sta nelle coordinate dello schermo, quindi al contrario la
  // corrente spinge dalla stessa parte. fords: per ogni guado il punto della pista più vicino al
  // filo dell'acqua e il verso della corrente lì, per il disegno.
  const CURRENT = 300, FORD_EDGE = 4;     // spinta in mezzo al fiume; acqua bassa oltre le rive, in px
  function river(def, x, y, surf) {
    if (!def.river) return {};
    const arms = def.river.arms.map((P) => {
      const n = P.length, at = (k) => P[Math.max(0, Math.min(n - 1, k))], dense = [];
      for (let i = 0; i < n - 1; i++) for (let k = 0; k < 30; k++) dense.push(catmull(at(i - 1), at(i), at(i + 1), at(i + 2), k / 30));
      dense.push(P[n - 1]);
      const r = resample(dense, true), ftx = new Float32Array(r.N), fty = new Float32Array(r.N);
      for (let i = 0; i < r.N; i++) {
        const a = Math.max(0, i - 1), b = Math.min(r.N - 1, i + 1), dx = r.x[b] - r.x[a], dy = r.y[b] - r.y[a], l = Math.hypot(dx, dy) || 1;
        ftx[i] = dx / l; fty[i] = dy / l;
      }
      return { N: r.N, x: r.x, y: r.y, tx: ftx, ty: fty };
    });
    const N = x.length, rw = def.river.w / 2, cx = new Float32Array(N), cy = new Float32Array(N), dist = new Float32Array(N), flow = [];
    for (let i = 0; i < N; i++) {
      let bd = Infinity, fx = 0, fy = 0;
      for (const A of arms) for (let k = 0; k < A.N; k++) {
        const d = Math.hypot(x[i] - A.x[k], y[i] - A.y[k]);
        if (d < bd) { bd = d; fx = A.tx[k]; fy = A.ty[k]; }
      }
      dist[i] = bd; flow[i] = [fx, fy];
      if (bd < rw + FORD_EDGE) surf[i] = 2;
      if (bd < rw) { const k = CURRENT * (1 - (bd / rw) ** 2); cx[i] = fx * k; cy[i] = fy * k; }
    }
    // un guado per ogni tratto di pista dentro il fiume: dove è più vicino al filo dell'acqua
    const fords = [];
    for (let i = 0; i < N; i++) {
      if (dist[i] >= rw || dist[(i - 1 + N) % N] < rw) continue;
      let c = i;
      for (let k = i; dist[k % N] < rw; k++) if (dist[k % N] < dist[c % N]) c = k;
      c %= N;
      fords.push({ i: c, fx: flow[c][0], fy: flow[c][1] });
    }
    return { river: { arms, w: def.river.w }, cx, cy, fords };
  }

  // Soffioni (def.vents): bocche nel terreno su un lato della strada che a tempo sparano in alto un
  // getto di vapore. f: punto del giro; o: di lato, in mezze larghezze (dalla parte della normale
  // -ty, tx, la sinistra del verso di marcia in coordinate matematiche). Tutte ripetono lo stesso
  // ciclo di VENT_CYCLE s, sfasate l'una dall'altra: quiete, poi ribollono per VENT_WARN s (l'avviso,
  // si vede arrivare), poi soffiano per VENT_BLOW s. Chi ci passa sopra mentre soffiano vola in aria
  // girando su sé stesso e perde metà della velocità; chi è già in aria (un salto) ci passa sopra.
  const VENT_R = 11, VENT_CYCLE = 5, VENT_WARN = 1.2, VENT_BLOW = 1, VENT_LIFT = 150;
  // Chiazze d'olio (def.oil, come i soffioni: f e o): tonde, di raggio OIL_R, su un lato della strada.
  // Chi ci passa sopra è sull'olio (superficie 6), anche se sotto c'è asfalto. Dritti si scivola
  // un po'; chi ci entra sterzando e la prende in pieno (non di striscio) fa mezzo testacoda,
  // perché il retro scappa.
  const OIL_R = 11;
  // stato di un soffione al tempo t: 0 quieto, 1 ribolle, 2 soffia; at, da quanti secondi
  function ventState(k, n, t) {
    const u = (t + k * VENT_CYCLE / n) % VENT_CYCLE, quiet = VENT_CYCLE - VENT_WARN - VENT_BLOW;
    return u < quiet ? { state: 0, at: u } : u < quiet + VENT_WARN ? { state: 1, at: u - quiet } : { state: 2, at: u - quiet - VENT_WARN };
  }

  // punto della linea centrale più vicino: cerca attorno all'indice di prima
  function locate(T, px, py, hint, wide) {
    let best = -1, bd = Infinity;
    const R = wide ? T.N : 24;
    for (let o = -R; o <= R; o++) {
      const i = ((hint + o) % T.N + T.N) % T.N, dx = px - T.x[i], dy = py - T.y[i], d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
      if (wide && o === R - 1) break;
    }
    const dx = px - T.x[best], dy = py - T.y[best];
    return { i: best, along: dx * T.tx[best] + dy * T.ty[best], lat: dx * -T.ty[best] + dy * T.tx[best] };
  }

  // generatore con seme (congruenziale lineare): numeri in [0, 1), sempre gli stessi per
  // lo stesso seme. Lo usa anche il disegno delle piste, per le decorazioni.
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  // ------------------------------------------------------------ auto
  const P = { accel: 310, drag: 1.65, nitroAccel: 380, nitroTime: 1.3, turn: 4.2, grip: 9, r: 6.5, reverse: 70,
    steerIn: 8, steerOut: 14,           // sterzo progressivo: da 0 a pieno in 1/8 s, al centro in 1/14 s
    steerBack: -5 };                     // sotto questa velocità in avanti lo sterzo è invertito, come in retromarcia
  // firm: fondo buono, dove si rimette in pista un'auto incastrata e compaiono le bombolette
  const SURFACE = [
    { acc: 1, drag: 1, grip: 1, firm: true },  // terra
    { acc: 0.5, drag: 2.4, grip: 0.55 },     // fango
    { acc: 0.65, drag: 2.0, grip: 0.7 },     // acqua
    { acc: 0.9, drag: 1.2, grip: 0.8 },      // dossi
    // ghiaccio: le gomme non mordono, si accelera piano e si scivola a lungo. In curva l'auto
    // gira ma la velocità la segue solo per 1 - slide: continua di traverso, pattinando
    { acc: 0.45, drag: 0.5, grip: 0.14, slide: 0.7 },
    { acc: 1.15, drag: 0.8, grip: 1.15, firm: true },   // asfalto: le gomme mordono e si corre forte
    // olio: niente presa, e in curva il muso gira più del solito (turn) mentre la velocità quasi non
    // lo segue: il retro scappa di lato. Come il ghiaccio ma peggio, per il breve tratto della chiazza
    { acc: 0.3, drag: 0.6, grip: 0.06, slide: 0.9, turn: 1.6 },
  ];
  const IDLE = { s: 0, g: 0, r: 0, n: 0 };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // Una gara su una pista. step(inputs, humans, dt) la manda avanti di un passo:
  //   inputs[i]  comandi { s, g, r, n } dell'auto i, oppure null → la guida il computer
  //   humans[i]  il posto è di un giocatore (anche se ora è scollegato): conta per la
  //              rimonta e per chiudere la gara; senza, vale «ha i comandi»
  // e restituisce gli eventi del passo, { type, i, … }:
  //   nitro, land {x, y, v, s} (atterra da un salto: velocità verticale, superficie),
  //   enter {s, x, y, a, v} (entra su fango 1, acqua 2, dossi 3, ghiaccio 4, asfalto 5 o olio 6:
  //   superficie, posizione, direzione, velocità),
  //   wall {x, y, v}, bump {j, v}, spin {x, y}, pick {x, y}, geyser {x, y} (lanciata in aria da un soffione),
  //   unstick {x, y} (dove era incastrata), lap {n, t, ranked} (ranked: il giro vale per la classifica
  //   dei tempi, cioè l'ha fatto chi guida davvero e non è un giro fasullo sotto i 3 s), finish,
  //   record {t, path}: path è il giro del record, x, y, a in fila ogni PATH_DT;
  //   e senza i: blow {k, x, y} (il soffione k comincia a soffiare)
  // best è il record del giro da battere: lo battono solo i giri di chi guida davvero.
  // solo: il posto che corre da solo (prova a tempo): in pista c'è solo la sua auto, in
  // pole. grid: i posti nell'ordine di partenza, dalla pole in giù (di solito 0, 1, 2, 3).
  // cars è nell'ordine di griglia: il posto di un'auto è c.i, non la sua posizione in cars.
  function race({ track = 0, rev = false, seed = 1, best = Infinity, solo = null, grid = null } = {}) {
    if (grid && [...grid].sort().join() !== "0,1,2,3") throw new Error("grid: i 4 posti, ognuno una volta");
    const T = buildTrack(trackDef(track, rev)), R = rng(seed);
    let time = 0, finishedAt = 0, over = false, pickupTimer = 2;
    let ev = [], drive = [], human = [];
    const pickups = [];
    // i soffioni in gara: stato (vedi ventState), at e n, quanti getti ha già sparato
    const vents = T.vents.map((v) => ({ ...v, state: 0, at: 0, n: 0 }));
    // vicino a un soffione o a una chiazza d'olio: lì niente bombolette né rimesse in pista
    const nearSpot = (px, py, d) => vents.some((v) => Math.hypot(px - v.x, py - v.y) < d) || T.oil.some((p) => Math.hypot(px - p.x, py - p.y) < d);
    // la superficie sotto l'auto: l'olio copre quella della pista
    const oilAt = (c) => T.oil.find((p) => Math.hypot(c.x - p.x, c.y - p.y) < OIL_R);
    const surfAt = (c) => (oilAt(c) ? 6 : T.surf[c.idx]);
    const progress = (c) => c.lap * T.L + c.idx * T.step;

    const ids = solo !== null ? [solo] : grid ? [...grid] : Array.from({ length: CARS }, (_, i) => i);
    const cars = ids.map((i, g) => {
      // griglia 2×2 dietro al traguardo
      const back = 3 + (g >> 1) * 6, j = (T.N - back) % T.N, o = (g & 1 ? 1 : -1) * T.hw * 0.42;
      const x = T.x[j] - T.ty[j] * o, y = T.y[j] + T.tx[j] * o;
      return {
        i, x, y, a: Math.atan2(T.ty[j], T.tx[j]), vx: 0, vy: 0, z: 0, vz: 0,
        idx: j, lap: -1, prog: 0, nitro: 3, boost: 0, nPrev: 0, done: false, time: 0,
        ground: T.surf[j],                              // superficie dell'ultimo contatto con terra
        ai: { off: (R() * 2 - 1) * 0.4, skill: 0.86 + i * 0.03 + R() * 0.04, look: 12 + (i % 2) * 3, ncd: 0, stuck: 0, back: 0 },
        bump: 0, steer: 0, place: g + 1,
        maxLap: -1, lapT: 0, best: Infinity,          // giri cronometrati
        path: [],                                       // il giro in corso, per il fantasma
        rubber: 1, behind: 0,                           // rimonta: moltiplica l'accelerazione
        spin: 0, spinV: 0, ghost: 0, chkProg: 0, chkT: 0,
        vent: [],                                       // per ogni soffione, l'ultimo getto che l'ha lanciata
        passT: new Float64Array(T.N).fill(NaN),         // quando è passata da ogni punto della pista: i distacchi
      };
    });
    for (const c of cars) c.prog = c.chkProg = progress(c);

    function aiInput(c, dt) {
      const look = (c.idx + c.ai.look) % T.N;
      let o = c.ai.off * T.hw;
      // un soffione che ribolle o soffia poco più avanti (o sotto l'auto): si passa dall'altra parte.
      // Un getto su quattro il computer non lo vede arrivare, a turno tra le auto
      for (const [k, v] of vents.entries()) {
        const ahead = (v.i - c.idx + T.N) % T.N, shot = v.state === 1 ? v.n + 1 : v.n;
        if (v.state && (ahead < 40 || ahead > T.N - 4) && (shot + c.i + k) % 4 !== 3) o = -Math.sign(v.o) * T.hw * 0.55;
      }
      // le chiazze d'olio sono sempre lì: il computer le scansa, ma un passaggio su sei, a turno
      // tra chiazze, auto e giri, tira dritto. Chi non la scansa in curva la prende in pieno
      for (const [k, p] of T.oil.entries()) {
        const ahead = (p.i - c.idx + T.N) % T.N;
        if ((ahead < 40 || ahead > T.N - 4) && (k + c.i + c.lap) % 6 !== 0) o = -Math.sign(p.o) * T.hw * 0.6;
      }
      const tx = T.x[look] - T.ty[look] * o, ty = T.y[look] + T.tx[look] * o;
      let da = Math.atan2(ty - c.y, tx - c.x) - c.a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const speed = Math.hypot(c.vx, c.vy);
      // curva stretta più avanti: si alza il piede
      const far = (c.idx + 28) % T.N, bend = Math.abs(Math.atan2(T.tx[c.idx] * T.ty[far] - T.ty[c.idx] * T.tx[far], T.tx[c.idx] * T.tx[far] + T.ty[c.idx] * T.ty[far]));
      // nelle curve a V la curva supera i 2,5 rad: senza un minimo il limite diventava negativo
      // e il computer si fermava davanti alla curva senza più dare gas
      const limit = Math.max(55, 190 - bend * 75) * c.ai.skill * c.rubber;
      const straight = bend < 0.25 && Math.abs(da) < 0.2;
      // nitro con un motivo: un'auto poco davanti da passare, un distacco da recuperare,
      // o l'ultimo giro per non portarsi a casa le bombolette. Mai mentre si lascia rientrare il gruppo.
      c.ai.ncd -= dt;
      const target = cars.some((o) => o !== c && o.prog > c.prog && o.prog - c.prog < 50);
      const why = target || c.behind > 0.15 * T.L || c.lap === LAPS - 1;
      const nitro = straight && speed > 80 && c.nitro > 0 && c.boost <= 0 && c.ai.ncd <= 0 && c.rubber >= 1 && why;
      if (nitro) c.ai.ncd = 2.5;
      // incastrata contro il bordo: un po' di retromarcia, sterzando in modo che il muso giri
      // verso dove deve andare. Lo sterzo si inverte solo quando l'auto va davvero indietro: a
      // inizio manovra, quasi ferma, sterzare «al contrario» la girava dalla parte sbagliata e la
      // retromarcia disfaceva quello che l'auto aveva girato da ferma (fino a 8 s di altalena)
      if (speed < 8) c.ai.stuck += dt; else if (speed > 25) c.ai.stuck = 0;
      if (c.ai.stuck > 0.8) { c.ai.back = 0.7; c.ai.stuck = 0; }
      if (c.ai.back > 0) {
        c.ai.back -= dt;
        const fwd = c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a);
        return { s: (Math.sign(da) || 1) * (fwd < P.steerBack ? -1 : 1), g: 0, r: 1, n: 0 };
      }
      return { s: Math.max(-1, Math.min(1, da * 3)), g: speed < limit && Math.abs(da) < 1.2 ? 1 : 0, r: 0, n: nitro ? 1 : 0 };
    }

    // rimonta soft: chi guida ed è staccato accelera fino al 14% in più; l'IA molto
    // davanti al primo dei giocatori rallenta fino al 12%. Senza giocatori, nulla cambia.
    function rubberBand() {
      const lead = Math.max(...cars.map((c) => c.prog));
      const humans = cars.filter((c) => human[c.i] && !c.done);
      const top = humans.length ? Math.max(...humans.map((c) => c.prog)) : null;
      for (const c of cars) {
        c.behind = lead - c.prog; c.rubber = 1;
        if (c.done) continue;
        if (human[c.i]) c.rubber = 1 + 0.14 * clamp01((c.behind - 0.05 * T.L) / (0.4 * T.L));
        else if (top !== null) c.rubber = 1 - 0.12 * clamp01((c.prog - top - 0.1 * T.L) / (0.4 * T.L));
      }
    }

    function lapDone(c, n, t) {
      c.best = Math.min(c.best, t);
      // record: solo chi guida davvero in questo momento, non il computer
      const ranked = !!drive[c.i] && t >= 3;
      ev.push({ type: "lap", i: c.i, n, t, ranked });
      if (!ranked || t >= best) return;
      best = t;
      ev.push({ type: "record", i: c.i, t, path: c.path });
    }

    function updateCar(c, inp, dt) {
      c.ghost = Math.max(0, c.ghost - dt);
      // testacoda dopo un urto di fianco: l'auto gira su sé stessa e non risponde ai comandi
      const spin = c.spin > 0;
      if (spin) { c.spin -= dt; c.a += c.spinV * dt; c.spinV *= Math.exp(-2.5 * dt); }
      if (c.done || spin) inp = IDLE;
      const sf = SURFACE[surfAt(c)];
      const air = c.z > 0.5;
      const fx = Math.cos(c.a), fy = Math.sin(c.a);
      let fwd = c.vx * fx + c.vy * fy, lat = -c.vx * fy + c.vy * fx;
      const speed = Math.hypot(c.vx, c.vy);

      // nitro: un colpo per pressione
      if (inp.n && !c.nPrev && c.nitro > 0 && c.boost <= 0 && !c.done) { c.nitro--; c.boost = P.nitroTime; ev.push({ type: "nitro", i: c.i }); }
      c.nPrev = inp.n;
      c.boost = Math.max(0, c.boost - dt);

      // lo sterzo segue il comando a velocità limitata: tasti e tastiera danno solo
      // -1/0/1 e senza rampa ogni tocco era uno scarto secco. Tornare verso il
      // centro è più rapido che sterzare, così le correzioni restano pronte.
      const want = inp.s, back = Math.abs(want) < Math.abs(c.steer) || want * c.steer < 0;
      const rate = (back ? P.steerOut : P.steerIn) * dt;
      c.steer += Math.max(-rate, Math.min(rate, want - c.steer));
      const turnScale = Math.min(1, 0.4 + Math.abs(fwd) / 80) * (air ? 0.35 : 1);
      const turn = c.steer * P.turn * turnScale * (sf.turn || 1) * dt * (fwd < P.steerBack ? -1 : 1);
      c.a += turn;

      if (!air) {
        // di solito la velocità gira tutta insieme all'auto; dove la superficie fa scivolare
        // (slide) ne segue solo una parte, il resto resta di traverso e lo smaltisce la presa
        if (sf.slide) {
          const h = c.a - turn * (1 - sf.slide), hx = Math.cos(h), hy = Math.sin(h);
          fwd = c.vx * hx + c.vy * hy; lat = -c.vx * hy + c.vy * hx;
        }
        let acc = inp.g ? P.accel * sf.acc * c.rubber : 0;
        // retromarcia: prima frena, poi va indietro piano
        if (inp.r && !inp.g) acc = fwd > 10 ? -P.accel * 1.6 : fwd > -P.reverse ? -P.accel * 0.55 * sf.acc : 0;
        if (c.boost > 0) acc += P.nitroAccel;
        if (!inp.g && !inp.r && c.boost <= 0) fwd *= Math.exp(-1.2 * dt);   // freno motore
        fwd += acc * dt;
        fwd *= Math.exp(-P.drag * sf.drag * dt);
        lat *= Math.exp(-P.grip * sf.grip * (spin ? 0.15 : 1) * dt);
        const nx = Math.cos(c.a), ny = Math.sin(c.a);
        c.vx = nx * fwd - ny * lat; c.vy = ny * fwd + nx * lat;
        // nei guadi la corrente spinge a valle; la presa delle gomme ne smaltisce la parte di traverso
        if (T.cx) { c.vx += T.cx[c.idx] * dt; c.vy += T.cy[c.idx] * dt; }
      } else {
        c.vx *= Math.exp(-0.15 * dt); c.vy *= Math.exp(-0.15 * dt);
      }

      c.x += c.vx * dt; c.y += c.vy * dt;

      // salti e dossi
      const prevIdx = c.idx;
      const loc = locate(T, c.x, c.y, c.idx, false);
      c.idx = loc.i;
      if (!air && T.jump[c.idx] && !T.jump[prevIdx] && fwd > 40) { c.vz = Math.min(110, fwd * 0.55); c.z = 0.6; }
      if (!air && T.surf[c.idx] === 3 && speed > 50 && R() < dt * 6) { c.vz = 20 + R() * 15; c.z = 0.6; }
      if (c.z > 0 || c.vz > 0) {
        c.vz -= 380 * dt; c.z += c.vz * dt;
        if (c.z <= 0) {
          // l'atterraggio da un salto; i saltelli sui dossi (vz al più 35) no
          if (c.vz < -50) ev.push({ type: "land", i: c.i, x: c.x, y: c.y, v: -c.vz, s: T.surf[c.idx] });
          c.z = 0; c.vz = 0;
        }
      }
      // su fango, acqua o dossi: l'auto ci entra, o ci atterra da un salto, abbastanza veloce.
      // Conta la superficie dell'ultimo contatto con terra, così i saltelli sui dossi no.
      const under = surfAt(c);
      if (c.z <= 0 && under !== c.ground) {
        // in pieno: la traiettoria passa a meno di 0,6 raggi dal centro della chiazza
        const p = under === 6 && oilAt(c), full = p && Math.abs((c.x - p.x) * c.vy - (c.y - p.y) * c.vx) / (speed || 1) < OIL_R * 0.6;
        if (full && speed > 60 && Math.abs(c.steer) > 0.3 && c.spin <= 0) {
          c.spin = 0.45; c.spinV = Math.sign(c.steer) * (5 + 5 * Math.abs(c.steer)) * Math.min(1, speed / 150);
          ev.push({ type: "spin", i: c.i, x: c.x, y: c.y });
        }
        c.ground = under;
        if (c.ground && speed > 30) ev.push({ type: "enter", i: c.i, s: c.ground, x: c.x, y: c.y, a: c.a, v: speed });
      }

      // bordi della pista
      const lim = T.hw - P.r + 1;
      if (Math.abs(loc.lat) > lim) {
        const side = Math.sign(loc.lat), nx = -T.ty[c.idx] * side, ny = T.tx[c.idx] * side;
        const over = Math.abs(loc.lat) - lim;
        c.x -= nx * over; c.y -= ny * over;
        const vn = c.vx * nx + c.vy * ny;
        if (vn > 0) {
          c.vx -= 1.35 * vn * nx; c.vy -= 1.35 * vn * ny;
          // perde velocità in proporzione all'urto: strisciare lungo il bordo
          // (vn piccolo, a ogni passo) non deve frenare l'auto fino a fermarla
          const k = Math.max(0.6, 1 - vn / 250);
          c.vx *= k; c.vy *= k;
          if (vn > 45) ev.push({ type: "wall", i: c.i, x: c.x + nx * P.r, y: c.y + ny * P.r, v: vn });
        }
      }

      // giri: il traguardo è l'indice 0
      const half = T.N / 2;
      if (prevIdx > half && c.idx < half && prevIdx - c.idx > half) {
        c.lap++;
        // un giro conta solo la prima volta: tornare indietro sul traguardo e ripassarlo no
        if (c.lap > c.maxLap) { if (c.lap > 0 && c.lap <= LAPS) lapDone(c, c.lap, time - c.lapT); c.maxLap = c.lap; c.lapT = time; c.path = []; }
        if (c.lap >= LAPS && !c.done) { c.done = true; c.time = time; ev.push({ type: "finish", i: c.i }); if (!finishedAt) finishedAt = time; }
      } else if (c.idx > half && prevIdx < half && c.idx - prevIdx > half) c.lap--;
      c.prog = progress(c);
      c.passT[c.idx] = time;                  // anche col nitro si fanno meno di STEP px per passo: nessun punto saltato
      // un campione per ogni PATH_DT del giro cronometrato (dal primo passaggio sul traguardo)
      if (c.maxLap >= 0 && !c.done && c.path.length < PATH_MAX * 3 && c.path.length / 3 <= (time - c.lapT) / PATH_DT + 1e-6)
        c.path.push(c.x, c.y, c.a);
    }

    function collide() {
      for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
        const A = cars[a], B = cars[b];
        if (Math.abs(A.z - B.z) > 8 || A.ghost > 0 || B.ghost > 0) continue;
        const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), min = P.r * 2;
        if (d >= min || d === 0) continue;
        const nx = dx / d, ny = dy / d, push = (min - d) / 2;
        A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
        const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rel < 0) {
          const j = -rel * 0.8;
          A.vx -= nx * j; A.vy -= ny * j; B.vx += nx * j; B.vy += ny * j;
          if (-rel > 40) ev.push({ type: "bump", i: A.i, j: B.i, v: -rel });
          // colpita forte di fianco: testacoda breve. Chi colpisce di muso non gira.
          if (-rel > 70) for (const [X, s] of [[A, 1], [B, -1]]) {
            const fx = Math.cos(X.a), fy = Math.sin(X.a), ux = nx * s, uy = ny * s;   // u: dall'auto verso l'altra
            const side = -ux * fy + uy * fx, front = ux * fx + uy * fy;
            if (Math.abs(side) < 0.75 || X.spin > 0 || X.z > 1) continue;
            X.spin = 0.55; X.spinV = (front >= 0 ? -1 : 1) * Math.sign(side) * Math.min(12, 6 + (-rel - 70) / 15);
            ev.push({ type: "spin", i: X.i, x: X.x + ux * P.r, y: X.y + uy * P.r });
          }
        }
      }
    }

    // incastrata: 4 s senza avanzare e quasi ferma → di nuovo in mezzo alla strada, un po'
    // più indietro su terra buona e libera, e per un attimo attraversabile dalle altre.
    // Non si torna mai oltre il traguardo, così il conto dei giri non cambia.
    function unstick(c) {
      if (c.done || c.z > 0) return;
      if (c.prog > c.chkProg + 24) { c.chkProg = c.prog; c.chkT = time; return; }
      if (time - c.chkT < 4 || Math.hypot(c.vx, c.vy) > 25) return;
      const busy = (j) => cars.some((o) => o !== c && Math.hypot(o.x - T.x[j], o.y - T.y[j]) < 16);
      let j = c.idx;
      for (let k = 0; k < 40 && j > 0 && (!SURFACE[T.surf[j]].firm || T.jump[j] || busy(j) || nearSpot(T.x[j], T.y[j], VENT_R + P.r)); k++) j--;
      ev.push({ type: "unstick", i: c.i, x: c.x, y: c.y });
      Object.assign(c, { x: T.x[j], y: T.y[j], a: Math.atan2(T.ty[j], T.tx[j]), vx: 0, vy: 0, steer: 0, spin: 0, idx: j, ghost: 1.5 });
      c.prog = c.chkProg = progress(c); c.chkT = time; c.ai.stuck = c.ai.back = 0;
    }

    // nitro sulla pista: fino a 3 bombolette, una ogni 4–8 s, mai su fango, acqua, salti o traguardo
    function updatePickups(dt) {
      pickupTimer -= dt;
      if (pickupTimer <= 0 && pickups.length < 3) {
        pickupTimer = 4 + R() * 4;
        for (let tries = 0; tries < 10; tries++) {
          const i = (R() * T.N) | 0;
          if (!SURFACE[T.surf[i]].firm || T.jump[i] || i < 10 || i > T.N - 10) continue;
          const o = (R() * 2 - 1) * T.hw * 0.6;
          if (nearSpot(T.x[i] - T.ty[i] * o, T.y[i] + T.tx[i] * o, VENT_R + 8)) continue;
          pickups.push({ x: T.x[i] - T.ty[i] * o, y: T.y[i] + T.tx[i] * o, t: 0 });
          break;
        }
      }
      for (const p of pickups) p.t += dt;
      for (const c of cars) {
        if (c.z > 6) continue;
        for (let k = pickups.length - 1; k >= 0; k--) {
          const p = pickups[k];
          if (Math.hypot(p.x - c.x, p.y - c.y) < 10) { pickups.splice(k, 1); c.nitro = Math.min(9, c.nitro + 1); ev.push({ type: "pick", i: c.i, x: p.x, y: p.y }); }
        }
      }
    }

    // i soffioni: avanti col ciclo, e chi è a terra sopra una bocca che soffia vola via
    function updateVents() {
      vents.forEach((v, k) => {
        const { state, at } = ventState(k, vents.length, time);
        if (state === 2 && v.state !== 2) { v.n++; ev.push({ type: "blow", k, x: v.x, y: v.y }); }
        v.state = state; v.at = at;
        if (state !== 2) return;
        for (const c of cars) {
          const dx = c.x - v.x, dy = c.y - v.y, d = Math.hypot(dx, dy);
          if (c.done || c.z > 2 || c.vent[k] === v.n || d >= VENT_R) continue;
          c.vent[k] = v.n;
          // metà della velocità se ne va nel getto, che spinge anche un po' via dalla bocca
          c.vx = c.vx * 0.5 + (dx / (d || 1)) * 40; c.vy = c.vy * 0.5 + (dy / (d || 1)) * 40;
          c.z = 1; c.vz = VENT_LIFT;
          c.spin = 0.8; c.spinV = (R() < 0.5 ? -1 : 1) * (8 + R() * 4);
          ev.push({ type: "geyser", i: c.i, x: c.x, y: c.y });
        }
      });
    }

    function rank() {
      const order = [...cars].sort((a, b) => (a.done !== b.done ? (a.done ? -1 : 1) : a.done ? a.time - b.time : b.prog - a.prog));
      order.forEach((c, k) => (c.place = k + 1));
    }

    function step(inputs = [], humans = Array.from({ length: CARS }, (_, i) => !!inputs[i]), dt = DT) {
      ev = []; drive = inputs; human = humans;
      time += dt;
      rubberBand();
      for (const c of cars) updateCar(c, inputs[c.i] || aiInput(c, dt), dt);
      collide();
      for (const c of cars) unstick(c);
      updateVents();
      updatePickups(dt);
      rank();
      // finita: tutti arrivati, o i giocatori arrivati da 3 s, o 15 s dopo il primo
      const hs = cars.filter((c) => human[c.i]);
      over = cars.every((c) => c.done) || (hs.length > 0 && hs.every((c) => c.done) && time - finishedAt > 3)
        || (finishedAt > 0 && time - finishedAt > 15);
      return ev;
    }

    return {
      T, track, rev, seed, solo, cars, pickups, vents, step,
      ai: (i, dt = DT) => aiInput(cars.find((c) => c.i === i), dt),   // i comandi che darebbe il computer: per i test
      get time() { return time; },
      get over() { return over; },
      get best() { return best; },
    };
  }

  return { LAPS, CARS, STEP, DT, PATH_DT, PATH_MAX, VENT_R, VENT_CYCLE, VENT_WARN, VENT_BLOW, OIL_R, TRACKS, trackDef, buildTrack, radius, locate, rng, race };
});
