// Fango — la TV: disegno, suoni, interfaccia e flusso della coppa. La gara (piste,
// fisica, IA, giri e record) è in sim.js; qui si ricavano dai suoi eventi suoni,
// vibrazioni e particelle.
// Coordinate logiche 640×360, disegnate S volte più grandi: da 1280×720 a 1920×1080,
// secondo i pixel veri dello schermo (vedi fit).
(() => {
  "use strict";
  const Net = window.FangoNet, Sim = window.FangoSim;
  const { TRACKS, LAPS, STEP, DT, PATH_DT, PATH_MAX, locate, rng } = Sim;
  const W = 640, H = 360;
  const $ = (s) => document.querySelector(s);
  const cv = $("#game"), ctx = cv.getContext("2d");

  // risoluzione: il canvas segue i pixel veri dello schermo (grandezza a video ×
  // devicePixelRatio), così una TV Full HD non vede un 1280×720 ingrandito. Mai sotto
  // 1280×720 (S = 2) e mai sopra 1920×1080 (S = 3): più su le TV lente non tengono i 60 fps.
  // S va a quarti, così le misure restano intere e un pixel in più non ridisegna tutto.
  const S_MIN = 2, S_MAX = 3;
  let S = 0;
  function fit() {
    const px = cv.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    const s = Math.max(S_MIN, Math.min(S_MAX, Math.round(px / W * 4) / 4));
    if (s === S) return false;
    S = s; cv.width = W * S; cv.height = H * S;
    return true;
  }
  fit();
  // finestra ridimensionata o spostata su un altro schermo: pista ridisegnata, segni delle gomme riscalati
  let refit = 0;
  addEventListener("resize", () => {
    clearTimeout(refit);
    refit = setTimeout(() => {
      if (!fit() || !T) return;
      bg = paintTrack(T);
      const old = skid;
      newSkid(); skidG.drawImage(old, 0, 0, W, H);
    }, 200);
  });

  // il verso delle piste: lo sceglie RETRO nella sala d'attesa, e vale per la coppa o la gara scelta
  let rev = false;
  const trackTitle = (no) => TRACKS[no].name + (rev ? " al contrario" : "");

  // ------------------------------------------------------------ disegno della pista (una volta)
  // La grafica viene da Gemini (design/ sono i bozzetti, img/ gli asset scontornati):
  // texture di terreno e strada ripetute, oggetti di contorno a fogli 4×2 da 160 px.
  const ART = {};
  const ART_FILES = ["auto", "nitro", "cava-terreno", "cava-strada", "cava-oggetti", "palude-terreno", "palude-strada", "palude-oggetti", "dune-terreno", "dune-strada", "dune-oggetti", "lago-terreno", "lago-strada", "lago-oggetti", "crocevia-terreno", "crocevia-strada", "crocevia-oggetti", "fiume-terreno", "fiume-strada", "fiume-oggetti", "guadi", "soffioni-terreno", "soffioni-strada", "soffioni-oggetti", "soffione", "cantiere-terreno", "cantiere-strada", "cantiere-asfalto", "cantiere-oggetti", "olio", "miniera-terreno", "miniera-strada", "miniera-oggetti", "galleria", "fango", "ghiaccio", "pozzanghere", "schizzi", "spruzzi", "nitro-fiamma", "testacoda"];
  const loadArt = () => Promise.all(ART_FILES.map((n) => new Promise((ok) => {
    const im = new Image();
    im.onload = () => { ART[n] = im; ok(); };
    im.onerror = () => ok();            // senza un'immagine si disegna a tinta unita
    im.src = `img/${n}.webp`;
  })));
  const CELL = 160;

  // ombra di ogni auto: la sua sagoma (auto.webp) annerita e sfocata, calcolata una volta. La
  // sfocatura è un rimpicciolimento e un ingrandimento con lo smoothing, che va anche sui browser
  // delle TV senza ctx.filter. Il bordo SHADOW_PAD lascia spazio alla sfumatura.
  const SHADOW_PAD = 16, shadows = [];
  function makeShadows() {
    if (!ART.auto) return;
    const full = CELL + 2 * SHADOW_PAD, small = Math.round(full / 6);
    for (let i = 0; i < 4; i++) {
      const sil = document.createElement("canvas"); sil.width = sil.height = full;
      const g = sil.getContext("2d");
      g.drawImage(ART.auto, i * CELL, 0, CELL, CELL, SHADOW_PAD, SHADOW_PAD, CELL, CELL);
      g.globalCompositeOperation = "source-in"; g.fillStyle = "#000"; g.fillRect(0, 0, full, full);
      const lo = document.createElement("canvas"); lo.width = lo.height = small;
      const lg = lo.getContext("2d"); lg.imageSmoothingQuality = "high"; lg.drawImage(sil, 0, 0, small, small);
      const out = document.createElement("canvas"); out.width = out.height = full;
      const og = out.getContext("2d"); og.imageSmoothingQuality = "high"; og.drawImage(lo, 0, 0, full, full);
      shadows[i] = out;
    }
  }

  function paintTrack(T) {
    const c = document.createElement("canvas"); c.width = W * S; c.height = H * S;
    const g = c.getContext("2d"); g.scale(S, S);
    const R = rng(T.N * 7 + 3), def = T.def;
    const tex = (name, color) => {
      const im = ART[`${def.art}-${name}`];
      if (!im) return color;
      // grandezza scelta a 1280×720: la stessa a ogni risoluzione
      const p = g.createPattern(im, "repeat"); p.setTransform(new DOMMatrix().scale(1 / S_MIN)); return p;
    };
    g.fillStyle = tex("terreno", def.ground[0]); g.fillRect(0, 0, W, H);

    const path = () => { g.beginPath(); g.moveTo(T.x[0], T.y[0]); for (let i = 1; i < T.N; i++) g.lineTo(T.x[i], T.y[i]); g.closePath(); };
    const across = (i, f) => { const o = T.hw * f; return [T.x[i] - T.ty[i] * o, T.y[i] + T.tx[i] * o]; };
    const line = (f) => { g.beginPath(); for (let i = 0; i <= T.N; i++) g.lineTo(...across(i % T.N, f)); };
    g.lineJoin = "round"; g.lineCap = "round";
    // dove la strada passa in galleria il terreno attorno è la montagna, più scura
    if (T.dark) for (const run of tunnelRuns(T)) { g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = def.w + 70; g.lineCap = "butt"; g.stroke(run.path); g.lineCap = "round"; }
    path(); g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = def.w + 18; g.stroke();      // ombra del terrapieno
    const [edgeDark, edgeLight] = def.edge || ["#3b2618", "#8a6440"];
    path(); g.strokeStyle = edgeDark; g.lineWidth = def.w + 10; g.stroke();
    path(); g.strokeStyle = edgeLight; g.lineWidth = def.w + 4; g.stroke();
    path(); g.strokeStyle = tex("strada", def.dirt); g.lineWidth = def.w; g.stroke();
    // solchi lasciati dalle gomme
    g.lineWidth = 1.2;
    for (const f of [-0.55, -0.3, 0.3, 0.55]) { line(f); g.strokeStyle = "rgba(40,20,5,.12)"; g.stroke(); }
    // i tratti d'asfalto (superficie 5), tagliati dritti di traverso, con la riga bianca tratteggiata in
    // mezzo come nel bozzetto del Cantiere
    for (let a = 0; a < T.N; a++) {
      if (T.surf[a] !== 5 || T.surf[(a - 1 + T.N) % T.N] === 5) continue;
      let n = 0; while (n < T.N && T.surf[(a + n) % T.N] === 5) n++;
      const run = new Path2D(), mid = new Path2D();
      for (let k = 0; k <= n; k++) { const i = (a + k) % T.N; run.lineTo(T.x[i], T.y[i]); }
      g.save(); g.lineCap = "butt";
      g.strokeStyle = tex("asfalto", "#5f5f66"); g.lineWidth = def.w; g.stroke(run);
      g.setLineDash([7, 7]); g.strokeStyle = "rgba(245,245,240,.85)"; g.lineWidth = 1.6; g.stroke(run);
      g.restore();
    }
    if (T.river) paintRiver(g, T, R);

    // fango, acqua e ghiaccio su un foglio a parte, ritagliato sulla forma della pista
    const pc = document.createElement("canvas"); pc.width = W * S; pc.height = H * S;
    const pg = pc.getContext("2d"); pg.scale(S, S);
    // pozze di fango (1), d'acqua (2) e lastre di ghiaccio (4) disegnate da Gemini: fango.webp,
    // pozzanghere.webp e ghiaccio.webp, 6 celle da 200 px ciascuno. Se un foglio manca, chiazze
    // tonde disegnate qui: bordo, due tinte per il fondo (la prima nel p dei casi), riflesso.
    const POOLS = { 1: ART.fango, 2: ART.pozzanghere, 4: ART.ghiaccio }, blobs = [];
    const BLOB = {
      1: { rim: "#2e1b0c", fill: ["#5a3a1e", "#4a2e17"], p: 0.6, shine: "rgba(255,225,190,.16)" },
      2: { rim: "#24506f", fill: ["#3d78a8", "#5a9ac8"], p: 0.7, shine: "rgba(255,255,255,.35)" },
      4: { rim: "#7d9fbd", fill: ["#cfe6f5", "#b5d6ee"], p: 0.6, shine: "rgba(255,255,255,.7)" },
    };
    for (let i = 0; i < T.N; i++) {
      const s = T.surf[i];
      if (BLOB[s] && !POOLS[s]) for (let k = 0; k < 3; k++) blobs.push({ s, p: across(i, (R() * 2 - 1) * 0.7), r: T.hw * (0.35 + R() * 0.3) });
    }
    // prima il bordo scuro, poi la pozza: si legge come un avvallamento
    for (const b of blobs) { pg.fillStyle = BLOB[b.s].rim; pg.beginPath(); pg.arc(...b.p, b.r + 1.6, 0, 7); pg.fill(); }
    for (const b of blobs) {
      const k = BLOB[b.s]; pg.fillStyle = k.fill[R() < k.p ? 0 : 1];
      pg.beginPath(); pg.arc(...b.p, b.r, 0, 7); pg.fill();
    }
    for (const b of blobs) if (R() < 0.35) {      // riflessi
      pg.fillStyle = BLOB[b.s].shine;
      pg.beginPath(); pg.ellipse(b.p[0] - b.r * 0.3, b.p[1] - b.r * 0.35, b.r * 0.35, b.r * 0.15, -0.4, 0, 7); pg.fill();
    }
    // Ogni tratto di fango, d'acqua o di ghiaccio ha alcune pozze in fila, col lato lungo nel
    // verso della strada, una dopo l'altra senza sovrapporsi (i bordi non si coprono), allungate
    // quanto basta a coprire tutto il tratto in cui la superficie frena o fa scivolare.
    for (let a = 0; a < T.N; a++) {
      const sf = T.surf[a], pools = POOLS[sf];
      if (!pools || sf === T.surf[(a - 1 + T.N) % T.N]) continue;
      let n = 0; while (n < T.N && T.surf[(a + n) % T.N] === sf) n++;
      if (T.fords && T.fords.some((f) => (f.i - a + T.N) % T.N < n)) continue;
      // il fango invece si sovrappone bene (bordo di fango su fango): pozze fitte che
      // seguono anche le curve strette
      const mud = sf === 1, len = n * T.step, k = Math.max(1, Math.round(len / (T.hw * (mud ? 1 : 2.6))));
      const along = mud ? T.hw * 2.1 : len / k + 2, wide = Math.min(T.hw * (mud ? 2.1 : 2.6), along);
      for (let j = 0; j < k; j++) {
        const i = (a + Math.floor((j + 0.5) * n / k)) % T.N, cell = (R() * 6) | 0;
        pg.save(); pg.translate(...across(i, (R() * 2 - 1) * 0.15)); pg.rotate(Math.atan2(T.ty[i], T.tx[i]) + (R() - 0.5) * 0.2);
        pg.drawImage(pools, (cell % 3) * 200, (cell / 3 | 0) * 200, 200, 200, -along / 2, -wide / 2, along, wide);
        pg.restore();
      }
    }
    pg.globalCompositeOperation = "destination-in";
    pg.beginPath(); pg.moveTo(T.x[0], T.y[0]); for (let i = 1; i < T.N; i++) pg.lineTo(T.x[i], T.y[i]); pg.closePath();
    pg.lineJoin = "round"; pg.lineWidth = def.w + 2; pg.strokeStyle = "#000"; pg.stroke();
    g.drawImage(pc, 0, 0, W, H);
    if (T.fords) paintFords(g, T);
    for (let i = 0; i < T.N; i++) {
      if (T.surf[i] === 2 && !POOLS[2] && R() < 0.25) { const [px, py] = across(i, (R() * 2 - 1) * 0.6); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(px, py, 3 + R() * 4, 1); }
      if (T.surf[i] === 3 && i % 3 === 0) {
        const a = across(i, -0.95), b = across(i, 0.95);
        g.strokeStyle = (i / 3) & 1 ? "rgba(0,0,0,.22)" : "rgba(255,255,255,.18)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      }
      if (T.jump[i] && !T.jump[(i - 1 + T.N) % T.N]) {
        // rampa: chiara in salita, ombra dopo il ciglio, frecce gialle come nei bozzetti
        for (let k = -4; k < 4; k++) {
          const j = (i + k + T.N) % T.N, a = across(j, -1), b = across(j, 1);
          g.strokeStyle = k < 2 ? `rgba(255,240,200,${0.12 + (k + 4) * 0.06})` : "rgba(0,0,0,.4)"; g.lineWidth = STEP + 0.5;
          g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
        }
        for (const f of [-0.5, 0, 0.5]) {
          const [px, py] = across((i - 3 + T.N) % T.N, f), ang = Math.atan2(T.ty[i], T.tx[i]);
          g.save(); g.translate(px, py); g.rotate(ang);
          g.beginPath(); g.moveTo(-3, -4); g.lineTo(2, 0); g.lineTo(-3, 4); g.lineTo(-5, 4); g.lineTo(0, 0); g.lineTo(-5, -4); g.closePath();
          g.fillStyle = "#ffd04a"; g.strokeStyle = "#5a2a10"; g.lineWidth = 0.8; g.fill(); g.stroke(); g.restore();
        }
      }
    }
    // cordoli bianchi e rossi lungo il bordo, dove la pista curva (un po' prima e dopo).
    // Un punto vale solo se cade fuori dalla carreggiata: nei tornanti stretti il bordo
    // interno si ripiega su sé stesso e finirebbe in mezzo alla strada, o su un altro tratto.
    const curve = new Uint8Array(T.N);
    for (let i = 0; i < T.N; i++) {
      const a = (i - 6 + T.N) % T.N, b = (i + 6) % T.N;
      if (Math.abs(T.tx[a] * T.ty[b] - T.ty[a] * T.tx[b]) >= 0.2) for (let k = -4; k <= 4; k++) curve[(i + k + T.N) % T.N] = 1;
    }
    const CURB = 1 + 1.5 / T.hw;
    for (const side of [-1, 1]) {
      const ok = new Uint8Array(T.N);
      for (let i = 0; i < T.N; i++) {
        if (!curve[i]) continue;
        const [px, py] = across(i, side * CURB);
        ok[i] = Math.abs(locate(T, px, py, i, true).lat) > T.hw - 0.5 ? 1 : 0;
      }
      // tratti continui: si parte da un punto senza cordolo, così nessun tratto è spezzato a metà
      const from = ok.indexOf(0);
      if (from < 0) continue;
      const runs = [];
      let run = null;
      for (let k = 1; k <= T.N; k++) {
        const i = (from + k) % T.N;
        if (!ok[i]) { run = null; continue; }
        if (!run) runs.push((run = []));
        run.push(across(i, side * CURB));
      }
      g.lineJoin = "round"; g.lineCap = "butt";
      for (const r of runs) {
        if (r.length < 3) continue;
        g.beginPath(); g.moveTo(...r[0]); for (const p of r) g.lineTo(...p);
        g.setLineDash([]); g.lineWidth = 4.4; g.strokeStyle = "#2a170c"; g.stroke();
        g.lineWidth = 3; g.strokeStyle = "#ece4d4"; g.stroke();
        g.setLineDash([4.5, 4.5]); g.strokeStyle = "#c8322a"; g.stroke();
      }
      g.setLineDash([]);
    }
    g.lineCap = "round";
    // le bocche dei soffioni, spente: il bordo di zolfo segna fin dove arriva il getto
    if (ART.soffione) for (const v of T.vents) ventCell(g, 0, v.x, v.y, VENT_SIZE);
    // le chiazze d'olio: olio.webp di Gemini, 6 celle da 200 px; la macchia è circa tre quarti della
    // cella, il resto sono gocce attorno
    if (ART.olio) T.oil.forEach((p, k) => {
      const size = Sim.OIL_R * 2.7;
      g.save(); g.translate(p.x, p.y); g.rotate(R() * 7);
      g.drawImage(ART.olio, (k % 3) * 200, ((k / 3) | 0) % 2 * 200, 200, 200, -size / 2, -size / 2, size, size);
      g.restore();
    });
    // traguardo a scacchi
    for (let k = -6; k < 6; k++) for (let r = 0; r < 2; r++) {
      const o = (k + 0.5) * (def.w / 12), a = r * 4 - 4;
      const px = T.x[0] - T.ty[0] * o + T.tx[0] * a, py = T.y[0] + T.tx[0] * o + T.ty[0] * a;
      g.fillStyle = (k + r) & 1 ? "#111" : "#f4f4f4";
      g.save(); g.translate(px, py); g.rotate(Math.atan2(T.ty[0], T.tx[0])); g.fillRect(0, -def.w / 24, 4, def.w / 12 + 0.3); g.restore();
    }
    // oggetti di contorno, lontano dalla pista e senza sovrapporsi
    // Sulle piste col fiume gli oggetti di riva (def.bank: canneti, barche…) stanno sulle rive,
    // un po' nell'acqua; gli altri lontano dal fiume.
    const props = ART[`${def.art}-oggetti`], placed = [];
    if (props) {
      g.shadowColor = "rgba(0,0,0,.5)"; g.shadowOffsetX = 3; g.shadowOffsetY = 4; g.shadowBlur = 4;
      const bank = def.bank || [], land = [0, 1, 2, 3, 4, 5, 6, 7].filter((n) => !bank.includes(n));
      const arms = T.river ? T.river.arms : [], rw = T.river ? T.river.w / 2 : 0;
      const near = (px, py, xs, ys, n) => { let d = Infinity; for (let i = 0; i < n; i += 2) d = Math.min(d, Math.hypot(px - xs[i], py - ys[i])); return d; };
      const fromRiver = (px, py) => Math.min(Infinity, ...arms.map((A) => near(px, py, A.x, A.y, A.N)));
      const put = (px, py, size, cells) => {
        if (near(px, py, T.x, T.y, T.N) < T.hw + 9 + size / 2) return false;
        if (placed.some((q) => Math.hypot(q[0] - px, q[1] - py) < (q[2] + size) * 0.5)) return false;
        placed.push([px, py, size]);
        const n = cells[(R() * cells.length) | 0];
        g.save(); g.translate(px, py); if (R() < 0.5) g.scale(-1, 1);
        g.drawImage(props, (n % 4) * CELL, (n >> 2) * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
        g.restore();
        return true;
      };
      for (let k = 0, n = 0; k < 300 && n < 16 && bank.length && arms.length; k++) {
        const A = arms[(R() * arms.length) | 0], j = (R() * A.N) | 0, size = 14 + R() * 10, o = (R() < 0.5 ? -1 : 1) * (rw + size * (0.1 + R() * 0.3));
        // alla confluenza la riva di un braccio può cadere in mezzo a un altro
        if (fromRiver(A.x[j] - A.ty[j] * o, A.y[j] + A.tx[j] * o) < rw + size * 0.05) continue;
        if (put(A.x[j] - A.ty[j] * o, A.y[j] + A.tx[j] * o, size, bank)) n++;
      }
      for (let k = 0; k < 400 && placed.length < 42; k++) {
        const size = 15 + R() * 13, px = 8 + R() * (W - 16), py = 8 + R() * (H - 16);
        if (arms.length && fromRiver(px, py) < rw + 4 + size / 2) continue;
        put(px, py, size, land);
      }
      g.shadowColor = "transparent";
    }
    // bordi scuri come nei bozzetti delle piste
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, def.shade || "rgba(20,10,4,.55)");
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    return c;
  }

  // Il fiume, come nel bozzetto di Fiume Torto: rive di sassi grigi, acqua verde-azzurra più
  // scura nel mezzo, righe di schiuma nel verso della corrente. A strati, un braccio dopo l'altro,
  // così alla confluenza l'acqua di un braccio copre le rive dell'altro.
  const RIVER = { outline: "#26332c", shore: "#9b9a92", water: "#4f979a", deep: "rgba(56,128,141,.6)", stones: ["#8f8e86", "#a9a79e", "#7e7e7a", "#b5b2a8"] };
  // una linea lungo un braccio, spostata di f px di lato; wave la fa ondeggiare un po' attorno a f
  const riverLine = (A, f, wave = 0, ph = 0) => {
    const p = new Path2D();
    for (let i = 0; i < A.N; i++) { const o = f + wave * Math.sin(i * 0.11 + ph); p.lineTo(A.x[i] - A.ty[i] * o, A.y[i] + A.tx[i] * o); }
    return p;
  };
  function paintRiver(g, T, R) {
    const { arms, w } = T.river, rw = w / 2;
    const layer = (width, style) => { g.lineWidth = width; g.strokeStyle = style; for (const A of arms) g.stroke(riverLine(A, 0)); };
    layer(w + 11, RIVER.outline);
    layer(w + 8, RIVER.shore);
    // sassi lungo le due rive, col contorno scuro
    for (const A of arms) for (let i = 0; i < A.N; i++) for (const side of [-1, 1]) {
      if (R() < 0.35) continue;
      const o = side * (rw + 1.5 + (R() - 0.5) * 3), r = 1.3 + R() * 1.6, px = A.x[i] - A.ty[i] * o, py = A.y[i] + A.tx[i] * o;
      g.fillStyle = RIVER.outline; g.beginPath(); g.ellipse(px, py, r + 0.6, r * 0.8 + 0.6, R() * 3, 0, 7); g.fill();
      g.fillStyle = RIVER.stones[(R() * 4) | 0]; g.beginPath(); g.ellipse(px, py, r, r * 0.8, R() * 3, 0, 7); g.fill();
    }
    layer(w, RIVER.water);
    layer(w * 0.62, RIVER.deep);
    layer(w * 0.3, RIVER.deep);
    // righe di schiuma ferme: tratti corti lungo la corrente
    g.lineWidth = 0.9;
    for (const A of arms) for (let k = 0; k < A.N / 5; k++) {
      const i = (R() * (A.N - 8)) | 0, n = 3 + ((R() * 5) | 0), f = (R() * 2 - 1) * rw * 0.75;
      g.strokeStyle = R() < 0.6 ? "rgba(255,255,255,.75)" : "rgba(170,225,228,.8)";
      g.beginPath(); for (let j = i; j < i + n; j++) g.lineTo(A.x[j] - A.ty[j] * f, A.y[j] + A.tx[j] * f); g.stroke();
    }
  }
  // un guado dove la pista attraversa il fiume: acqua bassa nel bordo di sassi del foglio guadi.webp
  // (celle da 200 px, la corrente verso destra), girata nel verso della corrente e larga quanto la
  // strada coi suoi argini, così il bordo di sassi segna dove finisce il guado
  function paintFords(g, T) {
    if (!ART.guadi) return;
    T.fords.forEach((f, k) => {
      const wide = T.def.w + 16, len = T.river.w + 10, cell = 1 + (k % 2);    // la cella 0 ha poca corrente
      g.save(); g.translate(T.x[f.i], T.y[f.i]); g.rotate(Math.atan2(f.fy, f.fx));
      g.drawImage(ART.guadi, cell * 200 + 2, 46, 196, 108, -wide / 2, -len / 2, wide, len);
      g.restore();
    });
  }
  // la schiuma che scorre col fiume, a ogni fotogramma: tratteggi lungo la corrente che avanzano
  // con il tempo di gara (in pausa si fermano)
  let flowLines = [];
  function makeFlow() {
    flowLines = [];
    if (!T.river) return;
    const rw = T.river.w / 2;
    // righe che ondeggiano e tratti di lunghezze diverse: dritte e regolari sembravano le strisce di una strada
    for (const A of T.river.arms) [-0.6, -0.2, 0.25, 0.6].forEach((f, k) =>
      flowLines.push({ p: riverLine(A, f * rw, rw * 0.18, k * 1.7), dash: [[5, 11, 2, 19], [3, 15, 7, 23], [6, 21, 3, 9], [2, 13, 5, 27]][k], o: k * 7 }));
  }
  function drawFlow() {
    if (!flowLines.length) return;
    ctx.save();
    ctx.lineWidth = 0.9; ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineCap = "round";
    for (const l of flowLines) { ctx.setLineDash(l.dash); ctx.lineDashOffset = l.o - race.time * 32; ctx.stroke(l.p); }
    ctx.restore();
  }

  // I soffioni (vedi sim.js): soffione.webp di Gemini, celle da 200 px. 0 la bocca spenta (nello
  // sfondo), 1 e 2 la bocca che ribolle (l'avviso, alternate), 3 il getto che parte, 4 e 5 il getto
  // pieno, 6 e 7 nuvolette di vapore. VENT_SIZE: la bocca col bordo di zolfo, grande quanto il getto.
  const VENT_SIZE = Sim.VENT_R * 2.4;
  const ventCell = (g, k, x, y, size, rot = 0) => {
    g.save(); g.translate(x, y); if (rot) g.rotate(rot);
    g.drawImage(ART.soffione, (k % 4) * 200, (k >> 2) * 200, 200, 200, -size / 2, -size / 2, size, size);
    g.restore();
  };
  let steam = [];         // nuvolette che si staccano dai soffioni, salgono e svaniscono
  function puff(x, y, n, sp, size, life) {
    for (let k = 0; k < n; k++)
      steam.push({ x: x + rnd(3), y: y + rnd(3), vx: rnd(sp), vy: rnd(sp) - sp * 0.4, t: 0, life: life * (0.7 + Math.random() * 0.6),
        size: size * (0.7 + Math.random() * 0.6), cell: 6 + ((Math.random() * 2) | 0), rot: Math.random() * 7 });
  }
  function updateSteam(dt) {
    for (const p of steam) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-1.5 * dt); p.vy = p.vy * Math.exp(-1.5 * dt) - 6 * dt; }
    steam = steam.filter((p) => p.t < p.life);
    for (const v of race.vents) {
      if (v.state === 1 && Math.random() < dt * 5) puff(v.x, v.y, 1, 6, 6, 0.7);         // ribolle: fili di vapore
      if (v.state === 2 && Math.random() < dt * 16) puff(v.x, v.y, 1, 28, 11, 1);        // soffia: nuvole che si allargano
    }
  }
  // sotto le auto: la bocca che ribolle, e ribolle ancora sotto il getto
  function drawVentMouths() {
    if (!ART.soffione) return;
    for (const v of race.vents) if (v.state) ventCell(ctx, 1 + (Math.floor(v.at / 0.12) % 2), v.x, v.y, VENT_SIZE);
  }
  // sopra le auto: il getto, che cresce in un quarto di secondo e svanisce alla fine, e le nuvolette
  function drawSteam() {
    if (!ART.soffione) return;
    for (const p of steam) {
      ctx.globalAlpha = 0.75 * (1 - p.t / p.life);
      ventCell(ctx, p.cell, p.x, p.y, p.size * (1 + p.t / p.life), p.rot + p.t * 0.6);
    }
    for (const v of race.vents) {
      if (v.state !== 2) continue;
      const grow = Math.min(1, v.at / 0.25), out = Math.max(0, Math.min(1, (Sim.VENT_BLOW - v.at) / 0.3));
      ctx.globalAlpha = 0.9 * out;
      ventCell(ctx, 3, v.x, v.y - 2, VENT_SIZE * 1.3);
      ventCell(ctx, 4 + (Math.floor(v.at / 0.1) % 2), v.x, v.y - 8 * grow, VENT_SIZE * (1.2 + 1.4 * grow), v.at * 0.8);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ gallerie
  // Nelle gallerie (T.dark, le zone tunnel di sim.js) è buio pesto, come nel bozzetto della Miniera
  // Buia: un velo quasi nero sopra la strada e le pareti, bucato dai fari di ogni auto, dalle
  // lanterne sulle pareti e dalle bombolette; sopra, solo dentro le gallerie, la luce gialla. Velo e
  // luce si disegnano su fogli a metà risoluzione e poi ingranditi: costa poco e i bordi vengono
  // morbidi. galleria.webp di Gemini, celle da 200 px: 0 e 1 gli ingressi, 2 e 3 le lanterne.
  const BEAM = 80, BEAM_W = 0.42, VEIL = "rgba(4,3,6,.96)", WARM = "255,214,130", LAMP = "255,186,90";
  // i tratti di pista in galleria: primo punto, quanti punti, e la linea che li segue
  function tunnelRuns(T) {
    const runs = [];
    for (let a = 0; a < T.N; a++) {
      if (!T.dark[a] || T.dark[(a - 1 + T.N) % T.N]) continue;
      let n = 0; while (n < T.N && T.dark[(a + n) % T.N]) n++;
      const path = new Path2D();
      for (let j = 0; j <= n; j++) { const i = (a + j) % T.N; path.lineTo(T.x[i], T.y[i]); }
      runs.push({ a, n, path });
    }
    return runs;
  }
  let dark = null;
  function makeDark(T) {
    dark = null;
    const runs = tunnelRuns(T);
    if (!runs.length) return;
    const k = 0.5, sheet = () => { const c = document.createElement("canvas"); c.width = W * k; c.height = H * k; return c; };
    const veil = sheet(), g = veil.getContext("2d");
    g.scale(k, k); g.lineCap = "butt"; g.lineJoin = "round"; g.strokeStyle = VEIL; g.lineWidth = T.def.w + 34;
    const lamps = [], portals = [];
    for (const { a, n, path } of runs) {
      g.stroke(path);
      // lanterne sulle pareti, una ogni 60 px, alternate da una parte e dall'altra
      for (let j = 8, side = 1; j < n - 4; j += 15, side = -side) {
        const i = (a + j) % T.N, o = side * (T.hw + 8);
        lamps.push({ x: T.x[i] - T.ty[i] * o, y: T.y[i] + T.tx[i] * o, cell: 2 + (lamps.length % 2) });
      }
      // gli ingressi ai due capi, con l'apertura verso fuori
      portals.push({ i: a, out: -1, cell: 0 }, { i: (a + n - 1) % T.N, out: 1, cell: 1 });
    }
    dark = { veil, layer: sheet(), glow: sheet(), k, lamps, portals };
  }
  // un fascio a ventaglio davanti al muso, o una macchia tonda, sfumati verso il bordo
  function beam(g, x, y, a, rgb, al) {
    const gr = g.createRadialGradient(x, y, 2, x, y, BEAM);
    gr.addColorStop(0, `rgba(${rgb},${al})`); gr.addColorStop(0.55, `rgba(${rgb},${al * 0.75})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.arc(x, y, BEAM, a - BEAM_W, a + BEAM_W); g.closePath(); g.fill();
  }
  function spot(g, x, y, r, rgb, al) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${al})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  function drawDark() {
    if (!dark) return;
    const { veil, layer, glow, k, lamps, portals } = dark, lg = layer.getContext("2d"), gg = glow.getContext("2d");
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = "copy"; lg.drawImage(veil, 0, 0);
    lg.setTransform(k, 0, 0, k, 0, 0); lg.globalCompositeOperation = "destination-out";
    gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalCompositeOperation = "source-over"; gg.clearRect(0, 0, glow.width, glow.height); gg.setTransform(k, 0, 0, k, 0, 0);
    for (const c of cars) {
      const { x, y, a } = pose(c), nx = x + Math.cos(a) * 8, ny = y + Math.sin(a) * 8;
      beam(lg, nx, ny, a, "0,0,0", 1);
      beam(gg, nx, ny, a, WARM, 0.45);
      spot(lg, x, y, 14, "0,0,0", 0.8);            // l'auto stessa si intravede
    }
    for (const l of lamps) { spot(lg, l.x, l.y, 24, "0,0,0", 0.85); spot(gg, l.x, l.y, 20, LAMP, 0.5); }
    for (const p of race.pickups) spot(lg, p.x, p.y, 10, "0,0,0", 0.85);
    // la luce gialla resta dentro le gallerie
    gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalCompositeOperation = "destination-in"; gg.drawImage(veil, 0, 0);
    ctx.drawImage(layer, 0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(glow, 0, 0, W, H);
    // in galleria si vedono anche i fanalini rossi dietro
    for (const c of cars) {
      if (!T.dark[c.idx]) continue;
      const { x, y, a } = pose(c), bx = x - Math.cos(a) * 9, by = y - Math.sin(a) * 9;
      for (const side of [-1, 1]) spot(ctx, bx - Math.sin(a) * 3.5 * side, by + Math.cos(a) * 3.5 * side, 3, "255,40,30", 0.9);
    }
    ctx.restore();
    if (!ART.galleria) return;
    for (const l of lamps) cellAt(ART.galleria, l.cell, l.x, l.y, 9, 0);
    // l'ingresso: rocce e travi attorno a un'apertura trasparente (lì si vede il buio), con l'apertura
    // verso fuori e la trave un po' dentro la galleria
    for (const p of portals) {
      const ang = Math.atan2(T.ty[p.i], T.tx[p.i]) + (p.out > 0 ? Math.PI : 0), size = T.def.w + 36, inside = size * 0.15;
      cellAt(ART.galleria, p.cell, T.x[p.i] + Math.cos(ang) * inside, T.y[p.i] + Math.sin(ang) * inside, size, ang + Math.PI / 2);
    }
  }
  // una cella da 200 px di un foglio 3×2, grande size e girata di rot
  function cellAt(img, k, x, y, size, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.drawImage(img, (k % 3) * 200, ((k / 3) | 0) * 200, 200, 200, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  // ------------------------------------------------------------ gara
  let race = null, T = null, cars = [], bg = null, skid = null, skidG = null;
  let parts = [], trackNo = 0;
  // la scelta nella sala d'attesa: sel 0 è la coppa su tutte le piste, sel k la pista k - 1 da sola.
  // cup sono le piste da correre in fila, round quella in corso (trackNo = cup[round]); punti per
  // piazzamento sommati per posto (auto)
  const POINTS = [10, 6, 3, 1];
  let sel = 0, cup = [0], round = 0;
  let cupPts = [0, 0, 0, 0], cupGain = [0, 0, 0, 0];
  const lastRound = () => round === cup.length - 1;
  const cupEnd = () => lastRound() && cup.length > 1;       // l'ultima gara di una coppa vera
  let phase = "intro", clock = 0, countdown = 0, resultsTimer = 0;

  // i migliori giri per pista e verso, salvati sulla TV: i primi REC_TOP, uno per nome, dal più
  // veloce. Quali giri contano lo decide sim.js (lap.ranked: solo chi guida davvero); il primo è il
  // record, e solo lui tiene l'auto e il giro (path: x, y, a ogni PATH_DT) che il fantasma rifà.
  // Prima si salvava il solo record, un oggetto invece di una lista: diventa il primo della lista.
  // I record più vecchi non hanno il giro.
  const REC = "fango.records", REC_TOP = 3;
  const records = {};
  const isPath = (p) => Array.isArray(p) && p.length >= 6 && p.length % 3 === 0 && p.length <= PATH_MAX * 3 && p.every(Number.isFinite);
  try {
    const r = JSON.parse(localStorage.getItem(REC) || "{}");
    for (const [k, v] of Object.entries(r && typeof r === "object" ? r : {})) {
      const list = (Array.isArray(v) ? v : [v]).filter((e) => e && Number.isFinite(e.t) && e.t > 0 && typeof e.name === "string")
        .map((e) => ({ t: e.t, name: e.name.slice(0, 12), ...(isPath(e.path) && [0, 1, 2, 3].includes(e.car) ? { car: e.car, path: e.path } : {}) }))
        .sort((a, b) => a.t - b.t).filter((e, n, all) => all.findIndex((o) => o.name === e.name) === n).slice(0, REC_TOP);
      for (const e of list.slice(1)) { delete e.car; delete e.path; }
      if (list.length) records[k] = list;
    }
  } catch { /* niente archivio: i record valgono finché resta aperta la pagina */ }
  const recKey = (no) => TRACKS[no].name + (rev ? " ↺" : "");
  const boardOf = (no) => records[recKey(no)] || [];
  const recOf = (no) => boardOf(no)[0];
  // un giro che vale: entra in classifica se è tra i primi REC_TOP e migliora il tempo di chi
  // l'ha fatto (un nome compare una volta sola). Restituisce il posto (0 il record) o -1.
  function enterBoard(no, name, t) {
    const list = boardOf(no).filter((e) => e.name !== name || e.t <= t);
    if (list.some((e) => e.name === name)) return -1;
    const at = list.findIndex((e) => e.t > t), n = at < 0 ? list.length : at;
    if (n >= REC_TOP) return -1;
    list.splice(n, 0, { t, name });
    for (const e of list.slice(1)) { delete e.car; delete e.path; }
    records[recKey(no)] = list.slice(0, REC_TOP);
    saveRecords();
    return n;
  }
  function saveRecords() { try { localStorage.setItem(REC, JSON.stringify(records)); } catch { /* modalità privata */ } }
  let newRecord = null, recFlash = 0;     // il record battuto in questa gara
  let newTop = null;                       // il posto migliore preso in classifica in questa gara, se non è il record
  let lastLapSeen = false, lastLapT = 0;  // «ULTIMO GIRO!»: già annunciato, e per quanto resta a video
  // contromano: da quanto un'auto di chi guida va nel verso sbagliato (avviso oltre WRONG_AFTER s)
  const WRONG_AFTER = 1;
  let wrongT = [0, 0, 0, 0];
  // posizioni nei riquadri: quella mostrata cambia solo se la nuova tiene per PLACE_HOLD s, così
  // due auto affiancate non fanno ballare i numeri; a ogni cambio una freccia per PLACE_FLASH s
  // (su verde se ha guadagnato posizioni, giù rossa se le ha perse)
  const PLACE_HOLD = 0.3, PLACE_FLASH = 1.5;
  let shownPlace = [], placeSeen = [], placeFlash = [];
  // etichetta col numero sopra l'auto: alla partenza (conto alla rovescia e primi TAG_START s) e per
  // TAG_AFTER s dopo una rimessa in pista, quando bisogna ritrovare la propria auto
  const TAG_START = 3, TAG_AFTER = 2.5;
  let tagT = [0, 0, 0, 0];
  const wrong = (c) => wrongT[c.i] >= WRONG_AFTER;

  // prova a tempo: il posto che corre da solo contro il fantasma, null nella coppa.
  // Si parte col NITRO dalla sala d'attesa; i giri valgono per i record come in coppa.
  let solo = null, trialLaps = [];
  const carOf = (i) => cars.find((c) => c.i === i);

  // fiammata del nitro: lunga FLAME_W px di gioco, un fotogramma ogni FLAME_FPS s; nitroAt è
  // quando ogni auto l'ha accesa (tempo di gara)
  const FLAME_W = 17, FLAME_FPS = 0.05;
  let nitroAt = [];

  function setupRace() {
    nitroAt = [];
    // un seme nuovo a ogni gara: il computer non guida mai due volte uguale
    // dalla seconda gara della coppa si parte al contrario della classifica: l'ultimo in pole,
    // il primo in fondo. Va calcolata prima di cambiare gara: standings() legge le auto di prima.
    const grid = solo === null && round > 0 && cars.length === 4 ? standings().reverse().map((c) => c.i) : null;
    race = Sim.race({ track: trackNo, rev, solo, grid, seed: (Math.random() * 4294967296) >>> 0, best: recOf(trackNo)?.t ?? Infinity });
    T = race.T; cars = race.cars; trialLaps = [];
    newRecord = null; newTop = null; recFlash = 0; lastLapSeen = false; lastLapT = 0; wrongT = [0, 0, 0, 0];
    shownPlace = []; placeSeen = []; placeFlash = []; tagT = [0, 0, 0, 0];
    for (const c of cars) shownPlace[c.i] = c.place;
    bg = paintTrack(T);
    makeFlow(); makeDark(T);
    newSkid(); body = [];
    parts = []; splashes = []; dizzy = []; steam = []; shakeA = 0;
    makeDust(T.def.dirt, T.def.dustTint ?? 0.4);
    mud = [0, 0, 0, 0];
    dirt = [];
    for (const c of cars) dirt[c.i] = dirtOf(race.seed + c.i * 7919);
  }

  // il foglio dei segni delle gomme, grande quanto il canvas
  function newSkid() {
    skid = document.createElement("canvas"); skid.width = W * S; skid.height = H * S;
    skidG = skid.getContext("2d"); skidG.scale(S, S);
    skidAge = 0;
  }

  // i segni sbiadiscono: ogni SKID_EVERY secondi di gara se ne cancella SKID_FADE dell'opacità,
  // così sulla traiettoria buona restano scuri finché ci si passa e altrove svaniscono in un giro o
  // due (mezza vita ~10 s). A colpi radi e non a ogni fotogramma: l'alfa è a 8 bit, e con passi
  // piccoli i segni chiari si fermerebbero a un velo grigio che non scende più (sotto 0,5/SKID_FADE).
  const SKID_EVERY = 2, SKID_FADE = 0.13;
  let skidAge = 0;
  function fadeSkid(dt) {
    skidAge += dt;
    if (skidAge < SKID_EVERY) return;
    skidAge -= SKID_EVERY;
    skidG.globalCompositeOperation = "destination-out";
    skidG.fillStyle = `rgba(0,0,0,${SKID_FADE})`;
    skidG.fillRect(0, 0, W, H);
    skidG.globalCompositeOperation = "source-over";
  }

  // dagli eventi della gara: suoni, vibrazioni, particelle e l'archivio dei record
  const FX = {
    nitro: (e) => { sfx("nitro"); Net.rumble(e.i, 60); nitroAt[e.i] = race.time; },
    land: (e) => { landFx(e); Net.rumble(e.i, e.v > HARD_LANDING ? 50 : 30); sfx("land"); },
    enter: (e) => { if (e.s === 2) splash(e); sfx(["", "ciaff", "splash", "ghiaia", "cric", "", "olio"][e.s], e.v); },
    wall: (e) => { Net.rumble(e.i, Math.min(120, e.v)); sfx("hit", e.v); burst(e.x, e.y, 5, DUST, 40, 2.5, T.def.dirt); },
    bump: (e) => { sfx("bump", e.v); Net.rumble(e.i, 40); Net.rumble(e.j, 40); },
    spin: (e) => { Net.rumble(e.i, 120); spinFx(e); sfx("sgommata"); },
    // soffioni: il getto che parte (per tutti, piano) e l'auto lanciata in aria, con le stelline ma
    // senza il vortice di polvere a terra
    blow: (e) => { sfx("vapore"); puff(e.x, e.y, 4, 22, 10, 0.9); },
    geyser: (e) => {
      Net.rumble(e.i, 150); sfx("soffio"); puff(e.x, e.y, 6, 40, 12, 1);
      dizzy = dizzy.filter((d) => d.i !== e.i);
      dizzy.push({ i: e.i, t: 0, dir: Math.sign(carOf(e.i)?.spinV || 1), v: (Math.random() * 2) | 0, air: true });
    },
    pick: (e) => { sfx("pick"); Net.rumble(e.i, 25); burst(e.x, e.y, 8, SPARK, 50, 2, "#7fe0ff"); },
    unstick: (e) => { burst(e.x, e.y, 10, DUST, 50, 4, T.def.dirt); Net.rumble(e.i, 80); tagT[e.i] = TAG_AFTER; },
    lap: (e) => {
      if (e.n < LAPS) Net.rumble(e.i, 30);                           // l'ultimo giro vibra col traguardo
      // il primo che entra nell'ultimo giro lo annuncia a tutti
      if (e.i === solo) trialLaps.push(e.t);
      if (e.n === LAPS - 1 && !lastLapSeen) { lastLapSeen = true; lastLapT = 1.6; sfx("ultimo"); }
      // la classifica dei tempi: il record vero e proprio arriva subito dopo, con l'evento record
      const n = e.ranked ? enterBoard(trackNo, nameOf(e.i), e.t) : -1;
      if (n > 0 && (!newTop || n <= newTop.n)) newTop = { n, name: nameOf(e.i), t: e.t };
    },
    record: (e) => {
      // il giro arrotondato al decimo di pixel e al centesimo di radiante: pochi KB per pista
      const path = e.path.map((v, k) => (k % 3 === 2 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10));
      // di solito il giro è già entrato primo in classifica con l'evento lap; se no (un sim.js
      // vecchio, rimasto nella cache, che non dice ranked) entra qui. Poi gli si aggiungono auto e giro
      enterBoard(trackNo, nameOf(e.i), e.t);
      const top = recOf(trackNo);
      if (top?.t !== e.t) return;
      Object.assign(top, { car: e.i, path }); newRecord = top; saveRecords();
      recFlash = 3; sfx("record"); Net.rumble(e.i, 150);
    },
    finish: (e) => { sfx("finish"); Net.rumble(e.i, 200); },
  };

  // segni delle gomme, polvere, fiamma del nitro e fango sulla carrozzeria: solo disegno,
  // ricavati dallo stato dell'auto
  function trail(c, dt) {
    if (c.z > 0.5) return;
    const fx = Math.cos(c.a), fy = Math.sin(c.a), s = c.ground;     // la superficie sotto l'auto, olio compreso
    const lat = -c.vx * fy + c.vy * fx, speed = Math.hypot(c.vx, c.vy);
    const moving = Math.min(1, speed / 40);
    if (s === 1) mud[c.i] = Math.min(1, mud[c.i] + MUD_GAIN * moving * dt);
    else if (s === 2) mud[c.i] *= Math.exp(-MUD_WASH * moving * dt);
    // sul ghiaccio le gomme lo graffiano di bianco; nell'acqua non lasciano segni (nei guadi la
    // corrente porta l'auto di traverso, e li lasciava sull'acqua)
    if (s !== 2 && (Math.abs(lat) > 28 || c.boost > 0 || s === 1)) {
      // sull'asfalto e sull'olio i segni sono neri
      skidG.fillStyle = s === 1 ? "rgba(40,22,8,.35)" : s === 4 ? "rgba(255,255,255,.3)" : s >= 5 ? "rgba(12,12,16,.3)" : "rgba(50,30,15,.16)";
      for (const side of [-1, 1]) skidG.fillRect(c.x - fx * 5 - fy * 3.5 * side - 1, c.y - fy * 5 + fx * 3.5 * side - 1, 2, 2);
    }
    // dalle ruote dietro: polvere su terra e dossi, zolle nel fango (tirate più indietro), gocce
    // nell'acqua; sul ghiaccio trucioli (la polvere, tinta di bianco) solo pattinando di traverso
    // sull'asfalto quasi niente polvere, sull'olio niente
    const rate = s === 0 ? 10 : s === 4 ? Math.min(25, Math.abs(lat) / 2) : s === 5 ? 2 : s === 6 ? 0 : 25;
    if (speed > 30 && Math.random() < dt * rate) {
      const x = c.x - fx * 8, y = c.y - fy * 8, life = 0.5 + Math.random() * 0.4;
      if (s === 1) part(x, y, -c.vx * 0.35 + rnd(30), -c.vy * 0.35 + rnd(30), CLOD, life * 0.7, 1.8 + Math.random() * 1.4, MUD_COL);
      else if (s === 2) part(x, y, -c.vx * 0.25 + rnd(25), -c.vy * 0.25 + rnd(25), DROP, life * 0.7, 3 + Math.random() * 2, WATER_COL);
      else part(x, y, -c.vx * 0.2 + rnd(25), -c.vy * 0.2 + rnd(25), DUST, life, 2.5 + Math.random() * 1.5, T.def.dirt);
    }
    if (c.boost > 0) part(c.x - fx * 9, c.y - fy * 9, -fx * 60 + rnd(10), -fy * 60 + rnd(10), SPARK, 0.25, 1.6, Math.random() < 0.5 ? "#ffd04a" : "#ff6a2a");
  }

  // contromano: muso e moto entrambi contro il verso della pista. Chi fa retromarcia per
  // disincastrarsi (muso giusto, moto all'indietro) o gira in un testacoda no; in aria il
  // conto si ferma. Si azzera appena si torna nel verso giusto.
  function wrongWay(c, dt) {
    if (c.done || !Net.human(c.i)) { wrongT[c.i] = 0; return; }
    if (c.z > 0.5 || c.spin > 0) return;
    const tx = T.tx[c.idx], ty = T.ty[c.idx];
    const along = c.vx * tx + c.vy * ty, facing = Math.cos(c.a) * tx + Math.sin(c.a) * ty;
    const was = wrong(c);
    wrongT[c.i] = along < -15 && facing < -0.3 ? wrongT[c.i] + dt : 0;
    if (wrong(c) && !was) { Net.rumble(c.i, 250); sfx("contromano"); }
  }

  // la posizione nel riquadro: nei primi 2 s di gara il gruppo si sistema in silenzio
  function placeChange(c, dt) {
    const f = placeFlash[c.i];
    if (f) f.t -= dt;
    if (c.place === shownPlace[c.i]) { placeSeen[c.i] = 0; return; }
    placeSeen[c.i] = (placeSeen[c.i] || 0) + dt;
    if (placeSeen[c.i] < PLACE_HOLD) return;
    if (race.time > 2) placeFlash[c.i] = { up: c.place < shownPlace[c.i], t: PLACE_FLASH };
    shownPlace[c.i] = c.place; placeSeen[c.i] = 0;
  }

  // ------------------------------------------------------------ particelle (solo disegno: Math.random va bene)
  // Polvere, zolle di fango e goccioline sono pezzi dei fogli di Gemini, rimpiccioliti una volta
  // per gara in grains (righe DUST, CLOD, DROP; celle da GRAIN px): gli sbuffi di testacoda.webp
  // (celle 2-5) tinti con la terra della pista, le chiazze di schizzi.webp (0, 6, 2) e le gocce
  // sparse di spruzzi.webp (6, 7). La polvere si allarga e svanisce; zolle e gocce fanno un
  // piccolo arco, crescono e tornano piccole come lanciate in aria. Le scintille (nitro,
  // bombolette) sono pallini a tinta unita. Senza i fogli, tutto torna a quadratini.
  const DUST = 0, CLOD = 1, DROP = 2, SPARK = 3, VARIANTS = [4, 3, 2, 1];
  const GRAIN = 40, MUD_COL = "#4a2e17", WATER_COL = "#a8d8f0";
  let grains = null, dustArt = null;
  const rnd = (m) => (Math.random() * 2 - 1) * m;

  // dustArt: testacoda.webp con vortici e sbuffi tinti col colore della terra della pista per
  // tint (le stelline no); grains: i pezzi piccoli, dimezzati due volte perché da 160 a 40 px in
  // un colpo solo lo smoothing li sgrana
  function makeDust(dirtCol, tint) {
    dustArt = grains = null;
    const td = ART.testacoda;
    if (!td) return;
    dustArt = document.createElement("canvas"); dustArt.width = td.width; dustArt.height = td.height;
    const d = dustArt.getContext("2d");
    d.drawImage(td, 0, 0);
    d.globalCompositeOperation = "source-atop"; d.globalAlpha = tint; d.fillStyle = dirtCol;
    d.fillRect(0, 0, 4 * CELL, CELL); d.fillRect(0, CELL, 2 * CELL, CELL);
    if (!ART.schizzi || !ART.spruzzi) return;
    let src = document.createElement("canvas"); src.width = 4 * CELL; src.height = 3 * CELL;
    const g = src.getContext("2d");
    [[dustArt, 2, 3, 4, 5], [ART.schizzi, 0, 6, 2], [ART.spruzzi, 6, 7]].forEach(([img, ...cells], row) =>
      cells.forEach((n, col) => g.drawImage(img, (n % 4) * CELL, (n >> 2) * CELL, CELL, CELL, col * CELL, row * CELL, CELL, CELL)));
    for (let k = 0; k < 2; k++) {
      const half = document.createElement("canvas"); half.width = src.width / 2; half.height = src.height / 2;
      const h = half.getContext("2d"); h.imageSmoothingQuality = "high"; h.drawImage(src, 0, 0, half.width, half.height);
      src = half;
    }
    grains = src;
  }

  function part(x, y, vx, vy, kind, life, size, col) {
    if (parts.length < 500) parts.push({ x, y, vx, vy, kind, life, max: life, size, col,
      v: (Math.random() * VARIANTS[kind]) | 0, ang: Math.random() * 7, spin: rnd(2) });
  }
  // n particelle che si aprono a raggiera, fino a sp px/s
  function burst(x, y, n, kind, sp, size, col) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 7, v = sp * (0.4 + 0.6 * Math.random());
      part(x, y, Math.cos(a) * v, Math.sin(a) * v, kind, 0.4 + Math.random() * 0.4, size * (0.6 + 0.8 * Math.random()), col);
    }
  }
  function updateParts(dt) {
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k];
      p.life -= dt;
      if (p.life <= 0) { parts[k] = parts[parts.length - 1]; parts.pop(); continue; }    // l'ordine non conta
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-3 * dt); p.vy *= Math.exp(-3 * dt);
    }
  }
  // ox, oy: lo spostamento della scossa, in px di gioco (vedi draw)
  function drawParts(ox, oy) {
    for (const p of parts) {
      const u = 1 - p.life / p.max;
      if (!grains || p.kind === SPARK) {
        ctx.globalAlpha = Math.min(1, 1.5 * (1 - u)); ctx.fillStyle = p.col;
        if (p.kind === SPARK) { ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, 7); ctx.fill(); }
        else ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        continue;
      }
      let size;
      if (p.kind === DUST) { size = p.size * (0.6 + 1.2 * (1 - (1 - u) * (1 - u))); ctx.globalAlpha = 0.75 * Math.min(1, 2.5 * (1 - u)); }
      else { size = p.size * (1 + 0.6 * Math.sin(Math.PI * u)); ctx.globalAlpha = Math.min(1, 3 * (1 - u)); }
      // ruotata senza save/restore: possono essere centinaia per fotogramma
      const a = p.ang + p.spin * u, cs = Math.cos(a) * S, sn = Math.sin(a) * S;
      ctx.setTransform(cs, sn, -sn, cs, (p.x + ox) * S, (p.y + oy) * S);
      ctx.drawImage(grains, p.v * GRAIN, p.kind * GRAIN, GRAIN, GRAIN, -size / 2, -size / 2, size, size);
    }
    ctx.setTransform(S, 0, 0, S, ox * S, oy * S);
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ atterraggi
  // Dopo un salto: su terra un anello di polvere che si allarga sotto l'auto (i vortici di
  // testacoda.webp) e sbuffi tutt'intorno, nel fango zolle, nell'acqua niente (schizza già
  // l'ingresso nella pozza). Tanto più grandi quanto più l'auto arriva giù veloce. Chi guida,
  // se atterra forte, fa anche una piccola scossa dello schermo: al più SHAKE_PX px di gioco,
  // finita in ~0,3 s, niente con prefers-reduced-motion.
  const SHAKE_PX = 1.5, HARD_LANDING = 90;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  // le bombolette appena spuntate (vedi draw): crescita con rimbalzo e lampo ad anello
  const POP_T = 0.35, RING_T = 0.4;
  const backOut = (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
  let shakeA = 0, shakeT = 0;
  function landFx(e) {
    const k = Math.min(1, (e.v - 50) / 55);
    if (e.s === 1) burst(e.x, e.y, 6 + 8 * k, CLOD, 40 + 30 * k, 3, MUD_COL);
    else if (e.s !== 2) {
      if (dustArt) splashes.push({ img: dustArt, cell: (Math.random() * 2) | 0, x: e.x, y: e.y, ang: Math.random() * 7,
        from: CAR_SIZE * 0.7, to: CAR_SIZE * (1.3 + 0.7 * k), life: 0.45, over: false, tip: false, t: 0 });
      burst(e.x, e.y, 4 + 6 * k, DUST, 35 + 30 * k, 4, T.def.dirt);
    }
    if (e.v > HARD_LANDING && Net.human(e.i) && !calm.matches) {
      shakeA = Math.max(shakeA, Math.min(SHAKE_PX, 0.8 + (e.v - HARD_LANDING) / 20)); shakeT = 0;
    }
  }
  function updateShake(dt) { shakeT += dt; shakeA = shakeA < 0.05 ? 0 : shakeA * Math.exp(-12 * dt); }

  // ------------------------------------------------------------ fango sulle auto
  // Ogni secondo passato nel fango sporca l'auto, l'acqua ne lava via una parte; ogni gara
  // si riparte puliti. Lo sporco sono gli schizzi di Gemini (schizzi.webp, 8 celle da 160 px)
  // appoggiati sullo sprite dell'auto e ritagliati sulla sua sagoma: compaiono uno alla volta,
  // prima su fiancate vicino alle ruote, paraurti e retro, poi anche su cofano e tetto, e
  // l'acqua toglie per primi gli ultimi arrivati.
  const MUD_GAIN = 0.35, MUD_WASH = 0.8, SPOTS = 16;
  const STREAKS = [1, 4, 5, 7];              // gli schizzi a colata, disegnati in diagonale
  let mud = [0, 0, 0, 0], dirt = [];

  // in coordinate della cella di auto.webp: auto larga ~104 px e lunga ~149, muso in basso
  function dirtOf(seed) {
    const R = rng(seed), spots = [];
    for (let k = 0; k < SPOTS; k++) {
      let x, y;
      if (k < SPOTS * 0.6) {
        const side = R() < 0.5 ? -1 : 1;
        if (R() < 0.7) { x = 80 + side * (32 + R() * 14); y = R() < 0.5 ? 22 + R() * 38 : 100 + R() * 45; }   // ruote
        else { x = 48 + R() * 64; y = R() < 0.5 ? 6 + R() * 14 : 138 + R() * 14; }                          // paraurti
      } else { x = 44 + R() * 72; y = 20 + R() * 120; }                                                     // ovunque
      const n = (R() * 8) | 0;
      // le colate vanno all'indietro, come il fango tirato su dalle ruote
      const a = STREAKS.includes(n) ? -0.87 + (R() - 0.5) * 0.6 : R() * Math.PI * 2;
      spots.push({ n, x, y, a, size: 30 + R() * 22 });
    }
    const cv = document.createElement("canvas"); cv.width = cv.height = CELL;
    return { cv, g: cv.getContext("2d"), spots, shown: 0 };
  }

  // l'auto con i suoi schizzi, ridisegnata solo quando ne cambia il numero; null se pulita
  function dirtyCar(c) {
    const d = dirt[c.i], n = Math.min(SPOTS, Math.floor(mud[c.i] * SPOTS));
    if (!ART.schizzi || !d || n === 0) return null;
    if (n !== d.shown) {
      const g = d.g;
      d.shown = n;
      g.clearRect(0, 0, CELL, CELL);
      g.drawImage(ART.auto, c.i * CELL, 0, CELL, CELL, 0, 0, CELL, CELL);
      g.globalCompositeOperation = "source-atop";
      for (const sp of d.spots.slice(0, n)) {
        g.save(); g.translate(sp.x, sp.y); g.rotate(sp.a);
        g.drawImage(ART.schizzi, (sp.n % 4) * CELL, (sp.n >> 2) * CELL, CELL, CELL, -sp.size / 2, -sp.size / 2, sp.size, sp.size);
        g.restore();
      }
      g.globalCompositeOperation = "source-over";
    }
    return d.cv;
  }

  // ------------------------------------------------------------ spruzzi d'acqua
  // spruzzi.webp di Gemini, 8 celle da 160 px: 0-1 anello d'onda, 2-3 ventaglio rivolto a
  // destra (la punta sul bordo sinistro della cella), 4-5 corona, 6-7 gocce sparse.
  // Entrando in una pozza: un anello che si allarga sotto l'auto, una corona, due ventagli
  // ai lati e qualche goccia, tanto più grandi quanto più l'auto è veloce. Durano meno di
  // un secondo; l'anello resta sotto le auto, il resto sopra.
  let splashes = [];
  function splash(e) {
    if (!ART.spruzzi) return;
    const k = Math.min(1.5, e.v / 110), any = (first) => first + ((Math.random() * 2) | 0);
    const add = (cell, x, y, ang, from, to, life, over, tip = false) => splashes.push({ img: ART.spruzzi, cell, x, y, ang, from, to, life, over, tip, t: 0 });
    add(any(0), e.x, e.y, Math.random() * 7, 6, 16 + 16 * k, 0.7, false);
    add(any(4), e.x, e.y, Math.random() * 7, 8, 12 + 12 * k, 0.4, true);
    add(any(6), e.x, e.y, Math.random() * 7, 6, 12 + 10 * k, 0.5, true);
    for (const side of [-1, 1]) {
      // verso l'esterno e un po' all'indietro, dal fianco dell'auto
      const n = e.a + side * Math.PI / 2, ang = n + side * 0.35;
      add(any(2), e.x + Math.cos(n) * 4, e.y + Math.sin(n) * 4, ang, 5, 10 + 12 * k, 0.45, true, true);
    }
  }
  function updateSplashes(dt) {
    for (let k = splashes.length - 1; k >= 0; k--) if ((splashes[k].t += dt) >= splashes[k].life) splashes.splice(k, 1);
  }
  function drawSplashes(over) {
    for (const p of splashes) {
      if (p.over !== over) continue;
      const u = p.t / p.life, size = p.from + (p.to - p.from) * (1 - (1 - u) * (1 - u));   // si apre in fretta, poi rallenta
      ctx.globalAlpha = 0.9 * Math.min(1, 2.2 * (1 - u));
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
      ctx.drawImage(p.img, (p.cell % 4) * CELL, (p.cell >> 2) * CELL, CELL, CELL, p.tip ? -size * 0.03 : -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ testacoda
  // testacoda.webp di Gemini, 8 celle da 160 px: 0-1 vortice di polvere ad anello (centro vuoto),
  // 2-5 sbuffi di polvere, 6-7 giro di stelline. Al testacoda: sbuffi che si aprono dove l'auto è
  // stata colpita (con gli spruzzi, che si fermano in pausa), un vortice sotto l'auto che gira nel
  // suo verso e la segue, e le stelline che le ruotano sopra ancora un po' dopo.
  const VORTEX_LIFE = 0.8, STARS_LIFE = 1.4;
  let dizzy = [];
  function spinFx(e) {
    if (!ART.testacoda) return;
    const c = carOf(e.i);
    for (let k = 0; k < 4; k++)
      splashes.push({ img: dustArt, cell: 2 + ((Math.random() * 4) | 0), x: e.x + rnd(4), y: e.y + rnd(4), ang: Math.random() * 7,
        from: 4, to: 9 + Math.random() * 6, life: 0.5 + Math.random() * 0.3, over: false, tip: false, t: 0 });
    dizzy = dizzy.filter((d) => d.i !== e.i);
    dizzy.push({ i: e.i, t: 0, dir: Math.sign(c?.spinV || 1), v: (Math.random() * 2) | 0 });
  }
  function updateDizzy(dt) { dizzy = dizzy.filter((d) => (d.t += dt) < STARS_LIFE); }
  // fade: sale in 0,1 s, scende negli ultimi 0,3
  const fade = (t, life) => Math.max(0, Math.min(1, t / 0.1, (life - t) / 0.3));
  function drawVortex() {
    for (const d of dizzy) {
      const c = carOf(d.i);
      if (!c || d.t >= VORTEX_LIFE || d.air) continue;
      const { x, y } = pose(c), size = CAR_SIZE * (1.5 + 0.4 * d.t / VORTEX_LIFE);
      ctx.globalAlpha = 0.85 * fade(d.t, VORTEX_LIFE);
      ctx.save(); ctx.translate(x, y); ctx.rotate(d.dir * d.t * 9);
      ctx.drawImage(dustArt, d.v * CELL, 0, CELL, CELL, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function drawStars() {
    for (const d of dizzy) {
      const c = carOf(d.i);
      if (!c) continue;
      const { x, y, z } = pose(c), size = CAR_SIZE * 0.85;
      ctx.globalAlpha = fade(d.t, STARS_LIFE);
      ctx.save(); ctx.translate(x, y - z * 0.6 - 8);       // sopra la «testa», come nei cartoni ctx.rotate(d.dir * d.t * 5);
      ctx.drawImage(ART.testacoda, (2 + d.v) * CELL, CELL, CELL, CELL, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ disegno
  // auto.webp: 4 celle da 160 px, l'auto vista dall'alto col muso in basso; lunga ~20 px di gioco
  const CAR_SIZE = 21.5;
  // la posa da disegnare: tra il passo precedente e l'attuale (vedi frame). Un salto di
  // più di 20 px in un passo è un teletrasporto (rimessa in pista, nuova gara): niente scia.
  let alpha = 1;
  const prev = [];
  function snapshot() { for (const c of cars) prev[c.i] = { x: c.x, y: c.y, a: c.a, z: c.z }; }
  function pose(c) {
    const p = prev[c.i];
    if (!p || Math.abs(c.x - p.x) + Math.abs(c.y - p.y) > 20) return c;
    const da = Math.atan2(Math.sin(c.a - p.a), Math.cos(c.a - p.a)), u = alpha;
    return { x: p.x + (c.x - p.x) * u, y: p.y + (c.y - p.y) * u, a: p.a + da * u, z: p.z + (c.z - p.z) * u };
  }

  // rollio e beccheggio finti: la scocca si sposta di ~1 px contro l'accelerazione (fuori in curva,
  // avanti in frenata, indietro in partenza) e si schiaccia appena su quell'asse, mentre l'ombra
  // resta ferma sulle ruote. Solo disegno: una molla poco smorzata per auto, spinta
  // dall'accelerazione nel verso dell'auto, così dopo una frenata il muso dondola e torna a posto.
  // In aria e appena rimessa in pista la molla torna a riposo.
  const SWAY_A = 400, SWAY_W = 14, SWAY_Z = 0.45, SWAY_PX = 1, SWAY_SQ = 0.03;
  let body = [];
  function sway(c, dt) {
    let b = body[c.i];
    if (!b) b = body[c.i] = { vx: c.vx, vy: c.vy, r: 0, rv: 0, p: 0, pv: 0 };
    const ax = (c.vx - b.vx) / dt, ay = (c.vy - b.vy) / dt;
    b.vx = c.vx; b.vy = c.vy;
    const fx = Math.cos(c.a), fy = Math.sin(c.a), free = c.z > 0.5 || c.ghost > 0;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const roll = free ? 0 : clamp(-(-ax * fy + ay * fx) / SWAY_A), pitch = free ? 0 : clamp(-(ax * fx + ay * fy) / SWAY_A);
    b.rv += (SWAY_W * SWAY_W * (roll - b.r) - 2 * SWAY_Z * SWAY_W * b.rv) * dt; b.r += b.rv * dt;
    b.pv += (SWAY_W * SWAY_W * (pitch - b.p) - 2 * SWAY_Z * SWAY_W * b.pv) * dt; b.p += b.pv * dt;
  }

  function drawCar(c) {
    const { x, y, a, z: lift } = pose(c);
    if (c.ghost > 0) ctx.globalAlpha = Math.sin(c.ghost * 25) > 0 ? 0.35 : 0.8;   // appena rimessa in pista
    // ombra: la sagoma dell'auto, più lontana e più tenue quanto più l'auto è in aria
    const ga = ctx.globalAlpha;
    ctx.save(); ctx.translate(x + 2 + lift * 0.35, y + 3 + lift * 0.5); ctx.rotate(a);
    ctx.globalAlpha = ga * (0.5 - Math.min(0.3, lift / 100));
    if (shadows[c.i]) {
      const sz = CAR_SIZE * (CELL + 2 * SHADOW_PAD) / CELL;
      ctx.rotate(-Math.PI / 2); ctx.drawImage(shadows[c.i], -sz / 2, -sz / 2, sz, sz);
    } else { ctx.fillStyle = "#000"; ctx.beginPath(); ctx.roundRect(-9.5, -6, 19, 12, 3); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = ga;

    ctx.save(); ctx.translate(x, y - lift * 0.6); ctx.rotate(a);
    const k = 1 + lift / 90; ctx.scale(k, k);
    const b = body[c.i];
    if (b) {
      const r = Math.max(-1.2, Math.min(1.2, b.r)), p = Math.max(-1.2, Math.min(1.2, b.p));
      ctx.translate(p * SWAY_PX, r * SWAY_PX); ctx.scale(1 - Math.abs(p) * SWAY_SQ, 1 - Math.abs(r) * SWAY_SQ);
    }
    if (c.boost > 0) {             // fiammata del nitro, sotto l'auto
      if (ART["nitro-fiamma"]) {
        // nitro-fiamma.webp di Gemini, 4×2 fotogrammi da 259×222 con l'attacco sul bordo destro:
        // la riga sotto è lo scoppio all'accensione, quella sopra il tremolio in loop.
        // Il tempo è quello della gara, così in pausa la fiamma si ferma.
        const t = race.time - (nitroAt[c.i] ?? -1), burst = t < 4 * FLAME_FPS;
        const f = burst ? 4 + Math.floor(t / FLAME_FPS) : Math.floor(t / FLAME_FPS) % 4;
        const ga = ctx.globalAlpha;
        ctx.globalAlpha = ga * Math.min(1, c.boost / 0.15);     // si spegne in fretta, non di colpo
        ctx.drawImage(ART["nitro-fiamma"], (f % 4) * 259, (f >> 2) * 222, 259, 222, -9 - FLAME_W, -FLAME_W * 222 / 259 / 2, FLAME_W, FLAME_W * 222 / 259);
        ctx.globalAlpha = ga;
      } else {
        const L = 9 + Math.random() * 6;
        ctx.fillStyle = "#ff6a2a"; ctx.beginPath(); ctx.moveTo(-8, -3.5); ctx.lineTo(-8 - L, 0); ctx.lineTo(-8, 3.5); ctx.fill();
        ctx.fillStyle = "#ffd04a"; ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(-8 - L * 0.6, 0); ctx.lineTo(-8, 2); ctx.fill();
      }
    }
    if (ART.auto) {
      ctx.rotate(-Math.PI / 2);
      const dirty = dirtyCar(c);
      if (dirty) ctx.drawImage(dirty, -CAR_SIZE / 2, -CAR_SIZE / 2, CAR_SIZE, CAR_SIZE);
      else ctx.drawImage(ART.auto, c.i * CELL, 0, CELL, CELL, -CAR_SIZE / 2, -CAR_SIZE / 2, CAR_SIZE, CAR_SIZE);
    } else { ctx.fillStyle = colorOf(c.i); ctx.fillRect(-9, -5.5, 18, 11); }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // fantasma del record: l'auto di chi l'ha fatto, trasparente, che rifà il giro del record.
  // Parte col giro in corso del giocatore più avanti, così chi guida vede subito se è
  // davanti o dietro al ritmo del record. Il giro del record lo sa sim.js (evento record).
  function drawPhantom() {
    const r = recOf(trackNo);
    if (!r?.path || phase === "count") return;
    let ref = null;
    for (const c of cars) if (Net.human(c.i) && !c.done && c.maxLap >= 0 && (!ref || c.prog > ref.prog)) ref = c;
    if (!ref) return;
    const p = r.path, n = p.length / 3, u = (race.time - (1 - alpha) * DT - ref.lapT) / PATH_DT;
    if (u >= n - 1) return;                         // il fantasma è già arrivato: il record è perso per questo giro
    const k = Math.floor(u), f = u - k, a = 3 * k, b = a + 3;
    const x = p[a] + (p[b] - p[a]) * f, y = p[a + 1] + (p[b + 1] - p[a + 1]) * f;
    const da = Math.atan2(Math.sin(p[b + 2] - p[a + 2]), Math.cos(p[b + 2] - p[a + 2]));
    // compare e sparisce in un attimo, ai due capi del giro
    ctx.globalAlpha = 0.4 * Math.min(1, u / 6, (n - 1 - u) / 6);
    ctx.save(); ctx.translate(x, y); ctx.rotate(p[a + 2] + da * f);
    if (ART.auto) { ctx.rotate(-Math.PI / 2); ctx.drawImage(ART.auto, r.car * CELL, 0, CELL, CELL, -CAR_SIZE / 2, -CAR_SIZE / 2, CAR_SIZE, CAR_SIZE); }
    else { ctx.fillStyle = colorOf(r.car); ctx.fillRect(-9, -5.5, 18, 11); }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // il numero dell'auto in un pallino del suo colore, con una punta verso l'auto (vedi tagT)
  function drawTags() {
    if (phase === "lobby" || phase === "results") return;
    const start = phase === "count" ? 1 : Math.min(1, (TAG_START - race.time) / 0.5);
    ctx.font = "900 7px 'Barlow Condensed', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const c of cars) {
      const a = Math.max(start, Math.min(1, tagT[c.i] / 0.5));
      if (a <= 0) continue;
      const { x, y, z } = pose(c), ty = y - z * 0.6 - 15;
      ctx.globalAlpha = a;
      ctx.fillStyle = "#1a0e06";
      ctx.beginPath(); ctx.moveTo(x - 2.5, ty + 4); ctx.lineTo(x + 2.5, ty + 4); ctx.lineTo(x, ty + 8); ctx.fill();
      ctx.beginPath(); ctx.arc(x, ty, 5.2, 0, 7); ctx.fill();
      ctx.fillStyle = colorOf(c.i); ctx.beginPath(); ctx.arc(x, ty, 4.2, 0, 7); ctx.fill();
      ctx.strokeStyle = "#1a0e06"; ctx.lineWidth = 1.2; ctx.strokeText(c.i + 1, x, ty + 0.4);
      ctx.fillStyle = "#fff"; ctx.fillText(c.i + 1, x, ty + 0.4);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!bg) { ctx.fillStyle = "#1a120c"; ctx.fillRect(0, 0, cv.width, cv.height); return; }
    // la scossa sposta tutta la pista; la striscia scoperta sul bordo resta scura
    const ox = shakeA * Math.sin(shakeT * 61), oy = shakeA * Math.cos(shakeT * 47);
    if (shakeA) { ctx.fillStyle = "#1a120c"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.setTransform(1, 0, 0, 1, ox * S, oy * S); }
    ctx.drawImage(bg, 0, 0); ctx.drawImage(skid, 0, 0);
    ctx.setTransform(S, 0, 0, S, ox * S, oy * S);
    drawFlow();
    drawVentMouths();
    drawSplashes(false);
    for (const p of race.pickups) {
      const bob = Math.sin(p.t * 6) * 1.2, glow = 0.35 + 0.2 * Math.sin(p.t * 8);
      // appena spuntata: un lampo ad anello che si allarga e la bombola che cresce da zero con un
      // piccolo rimbalzo oltre la misura giusta (in POP_T s). Con prefers-reduced-motion
      // compare solo in dissolvenza, senza anello.
      const u = Math.min(1, p.t / POP_T), k = calm.matches ? 1 : backOut(u);
      if (!calm.matches && p.t < RING_T) {
        const v = p.t / RING_T;
        ctx.strokeStyle = `rgba(220,248,255,${0.9 * (1 - v)})`; ctx.lineWidth = 2.5 * (1 - v) + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4 + 12 * Math.sqrt(v), 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = calm.matches ? u : 1;
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(k, k); ctx.translate(-p.x, -p.y);
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 4, 4, 2, 0, 0, 7); ctx.fill();
      // il bagliore parte pieno e bianco e in fretta torna al suo azzurro che pulsa
      const flash = calm.matches ? 0 : Math.max(0, 1 - p.t / RING_T);
      ctx.fillStyle = `rgba(${127 + 128 * flash | 0},${224 + 31 * flash | 0},255,${glow + (1 - glow) * flash * 0.8})`;
      ctx.beginPath(); ctx.arc(p.x, p.y + bob, 7, 0, 7); ctx.fill();
      if (ART.nitro) ctx.drawImage(ART.nitro, p.x - 7, p.y - 7 + bob, 14, 14);
      else { ctx.fillStyle = "#1a6aa8"; ctx.fillRect(p.x - 3, p.y - 4 + bob, 6, 8); }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    drawParts(ox, oy);
    drawPhantom();
    drawVortex();
    for (const c of [...cars].sort((a, b) => a.z - b.z)) drawCar(c);
    drawSplashes(true);
    drawSteam();
    drawDark();
    drawStars();
    drawTags();
  }

  // ------------------------------------------------------------ audio (sintetizzato)
  let ac = null, engines = null, grit = null, noiseBuf = null;
  function audioOn() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    ac.master = master;
    // 2 s di rumore bianco, uno solo per tutti i suoni fatti di rumore
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    engines = [0, 1, 2, 3].map(() => {
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.value = 40; f.type = "lowpass"; f.frequency.value = 400; g.gain.value = 0;
      o.connect(f).connect(g).connect(master); o.start();
      return { o, g };
    });
    // il fondo sotto le ruote di ogni auto: rumore in loop, filtrato secondo la superficie
    grit = [0, 1, 2, 3].map(() => {
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noiseBuf; src.loop = true; g.gain.value = 0;
      src.connect(f).connect(g).connect(master); src.start(0, Math.random() * 2);
      return { f, g, s: -1 };
    });
  }
  addEventListener("keydown", audioOn); addEventListener("pointerdown", audioOn);
  function tone(freq, dur, type = "square", vol = 0.15, slide = 0) {
    if (!ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.master); o.start(t); o.stop(t + dur);
  }
  // un colpo di rumore filtrato: la frequenza del filtro può scivolare da freq a `to`
  function noise(dur, vol, freq, { type = "bandpass", q = 1, to = 0 } = {}) {
    if (!ac) return;
    const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.002, vol), t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(ac.master); src.start(t, Math.random() * (2 - dur)); src.stop(t + dur);
  }
  // sgommata: due seghe stonate che scendono, filtrate stretto e fatte tremare, più un sibilo
  function screech(dur, vol) {
    const t = ac.currentTime, f = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    f.type = "bandpass"; f.frequency.value = 1600; f.Q.value = 4;
    lfo.frequency.value = 22; depth.gain.value = 60; lfo.connect(depth);
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    for (const base of [1150, 1230]) {
      const o = ac.createOscillator();
      o.type = "sawtooth"; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * 0.7, t + dur);
      depth.connect(o.frequency); o.connect(f); o.start(t); o.stop(t + dur);
    }
    f.connect(g).connect(ac.master); lfo.start(t); lfo.stop(t + dur);
    noise(dur * 0.8, vol * 0.6, 3500, { type: "highpass", q: 0.7 });
  }
  // suoni che non si sovrappongono a se stessi: al più uno ogni tanti secondi
  const GAP = { hit: 0.08, bump: 0.08, ciaff: 0.06, splash: 0.06, ghiaia: 0.06, cric: 0.06, olio: 0.06, squelch: 0.1, sgommata: 0.25 }, lastAt = {};
  function sfx(name, v = 0) {
    if (!ac) return;
    if (GAP[name]) { if (clock - (lastAt[name] ?? -1) < GAP[name]) return; lastAt[name] = clock; }
    const k = Math.max(0.35, Math.min(1, v / 150));      // ingressi più forti quanto più si arriva veloci
    ({
      beep: () => tone(440, 0.18, "square", 0.12),
      go: () => tone(880, 0.4, "square", 0.14),
      nitro: () => noise(0.6, 0.25, 900),
      pick: () => { tone(660, 0.08, "square", 0.08); setTimeout(() => tone(990, 0.1, "square", 0.08), 70); },
      hit: () => noise(0.12, Math.min(0.3, v / 300), 300),
      bump: () => noise(0.1, Math.min(0.25, v / 300), 500),
      land: () => noise(0.15, 0.2, 200),
      // superfici: ciaff nel fango, splash nell'acqua, ghiaia sui dossi, cric sul ghiaccio, sgommata nel testacoda
      ciaff: () => { noise(0.22, 0.2 * k, 900, { q: 1.6, to: 220 }); tone(170, 0.12, "sine", 0.08 * k, -110); },
      squelch: () => noise(0.12, 0.2, 700, { q: 2, to: 260 }),
      splash: () => { noise(0.45, 0.16 * k, 2600, { q: 0.8, to: 700 }); noise(0.3, 0.14 * k, 500, { type: "lowpass", q: 0.7 }); },
      ghiaia: () => noise(0.14, 0.12 * k, 3200, { q: 1.2, to: 1800 }),
      cric: () => { noise(0.16, 0.1 * k, 5200, { q: 3, to: 2600 }); tone(1900, 0.06, "triangle", 0.03 * k, -700); },
      sgommata: () => screech(0.55, 0.07),
      olio: () => { noise(0.3, 0.12 * k, 1500, { q: 2.2, to: 500 }); tone(240, 0.1, "sine", 0.05 * k, -120); },
      // soffioni: il getto che parte è un soffio basso e lontano; chi ci finisce sopra lo sente forte
      vapore: () => { noise(1.1, 0.045, 3400, { type: "highpass", q: 0.5 }); noise(0.7, 0.05, 260, { type: "lowpass", q: 0.7 }); },
      soffio: () => { noise(0.9, 0.16, 2600, { q: 0.6, to: 900 }); noise(0.5, 0.14, 180, { type: "lowpass", q: 0.7 }); },
      record: () => [784, 988, 1175, 1568].forEach((f, k) => setTimeout(() => tone(f, 0.12, "square", 0.09), k * 70)),
      contromano: () => [330, 247].forEach((f, k) => setTimeout(() => tone(f, 0.16, "square", 0.1), k * 170)),
      ultimo: () => [659, 659, 880].forEach((f, k) => setTimeout(() => tone(f, k < 2 ? 0.1 : 0.3, "square", 0.1), k * 130)),
      finish: () => [523, 659, 784, 1046].forEach((f, k) => setTimeout(() => tone(f, 0.18, "square", 0.1), k * 110)),
    })[name]?.();
  }
  function engineSound() {
    if (!engines) return;
    for (let i = 0; i < 4; i++) {
      const c = carOf(i), e = engines[i];
      const on = c && phase !== "lobby" && phase !== "pause" && Net.human(i);
      const sp = c ? Math.hypot(c.vx, c.vy) : 0;
      e.g.gain.setTargetAtTime(on ? 0.035 + (c.boost > 0 ? 0.03 : 0) : 0, ac.currentTime, 0.1);
      e.o.frequency.setTargetAtTime(38 + sp * 0.55 + (c && c.z > 0 ? 25 : 0) + i * 3, ac.currentTime, 0.05);
    }
  }
  // il fondo sotto le ruote di chi guida (come i motori, il computer resta muto): ghiaia che
  // crepita sui dossi, fango che risucchia con qualche ciaff, acqua che fruscia
  // ref: la velocità a cui il fondo suona pieno (nel fango si va piano)
  const GRIT = [null,
    { type: "lowpass", freq: 320, q: 0.7, vol: 0.15, ref: 60 },      // fango
    { type: "bandpass", freq: 1100, q: 0.6, vol: 0.09, ref: 120 },   // acqua
    { type: "bandpass", freq: 2600, q: 0.9, vol: 0.07, ref: 120 },   // dossi
    { type: "highpass", freq: 4200, q: 0.7, vol: 0.05, ref: 140 },   // ghiaccio: il fruscio delle gomme che pattinano
    null,                                                             // asfalto: solo il motore
    { type: "bandpass", freq: 1700, q: 1.6, vol: 0.06, ref: 110 }];   // olio: un fruscio viscido
  function surfaceSound(dt) {
    if (!grit) return;
    const t = ac.currentTime;
    for (let i = 0; i < 4; i++) {
      const c = carOf(i), gr = grit[i];
      const s = c && c.z <= 0.5 ? c.ground : 0, p = GRIT[s];
      const k = c && p ? Math.min(1, Math.hypot(c.vx, c.vy) / p.ref) : 0;
      if (!p || phase !== "race" || !Net.human(i) || k < 0.1) { gr.g.gain.setTargetAtTime(0, t, 0.05); continue; }
      if (gr.s !== s) { gr.s = s; gr.f.type = p.type; gr.f.frequency.setTargetAtTime(p.freq, t, 0.03); gr.f.Q.value = p.q; }
      // la ghiaia crepita: volume a scatti rapidi; fango e acqua scorrono
      const crackle = s === 3 ? 0.3 + Math.random() * 0.9 : 1;
      gr.g.gain.setTargetAtTime(p.vol * k * crackle, t, s === 3 ? 0.008 : 0.06);
      if (s === 1 && Math.random() < dt * 3 * k) sfx("squelch");
    }
  }

  // ------------------------------------------------------------ interfaccia (DOM)
  const ui = { intro: $("#intro"), lobby: $("#lobby"), hud: $("#hud"), rec: $("#rec"), count: $("#count"), pause: $("#pause"), results: $("#results") };
  const lastLapEl = $("#lastlap");     // fuori da ui: lo accende e spegne il suo timer, non show()
  const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, "0")}`; };
  const ord = (n) => n + "°";

  function renderLobby() {
    // le schede: la coppa e le nove piste, con le miniature dei bozzetti (img/piste.webp, 3×3)
    const menu = $("#menu");
    if (!menu.children.length)
      menu.innerHTML = `<div class="card cup"><i><u></u></i><span>Coppa</span></div>`
        + TRACKS.map((t, k) => `<div class="card" style="--x:${k % 3};--y:${(k / 3) | 0}"><i></i><span>${escape(t.name)}</span></div>`).join("");
    [...menu.children].forEach((el, k) => el.classList.toggle("on", k === sel));
    const board = sel ? boardOf(sel - 1) : [];
    $("#pick").innerHTML = sel
      ? `<span>${escape(trackTitle(sel - 1))}</span><em>${LAPS} giri</em><em>${board.length ? `record <u>${fmt(board[0].t)}</u> ${escape(board[0].name)}` : "nessun record"}</em>`
      : `<span>Coppa${rev ? " al contrario" : ""}</span><em>${TRACKS.length} piste in fila, ${LAPS} giri l'una</em><em>10, 6, 3 e 1 punti</em>`;
    // sotto, il resto della classifica dei tempi
    $("#board").hidden = board.length < 2;
    $("#board").innerHTML = board.slice(1).map((e, n) => `<span>${ord(n + 2)} <u>${fmt(e.t)}</u> ${escape(e.name)}</span>`).join("");
    $("#code").textContent = Net.code || "····";
    const url = Net.padUrl();
    $("#url").textContent = url.replace(/^https?:\/\//, "") + (Net.code ? "#" + Net.code : "");
    $("#netstate").textContent = {
      loading: "Preparo il collegamento…", ready: "", offline: "Nessuna connessione a Internet: riprovo…",
      unsupported: "Questo browser non permette di collegare i telefoni: usa tastiera o gamepad.",
    }[Net.status] || "";
    $("#localwarn").hidden = !Net.local;
    const qr = $("#qr");
    if (Net.code && window.qrcode && qr.dataset.code !== Net.code + url) {
      const q = window.qrcode(0, "M"); q.addData(`${url}#${Net.code}`); q.make();
      qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      qr.dataset.code = Net.code + url;
    }
    $("#slots").innerHTML = "";
    for (const sl of Net.slots) {
      const el = document.createElement("div");
      el.className = "slot" + (sl.src ? " on" : "");
      el.style.setProperty("--c", sl.color); el.style.setProperty("--p", sl.i);
      const kind = Net.kind(sl.i), pilot = Net.pilots[sl.i];
      el.innerHTML = `<i class="face"></i><b></b><small></small>`;
      el.querySelector("b").textContent = sl.name;
      el.querySelector("b").prepend(numTag(sl.i));
      el.querySelector("small").textContent = !sl.src ? "guida il computer"
        : (sl.name === pilot ? "" : pilot + " · ") + { phone: "col telefono", kb: "da tastiera", pad: "col gamepad" }[kind] + (Net.input(sl.i) ? "" : " · scollegato");
      $("#slots").appendChild(el);
    }
  }
  Net.onChange(() => { if (phase === "lobby") renderLobby(); });

  // senza giocatore il posto ha il nome del suo pilota (net.js); il colore è dell'auto
  const nameOf = (i) => Net.slots[i].name;
  // il numero dell'auto, come sul tetto (vedi .num in index.html)
  const num = (i) => `<i class="num" style="--c:${colorOf(i)}">${i + 1}</i>`;
  function numTag(i) { const n = document.createElement("i"); n.className = "num"; n.style.setProperty("--c", colorOf(i)); n.textContent = i + 1; return n; }
  const colorOf = (i) => Net.slots[i].color;

  let hudKey = "";
  function renderHud() {
    // i riquadri restano nell'ordine dei posti, qualunque sia la griglia
    const rows = [...cars].sort((a, b) => a.i - b.i).map((c) => {
      const lap = Math.max(1, Math.min(LAPS, c.lap + 1));
      const bar = Array.from({ length: Math.max(5, c.nitro) }, (_, k) => `<i${k < c.nitro ? ' class="on"' : ""}></i>`).join("");
      const f = placeFlash[c.i], arrow = f?.t > 0 ? (f.up ? "up" : "down") : "";
      return `<div class="p${wrong(c) ? " wrong" : ""}" style="--c:${colorOf(c.i)}"><b>${ord(shownPlace[c.i] ?? c.place)}`
        + `${arrow ? `<sup class="${arrow}">${arrow === "up" ? "▲" : "▼"}</sup>` : ""}</b><span>${num(c.i)}${escape(nameOf(c.i))}</span>`
        + `<small>${c.done ? fmt(c.time) : wrong(c) ? "contromano!" : `giro ${lap}/${LAPS}`}</small><em>nitro <u>${bar}</u></em></div>`;
    }).join("");
    if (rows !== hudKey) { ui.hud.innerHTML = rows; hudKey = rows; }
    const r = recOf(trackNo);
    const rec = r ? `${recFlash > 0 ? "Nuovo record del giro!" : "Record del giro"} <b>${fmt(r.t)}</b> ${escape(r.name)}` : "Nessun record su questa pista: fai tu il primo";
    if (rec !== recHtml) { ui.rec.innerHTML = rec; recHtml = rec; ui.rec.classList.toggle("new", recFlash > 0); }
  }
  let recHtml = "";
  const escape = (s) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

  // classifica della coppa: punti, a pari punti conta l'ultima gara
  function standings() { return [...cars].sort((a, b) => cupPts[b.i] - cupPts[a.i] || a.place - b.place); }

  // podio: i primi tre (della gara, o della coppa all'ultima pista) sui gradini 2-1-3, con
  // la coppa sopra il vincitore della coppa. Nella prova a tempo resta il ritratto da solo.
  // TOP: dove comincia il piano del gradino nella sua cella di podio.webp, in % della larghezza
  const TOP = ["0.8%", "20.5%", "38.1%"];
  function renderPodium(order, cup) {
    const podium = $("#podium");
    podium.hidden = !order; $("#rwin").hidden = !!order;
    if (!order) { podium.innerHTML = ""; confetti(0); return; }
    podium.innerHTML = [1, 0, 2].map((k) => {
      const c = order[k];
      return `<div style="--c:${colorOf(c.i)};--p:${c.i};--top:${TOP[k]}">${cup && k === 0 ? '<i class="cup"></i>' : ""}`
        + `<i class="face"></i><i class="step" style="--k:${k}"></i><span class="name">${num(c.i)}${escape(nameOf(c.i))}</span></div>`;
    }).join("");
    confetti(cup ? 48 : 24);
  }
  // coriandoli che cadono: pezzi a caso tra i 62 del foglio, ognuno col suo giro e la sua velocità
  function confetti(n) {
    $("#confetti").innerHTML = Array.from({ length: n }, () => {
      const p = (Math.random() * 62) | 0, r = (v) => (Math.random() * v).toFixed(2);
      return `<i style="--cx:${p % 8};--cy:${p >> 3};--x:${r(100)}%;--d:${(3 + Math.random() * 3).toFixed(2)}s;--w:-${r(6)}s;`
        + `--dx:${((Math.random() - 0.5) * 16).toFixed(1)}cqw;--r:${((Math.random() - 0.5) * 1440) | 0}deg"></i>`;
    }).join("");
  }

  function renderTrial() {
    renderPodium(null);
    const c = cars[0], r = recOf(trackNo), best = Math.min(...trialLaps);
    $("#rround").textContent = `Prova a tempo · ${trackTitle(trackNo)}`;
    $("#rtitle").textContent = c.done ? `${nameOf(c.i)}: ${fmt(c.time)}` : `${nameOf(c.i)}: non arrivato`;
    $("#rwin").style.setProperty("--p", c.i); $("#rwin").style.setProperty("--c", colorOf(c.i));
    // ogni giro col distacco dal record di adesso (che può essere proprio uno di questi)
    $("#rlist").innerHTML = trialLaps.map((t, k) => {
      const d = r ? t - r.t : 0, vs = !r ? "" : d <= 0 ? "è il record" : `+${d.toFixed(2)} s dal record`;
      return `<li style="--c:${colorOf(c.i)};--p:${c.i}"><b>${k + 1}</b><i class="face"></i><span>Giro ${k + 1}${t === best ? " · migliore" : ""}</span>`
        + `<small>${vs}</small><strong>${fmt(t)}</strong></li>`;
    }).join("");
    recNote(false);
  }
  // sotto i risultati: il record battuto, o se no il posto preso tra i migliori tempi della pista
  function recNote(who) {
    const el = $("#rrec");
    el.hidden = !newRecord && !newTop;
    if (newRecord) el.textContent = `Nuovo record del giro su ${trackTitle(trackNo)}: ${who ? newRecord.name + ", " : ""}${fmt(newRecord.t)}`;
    else if (newTop) el.textContent = `${newTop.name} entra nei migliori tempi di ${trackTitle(trackNo)}: ${ord(newTop.n + 1)} con ${fmt(newTop.t)}`;
  }

  function renderResults() {
    if (solo !== null) return renderTrial();
    const order = standings();
    const top = cupEnd() ? order[0] : cars.find((c) => c.place === 1);
    renderPodium(cupEnd() ? order : [...cars].sort((a, b) => a.place - b.place), cupEnd());
    $("#rround").textContent = cupEnd() ? `Coppa finita · ${cup.length} piste` : cup.length > 1 ? `Gara ${round + 1} di ${cup.length} · ${trackTitle(trackNo)}` : `Gara singola · ${trackTitle(trackNo)}`;
    $("#rtitle").textContent = cupEnd() ? `${nameOf(top.i)} vince la coppa!` : `Vince ${nameOf(top.i)}!`;
    $("#rwin").style.setProperty("--p", top.i); $("#rwin").style.setProperty("--c", colorOf(top.i));
    $("#rlist").innerHTML = order.map((c, k) =>
      `<li style="--c:${colorOf(c.i)};--p:${c.i}"><b>${ord(k + 1)}</b><i class="face"></i><span>${num(c.i)}${escape(nameOf(c.i))}</span>`
      + `<small>${ord(c.place)} in gara · ${c.done ? fmt(c.time) : "non arrivato"}${c.best < Infinity ? ` · giro ${fmt(c.best)}` : ""}</small>`
      + `<strong>${cupPts[c.i]} pt<em>+${cupGain[c.i]}</em></strong></li>`).join("");
    recNote(true);
  }

  function show(name) {
    const onTrack = ["race", "count", "pause"].includes(name);
    for (const [k, el] of Object.entries(ui)) toggleScreen(el, k === name || (onTrack && (k === "hud" || k === "rec")));
  }
  // le schermate entrano in dissolvenza (FADE_IN ms, ease-out) ed escono più in fretta (FADE_OUT,
  // ease-in), poi hidden; se cambia idea a metà riparte dall'opacità a cui era arrivata. Chi resta
  // accesa (l'HUD tra conto alla rovescia, gara e pausa) non si muove. Con prefers-reduced-motion,
  // o senza Web Animations su qualche TV vecchia, si accende e spegne di colpo come prima.
  const FADE_IN = 200, FADE_OUT = 150, fading = new Map();
  function toggleScreen(el, on) {
    const anim = fading.get(el);
    if (!anim && el.hidden !== on) return;                       // già com'era richiesto
    const from = anim ? +getComputedStyle(el).opacity : on ? 0 : 1;
    anim?.cancel(); fading.delete(el);
    if (calm.matches || !el.animate) { el.hidden = !on; return; }
    el.hidden = false;
    const a = el.animate([{ opacity: from }, { opacity: on ? 1 : 0 }],
      { duration: (on ? FADE_IN : FADE_OUT) * Math.abs((on ? 1 : 0) - from), easing: on ? "ease-out" : "ease-in", fill: "forwards" });
    fading.set(el, a);
    a.onfinish = () => { if (fading.get(el) !== a) return; fading.delete(el); el.hidden = !on; a.cancel(); };
  }

  // ------------------------------------------------------------ flusso
  // schermata iniziale → sala d'attesa (scelta della pista) → conto alla rovescia → gara → risultati
  function newCup(list) { cup = list; round = 0; trackNo = cup[0]; cupPts = [0, 0, 0, 0]; cupGain = [0, 0, 0, 0]; }
  const allTracks = () => TRACKS.map((_, k) => k);
  // la schermata iniziale: dietro corre una gara del computer su una pista a caso
  function toIntro() {
    phase = "intro"; Net.setPhase("lobby");
    solo = null; newCup([(Math.random() * TRACKS.length) | 0]); setupRace();
    show("intro");
  }
  function toLobby() {
    phase = "lobby"; Net.setPhase("lobby");
    menuKey = 0; flipKey = false; startKey = false;
    solo = null; pick(sel);
    show("lobby");
  }
  // la scheda scelta: dietro la sala d'attesa si vede la sua pista (la prima, per la coppa)
  const MENU = TRACKS.length + 1;
  function pick(n) {
    sel = ((n % MENU) + MENU) % MENU;
    newCup([sel ? sel - 1 : 0]); setupRace();
    renderLobby();
  }
  // START: la coppa o la pista scelta; NITRO (solo = chi l'ha premuto): prova a tempo sulla pista scelta
  function go(who = null) {
    solo = who;
    newCup(sel && who === null ? [sel - 1] : who !== null ? [sel ? sel - 1 : 0] : allTracks());
    toCount();
  }
  // il menu si guida con lo sterzo di chiunque (◀ ▶ sul telefono, levetta o croce del gamepad), un
  // colpo per pressione; RETRO cambia il verso. La tastiera si legge dai tasti premuti (vedi menuKey):
  // un tocco breve del telecomando può durare meno di un fotogramma, e a leggerlo a ogni fotogramma
  // si perde
  const navWas = [];
  function menuInput() {
    let move = menuKey, flip = flipKey;
    menuKey = 0; flipKey = false;
    for (const { i } of Net.slots) {
      if (Net.kind(i) === "kb") continue;
      const inp = Net.input(i), was = navWas[i] || { s: 0, r: 0 };
      const s = inp ? (inp.s > 0.5 ? 1 : inp.s < -0.5 ? -1 : 0) : 0, r = inp ? inp.r : 0;
      if (s && s !== was.s) move = s;
      if (r && !was.r) flip = true;
      navWas[i] = { s, r };
    }
    return { move, flip };
  }
  function toCount() {
    phase = "count"; Net.setPhase("race");
    setupRace(); countdown = 3.999;
    show("count"); sfx("beep");
  }
  function toResults() {
    phase = "results"; Net.setPhase("results");
    resultsTimer = 20;
    // punti a tutti per piazzamento, anche a chi la gara chiusa ha lasciato per strada
    if (solo === null) for (const c of cars) { cupGain[c.i] = POINTS[c.place - 1] || 0; cupPts[c.i] += cupGain[c.i]; }
    renderResults(); show("results");
  }

  // distacco in secondi: quando l'auto davanti è passata dal punto dove ora è quella dietro
  function gap(ahead, back) {
    const d = ahead.prog - back.prog;
    if (d >= T.L) { const n = Math.floor(d / T.L); return n === 1 ? "1 giro" : `${n} giri`; }
    const t = race.time - ahead.passT[back.idx];
    return t >= 0 ? `${t.toFixed(1)} s` : "";
  }
  function gapText(c) {
    if (c.done) return `arrivato · ${fmt(c.time)}`;
    const byPlace = [...cars].sort((a, b) => a.place - b.place);
    if (c.place === 1) { const g = byPlace[1] && gap(c, byPlace[1]); return g ? `davanti di ${g}` : ""; }
    const a = byPlace[c.place - 2], g = gap(a, c);
    return g ? `a ${g} da ${nameOf(a.i)}` : "";
  }

  // nella prova a tempo il telefono mostra il tempo del giro e il distacco dal fantasma:
  // il campione del record più vicino all'auto, cercato attorno a dove il fantasma è adesso
  function trialGap(c) {
    const r = recOf(trackNo);
    if (!r?.path || c.maxLap < 0 || c.done) return r ? `record ${fmt(r.t)}` : "nessun record: fai tu il primo";
    const p = r.path, n = p.length / 3, now = Math.round((race.time - c.lapT) / PATH_DT);
    let best = -1, bd = Infinity;
    for (let k = Math.max(0, now - 300); k < Math.min(n, now + 300); k++) {
      const d = (p[3 * k] - c.x) ** 2 + (p[3 * k + 1] - c.y) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    if (best < 0) return "";
    const d = (now - best) * PATH_DT;      // positivo: il fantasma era qui prima, sei in ritardo
    return `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)} s dal record`;
  }

  let hudTimer = 0;
  function phoneHud(dt) {
    hudTimer -= dt;
    if (hudTimer > 0) return;
    hudTimer = 0.25;
    for (const { i } of Net.slots) {
      if (!Net.human(i)) continue;
      const c = carOf(i);
      // gli altri giocatori, durante la prova a tempo di uno: guardano
      if (!c) { Net.hud(i, `Prova a tempo di ${nameOf(solo)} · guarda la TV`, 0, null); continue; }
      const lap = `giro ${Math.max(1, Math.min(LAPS, c.lap + 1))}/${LAPS}`;
      const text = phase === "intro" ? "Premi START per cominciare"
        : phase === "lobby" ? `◀ ▶ scegli: ${sel ? trackTitle(sel - 1) : `coppa${rev ? " al contrario" : ""}`} · START corri, NITRO prova a tempo`
        : phase === "results" && solo !== null ? `${c.done ? fmt(c.time) : "Non arrivato"} · START riprova, NITRO pista dopo`
        : phase === "results" && cup.length === 1 ? `${ord(c.place)} in gara · START rigioca`
        : phase === "results" ? `${ord(c.place)} in gara · coppa ${ord(standings().indexOf(c) + 1)}, ${cupPts[c.i]} pt · START ${lastRound() ? "nuova coppa" : "prossima pista"}`
        : phase === "pause" ? "Pausa · START per riprendere"
        : c.done ? (solo !== null ? `Arrivato · ${fmt(c.time)}` : `Arrivato ${ord(c.place)} · ${fmt(c.time)}`)
        : solo !== null ? `Prova a tempo · ${lap}`
        : `${ord(c.place)} · ${lap}`;
      // in gara il telefono mostra in grande posizione e distacco
      const big = phase !== "race" && phase !== "pause" ? null
        : wrong(c) ? { pos: "!", gap: "CONTROMANO! Gira l'auto", lap: "" }
        : solo !== null ? { pos: `${Math.max(1, Math.min(LAPS, c.lap + 1))}/${LAPS}`, gap: trialGap(c), lap: c.done ? fmt(c.time) : fmt(c.maxLap >= 0 ? race.time - c.lapT : 0) }
        : { pos: ord(c.place), gap: gapText(c), lap: c.done ? "" : lap };
      Net.hud(c.i, text, c.nitro, big);
    }
  }

  // pausa: START da chi guida (o Invio) e Esc sulla TV
  let escEdge = false, introKey = false, menuKey = 0, flipKey = false, startKey = false;
  addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (e.code === "Escape") escEdge = true;
    if (phase === "intro") introKey = true;
    if (phase !== "lobby") return;
    if (["ArrowLeft", "KeyA"].includes(e.code)) menuKey = -1;
    else if (["ArrowRight", "KeyD"].includes(e.code)) menuKey = 1;
    else if (["ArrowDown", "KeyS"].includes(e.code)) flipKey = true;
    else if (["Enter", "NumpadEnter", "Space"].includes(e.code)) startKey = true;
  });
  addEventListener("pointerdown", () => { if (phase === "intro") introKey = true; });
  function togglePause() {
    phase = phase === "race" ? "pause" : "race";
    Net.setPhase(phase === "pause" ? "pause" : "race");
    show(phase); sfx("beep");
  }

  // NITRO premuto (fronte) da un posto con un giocatore: in sala d'attesa e nei risultati
  const nitroWas = [];
  function nitroPress() {
    let who = null;
    for (const { i } of Net.slots) {
      const n = !!Net.input(i)?.n;
      if (n && !nitroWas[i] && who === null) who = i;
      nitroWas[i] = n;
    }
    return who;
  }

  function tick(dt) {
    snapshot();
    Net.poll();
    const nitroBy = nitroPress();
    clock += dt;
    const esc = escEdge; escEdge = false;
    if ((phase === "race" || phase === "pause") && (Net.start || esc)) togglePause();
    if (phase === "pause") {
      // fermo tutto: niente fisica, niente cronometro
    } else if (phase === "intro") {
      // la gara del computer: solo l'effetto, niente suoni dei giri né record
      for (const e of race.step([], [false, false, false, false], dt)) if (e.type !== "lap" && e.type !== "record" && e.type !== "finish") FX[e.type](e);
      for (const c of cars) { trail(c, dt); sway(c, dt); }
      fadeSkid(dt);
      if (race.over) toIntro();
      const key = introKey; introKey = false;
      if (Net.start || key) { menuInput(); toLobby(); }
    } else if (phase === "lobby") {
      const { move, flip } = menuInput();
      if (move) { pick(sel + move); sfx("beep"); }
      if (flip) { rev = !rev; pick(sel); sfx("beep"); }
      const key = startKey; startKey = false;
      if (Net.start || key) go();
      else if (nitroBy !== null) go(nitroBy);
    } else if (phase === "count") {
      const before = Math.ceil(countdown);
      countdown -= dt;
      const now = Math.ceil(countdown);
      if (now !== before && now > 0) sfx("beep");
      // 4 → spento, 3-2-1 → una, due, tre rosse; al via verde col lampo
      ui.count.querySelector(".light").style.setProperty("--k", countdown > 0 ? 4 - now : 5);
      ui.count.querySelector("b").textContent = countdown > 0 ? "" : "VIA!";
      if (countdown <= 0) { phase = "race"; sfx("go"); setTimeout(() => { if (phase === "race") toggleScreen(ui.count, false); }, 700); }
      for (const c of cars) if (Net.input(c.i)?.g) part(c.x + rnd(4), c.y + rnd(4), rnd(20), rnd(20), "rgba(200,200,200,.6)", 0.4, 2);
      renderHud();
    } else if (phase === "race") {
      recFlash = Math.max(0, recFlash - dt);
      const inputs = Net.slots.map((sl) => Net.input(sl.i)), humans = Net.slots.map((sl) => Net.human(sl.i));
      for (const e of race.step(inputs, humans, dt)) FX[e.type](e);
      for (const c of cars) { trail(c, dt); sway(c, dt); wrongWay(c, dt); placeChange(c, dt); tagT[c.i] = Math.max(0, tagT[c.i] - dt); }
      fadeSkid(dt);
      lastLapT = Math.max(0, lastLapT - dt);
      renderHud();
      if (race.over) toResults();
    } else if (phase === "results") {
      resultsTimer -= dt;
      const wait = `tra ${Math.ceil(resultsTimer)} s si torna alla sala d'attesa`;
      const next = (trackNo + 1) % TRACKS.length;
      if (solo !== null) {
        // prova a tempo: START la rifà, NITRO di chi la corre passa alla pista dopo
        $("#rnext").textContent = `START per riprovare, NITRO per ${TRACKS[next].name}${rev ? " al contrario" : ""}, o ${wait}`;
        if (Net.start) toCount();
        else if (nitroBy === solo) { newCup([next]); toCount(); }
        else if (resultsTimer <= 0) toLobby();
      } else {
        $("#rnext").textContent = cupEnd() ? `START per una nuova coppa, o ${wait}`
          : lastRound() ? `START per rigiocare, o ${wait}`
          : `Prossima pista: ${TRACKS[cup[round + 1]].name}${rev ? " al contrario" : ""} — START per partire, o ${wait} (e la coppa ricomincia)`;
        if (Net.start) { if (lastRound()) newCup(cup); else trackNo = cup[++round]; toCount(); }
        else if (resultsTimer <= 0) toLobby();
      }
    }
    if (phase !== "pause") { updateParts(dt); updateSplashes(dt); updateDizzy(dt); updateSteam(dt); updateShake(dt); }     // in pausa si ferma anche la polvere
    lastLapEl.hidden = !(phase === "race" && lastLapT > 0);
    phoneHud(dt);
    engineSound(); surfaceSound(dt);
  }

  // passi fissi da DT (1/120 s): la gara non cambia col refresh della TV e resta quella
  // di sim.js, stesso seme stessa gara. Il tempo che avanza resta per il fotogramma dopo, e
  // intanto le auto si disegnano a metà strada tra gli ultimi due passi (alpha), così a
  // 50 Hz o con un fotogramma perso non scattano.
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(0.05, (now - last) / 1000); last = now;
    while (acc >= DT) { tick(DT); acc -= DT; }
    alpha = acc / DT;
    draw();
    requestAnimationFrame(frame);
  }

  // per i test dal browser
  window.Fango = { Sim, get S() { return S; }, pose: (i) => pose(carOf(i)), get solo() { return solo; }, get race() { return race; }, get cars() { return cars; }, get mud() { return mud; }, get body() { return body; }, get phase() { return phase; }, get track() { return T; }, records, enterBoard,
    get rev() { return rev; }, set rev(v) { rev = !!v; }, setupRace, get sel() { return sel; }, pick, toLobby, start: () => { if (phase === "intro") toLobby(); go(); } };

  loadArt().then(() => { makeShadows(); toIntro(); requestAnimationFrame(frame); });
})();
