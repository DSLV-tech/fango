// Test della gara senza disegno: node --test
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Sim = require("../sim.js");
const { LAPS, TRACKS } = Sim;

const IDLE = { s: 0, g: 0, r: 0, n: 0 };
const EVERY_TRACK = [false, true].flatMap((rev) => TRACKS.map((_, track) => ({ track, rev })));
const label = ({ track, rev }) => TRACKS[track].name + (rev ? " al contrario" : "");

// manda avanti la gara finché finisce (o fino a limit secondi) e raccoglie gli eventi
function run(r, inputs = () => [], humans = () => undefined, limit = 300) {
  const events = [];
  while (!r.over && r.time < limit) for (const e of r.step(inputs(r), humans(r))) events.push({ ...e, at: r.time });
  return events;
}
const ofType = (events, type, i) => events.filter((e) => e.type === type && (i === undefined || e.i === i));

// mette l'auto ferma sulla linea centrale, all'indice k, e la rende attraversabile
function placeOn(r, c, k) {
  Object.assign(c, { x: r.T.x[k], y: r.T.y[k], vx: 0, vy: 0, ghost: 10 });
}

test("stesso seme, stessa gara; seme diverso, gara diversa", () => {
  const snapshot = (seed) => {
    const r = Sim.race({ track: 1, seed });
    const events = run(r);
    return { events, cars: r.cars.map(({ x, y, a, time, place, best }) => ({ x, y, a, time, place, best })) };
  };
  assert.deepEqual(snapshot(7), snapshot(7));
  assert.notDeepEqual(snapshot(7).cars, snapshot(4000000007).cars);
});

for (const where of EVERY_TRACK) {
  test(`il computer corre i ${LAPS} giri su ${label(where)}`, () => {
    const r = Sim.race({ ...where, seed: 2024 });
    const events = run(r);
    assert.ok(r.over, "la gara finisce");
    for (const c of r.cars) {
      const laps = ofType(events, "lap", c.i);
      assert.ok(c.done, `l'auto ${c.i} arriva`);
      assert.deepEqual(laps.map((e) => e.n), [1, 2, 3], `l'auto ${c.i} conta i giri in ordine`);
      assert.equal(ofType(events, "finish", c.i).length, 1);
      // i tre giri sono tutto il tempo di gara, meno la rincorsa dalla griglia al traguardo
      const sum = laps.reduce((s, e) => s + e.t, 0);
      assert.ok(sum <= c.time && sum > c.time - 1, `giri ${sum.toFixed(2)} s su ${c.time.toFixed(2)} s di gara`);
      assert.equal(c.best, Math.min(...laps.map((e) => e.t)));
    }
    const byTime = [...r.cars].sort((a, b) => a.time - b.time).map((c) => c.place);
    assert.deepEqual(byTime, [1, 2, 3, 4], "la classifica segue i tempi");
  });
}

test("tornare indietro sul traguardo e ripassarlo non regala giri", () => {
  const r = Sim.race({ track: 0, seed: 1 });
  const { N } = r.T, c = r.cars[0], events = [];
  let k = c.idx;
  const go = (steps, dir) => {
    for (let n = 0; n < steps; n++) {
      k = (k + dir + N) % N; placeOn(r, c, k);
      for (const e of r.step([IDLE])) events.push(e);
    }
  };
  go(N - k + 10, 1);                     // dalla griglia oltre il traguardo: si parte, giro 0
  assert.equal(c.lap, 0);
  go(N, 1);                              // primo giro
  assert.equal(c.lap, 1);
  go(20, -1);                            // indietro oltre il traguardo…
  assert.equal(c.lap, 0);
  go(20, 1);                             // …e di nuovo avanti: lo stesso giro, non uno nuovo
  assert.equal(c.lap, 1);
  assert.deepEqual(ofType(events, "lap", 0).map((e) => e.n), [1]);
  go(N, 1); go(N, 1);                    // secondo e terzo giro
  const laps = ofType(events, "lap", 0);
  assert.deepEqual(laps.map((e) => e.n), [1, 2, 3]);
  assert.ok(c.done && c.lap === LAPS);
  assert.equal(ofType(events, "finish", 0).length, 1);
  // il secondo giro contiene la marcia indietro: il cronometro non è ripartito al secondo passaggio
  assert.ok(laps[1].t > laps[2].t + 0.3, `secondo giro ${laps[1].t.toFixed(2)} s, terzo ${laps[2].t.toFixed(2)} s`);
});

test("un'auto ferma da 4 s torna in mezzo alla strada, più indietro e su terra buona", () => {
  const r = Sim.race({ track: 0, seed: 1 });
  const T = r.T, c = r.cars[0];
  const mud = T.surf.indexOf(1) + 6;
  assert.equal(T.surf[mud], 1, "parte nel fango");
  // nel fango, schiacciata contro il bordo, già al primo giro
  const o = T.hw * 0.8;
  Object.assign(c, { x: T.x[mud] - T.ty[mud] * o, y: T.y[mud] + T.tx[mud] * o, idx: mud, lap: 0, maxLap: 0 });
  const t0 = r.time;
  let moved = null;
  while (!moved && r.time < 6) moved = r.step([IDLE]).find((e) => e.type === "unstick" && e.i === 0);
  assert.ok(moved, "viene rimessa in pista");
  const waited = r.time - t0;
  assert.ok(waited >= 4 && waited < 4.1, `dopo ${waited.toFixed(2)} s`);
  assert.ok(c.idx <= mud && c.idx >= mud - 40, "poco più indietro, mai avanti");
  assert.equal(T.surf[c.idx], 0, "su terra");
  assert.equal(T.jump[c.idx], 0, "non su un salto");
  assert.equal(Sim.locate(T, c.x, c.y, c.idx).lat, 0, "in mezzo alla strada");
  assert.ok(c.ghost > 0, "per un attimo attraversabile");
  assert.equal(c.lap, 0, "il conto dei giri non cambia");
});

test("rimessa in pista subito dopo il traguardo, non torna mai dietro la linea", () => {
  const r = Sim.race({ track: 0, seed: 1 });
  const T = r.T, [c, d] = r.cars, o = T.hw * 0.8;
  // d è ferma in mezzo alla strada sul traguardo: i punti dietro a c sono tutti occupati.
  // Entrambe attraversabili, così le altre auto che partono non le spostano.
  Object.assign(d, { x: T.x[1], y: T.y[1], idx: 1, lap: 1, maxLap: 1, ghost: 10 });
  Object.assign(c, { x: T.x[3] - T.ty[3] * o, y: T.y[3] + T.tx[3] * o, idx: 3, lap: 1, maxLap: 1, ghost: 10 });
  let moved = null;
  while (!moved && r.time < 6) moved = r.step([IDLE, IDLE]).find((e) => e.type === "unstick" && e.i === 0);
  assert.ok(moved, "viene rimessa in pista");
  assert.ok(c.idx >= 0 && c.idx <= 3, `indice ${c.idx}: tra il traguardo e dov'era`);
  assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), "su un punto vero della pista");
  assert.equal(c.lap, 1);
});

test("si entra su fango, acqua e dossi: dentro la zona, al più una volta per zona a giro", () => {
  const NAME = { 1: "mud", 2: "water", 3: "bumps" };
  for (const [track, def] of TRACKS.entries()) {
    const r = Sim.race({ track, seed: 3 }), { surf, N } = r.T;
    const events = run(r);
    for (const s of [1, 2, 3]) {
      // i tratti di quella superficie: le zone, e per l'acqua anche i guadi del fiume
      const zones = [...surf.keys()].filter((i) => surf[i] === s && surf[(i - 1 + N) % N] !== s).length;
      for (const c of r.cars) {
        const into = ofType(events, "enter", c.i).filter((e) => e.s === s);
        assert.ok(into.length <= zones * LAPS, `${def.name}, auto ${c.i}, ${NAME[s]}: ${into.length} ingressi`);
        if (zones) assert.ok(into.length >= 1, `${def.name}, auto ${c.i}, ${NAME[s]}: almeno una volta (piano, sotto i 30 px/s, non conta)`);
        for (const e of into) {
          assert.equal(r.T.surf[Sim.locate(r.T, e.x, e.y, 0, true).i], s, `${NAME[s]}: dentro la zona`);
          assert.ok(e.v > 30);
        }
      }
    }
  }
});

test("il record del giro lo batte solo chi guida davvero", async (t) => {
  await t.test("solo computer: nessun record", () => {
    const events = run(Sim.race({ track: 2, seed: 5 }));
    assert.ok(ofType(events, "lap").length > 0);
    assert.equal(ofType(events, "record").length, 0);
  });
  await t.test("un giocatore: i record sono suoi e sempre migliori", () => {
    const r = Sim.race({ track: 2, seed: 5 });
    const events = run(r, (r) => [r.ai(0)]);     // il giocatore 0 guida come il computer
    const recs = ofType(events, "record");
    assert.ok(recs.length > 0);
    assert.ok(recs.every((e) => e.i === 0), "nessun record al computer");
    for (let k = 1; k < recs.length; k++) assert.ok(recs[k].t < recs[k - 1].t);
    assert.equal(r.best, r.cars[0].best);
  });
  await t.test("il record porta il giro per il fantasma: un campione ogni PATH_DT, dal traguardo al traguardo", () => {
    const r = Sim.race({ track: 0, seed: 11 });
    const recs = ofType(run(r, (r) => [r.ai(0)]), "record");
    assert.ok(recs.length > 0);
    for (const e of recs) {
      assert.equal(e.path.length % 3, 0);
      const n = e.path.length / 3;
      assert.ok(Math.abs(n - e.t / Sim.PATH_DT) <= 2, `${n} campioni per ${e.t.toFixed(2)} s`);
      // parte e arriva sul traguardo, e i campioni vicini sono vicini anche sulla pista
      for (const k of [0, n - 1]) assert.ok(Math.hypot(e.path[3 * k] - r.T.x[0], e.path[3 * k + 1] - r.T.y[0]) < 20);
      for (let k = 1; k < n; k++) assert.ok(Math.hypot(e.path[3 * k] - e.path[3 * k - 3], e.path[3 * k + 1] - e.path[3 * k - 2]) < 12);
    }
  });
  await t.test("un giocatore scollegato: guida il computer, niente record", () => {
    const events = run(Sim.race({ track: 2, seed: 5 }), () => [], () => [true, false, false, false]);
    assert.equal(ofType(events, "record").length, 0);
  });
  await t.test("un record già migliore non si batte con un giro più lento", () => {
    const r = Sim.race({ track: 2, seed: 5, best: 5 });
    const events = run(r, (r) => [r.ai(0)]);
    assert.ok(ofType(events, "lap", 0).every((e) => e.t > 5));
    assert.equal(ofType(events, "record").length, 0);
    assert.equal(r.best, 5);
  });
  await t.test("per la classifica dei tempi valgono i giri di chi guida davvero, anche senza record", () => {
    const r = Sim.race({ track: 2, seed: 5, best: 5 });
    const events = run(r, (r) => [r.ai(0)]);
    const laps = ofType(events, "lap");
    assert.ok(ofType(events, "lap", 0).length > 0);
    for (const e of laps) assert.equal(e.ranked, e.i === 0, `giro di ${e.i}: ranked ${e.ranked}`);
  });
});

for (const where of EVERY_TRACK) {
  test(`${label(where)}: nessuna curva più stretta della mezza larghezza della strada`, () => {
    // più stretta, il bordo interno si ripiega in una punta dove il muso si incastra
    const T = Sim.buildTrack(Sim.trackDef(where.track, where.rev));
    let min = Infinity, at = -1;
    for (let i = 0; i < T.N; i++) { const R = Sim.radius(T.x, T.y, T.N, i); if (R < min) { min = R; at = i; } }
    assert.ok(min >= T.hw + 2, `raggio ${min.toFixed(1)} al punto ${at}, mezza larghezza ${T.hw}`);
  });
}

for (const where of EVERY_TRACK) {
  test(`${label(where)}: ogni auto avanza sulla sua strada, senza salti su un altro tratto`, () => {
    // a Crocevia la strada passa due volte dall'incrocio: lì un'auto non deve finire
    // sull'altro ramo, né girarci sopra. Un passo di fisica è meno di STEP px; all'interno di
    // una curva il punto più vicino corre più dell'auto, ma di pochi punti, mentre un altro
    // tratto è decine di punti più in là. Solo la rimessa in pista sposta l'auto di più
    const r = Sim.race({ ...where, seed: 2024 }), { N } = r.T;
    while (!r.over && r.time < 300) {
      const before = r.cars.map((c) => c.idx);
      const moved = ofType(r.step([]), "unstick").map((e) => e.i);
      r.cars.forEach((c, k) => {
        if (moved.includes(c.i)) return;
        const d = Math.abs(c.idx - before[k]);
        assert.ok(Math.min(d, N - d) <= 10, `auto ${c.i} dal punto ${before[k]} al ${c.idx} in un passo`);
      });
    }
    assert.ok(r.cars.every((c) => c.done));
  });
}

// l'incrocio di una pista a otto: i due punti più vicini tra quelli lontani nel giro
function crossing(T) {
  let X = { d: Infinity };
  for (let i = 0; i < T.N; i++) for (let j = i + 40; j <= i + T.N - 40; j++) {
    const d = Math.hypot(T.x[i] - T.x[j], T.y[i] - T.y[j]);
    if (d < X.d) X = { i, j, d };
  }
  return X;
}

test("Crocevia: chi arriva di traverso all'incrocio fa un testacoda, e ognuno resta sulla sua strada", () => {
  const track = TRACKS.findIndex((d) => d.name === "Crocevia"), GO = { s: 0, g: 1, r: 0, n: 0 };
  for (const rev of [false, true]) {
    const r = Sim.race({ track, rev, seed: 1 }), T = r.T, X = crossing(T);
    assert.ok(X.d < 4, `la strada si incrocia (${X.d.toFixed(1)} px)`);
    const [A, B, ...rest] = r.cars;
    for (const o of rest) Object.assign(o, { x: -500, y: -500, done: true });
    // le due auto lanciate a 150 px/s, alla stessa distanza dall'incrocio sui due rami
    const put = (c, k) => Object.assign(c, { x: T.x[k], y: T.y[k], a: Math.atan2(T.ty[k], T.tx[k]), vx: T.tx[k] * 150, vy: T.ty[k] * 150, idx: k, lap: 0, maxLap: 0 });
    put(A, X.i - 15); put(B, X.j - 15);
    const spins = [];
    while (r.time < 1.5) spins.push(...ofType(r.step([GO, GO]), "spin"));
    assert.ok(spins.length > 0, `testacoda all'incrocio${rev ? " al contrario" : ""}`);
    for (const e of spins) assert.ok(Math.hypot(e.x - T.x[X.i], e.y - T.y[X.i]) < 25, "proprio all'incrocio");
    // dopo l'urto, anche spinta indietro o girata, ognuna è ancora sul suo ramo
    const apart = (a, b) => Math.min(Math.abs(a - b), T.N - Math.abs(a - b));
    for (const [c, own, other] of [[A, X.i, X.j], [B, X.j, X.i]]) {
      assert.ok(apart(c.idx, own) < 40, `auto ${c.i}: punto ${c.idx}, il suo ramo passa dall'incrocio al ${own}`);
      assert.ok(apart(c.idx, other) > 40, `auto ${c.i}: non sull'altro ramo (${other})`);
    }
  }
});

test("a Cava Rossa il computer non si pianta nelle curve a V", () => {
  // prima: 7-10 s per gara di auto quasi ferme davanti alle V, con rimesse in pista
  for (const rev of [false, true]) {
    let still = 0;
    const SEEDS = 6;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const r = Sim.race({ track: 0, rev, seed });
      while (!r.over && r.time < 200) {
        if (ofType(r.step([]), "unstick").length) assert.fail(`rimessa in pista (seme ${seed}${rev ? ", al contrario" : ""})`);
        if (r.time > 3) for (const c of r.cars) if (!c.done && Math.hypot(c.vx, c.vy) < 12) still += Sim.DT;
      }
    }
    assert.ok(still / SEEDS < 3, `${(still / SEEDS).toFixed(2)} s per gara quasi ferme${rev ? " al contrario" : ""}`);
  }
});

test("il computer girato contro il bordo riparte da solo, senza rimessa in pista", () => {
  // di traverso o all'indietro, appoggiato al bordo: deve rimettersi nel verso giusto e fare
  // 80 px entro 5 s. Prima la retromarcia lo girava dalla parte sbagliata: fino a 8 s di altalena
  for (let track = 0; track < TRACKS.length; track++) {
    const N = Sim.buildTrack(Sim.trackDef(track, false)).N;
    for (const k of [20, Math.round(N * 0.3), Math.round(N * 0.6), Math.round(N * 0.85)])
      for (const side of [-1, 1]) for (const ang of [90, 135, 180, -90, -135]) {
        const r = Sim.race({ track, seed: 3 }), T = r.T, c = r.cars[0];
        for (const o of r.cars.slice(1)) Object.assign(o, { x: -500, y: -500, done: true });
        const lat = side * (T.hw - 6.5 + 1), a = Math.atan2(T.ty[k], T.tx[k]) + side * ang * Math.PI / 180;
        Object.assign(c, { x: T.x[k] - T.ty[k] * lat, y: T.y[k] + T.tx[k] * lat, a, vx: 0, vy: 0, idx: k, lap: 0, maxLap: 0 });
        c.prog = c.chkProg = k * T.step;
        const start = c.prog, where = `${TRACKS[track].name}, punto ${k}, ${side * ang}°`;
        while (c.prog - start <= 80) {
          assert.equal(ofType(r.step([]), "unstick").length, 0, `rimessa in pista: ${where}`);
          assert.ok(r.time < 5, `non riparte entro 5 s: ${where}`);
        }
      }
  }
});

test("griglia in un altro ordine: ogni posto parte dalla casella data e tiene la sua auto", () => {
  const plain = Sim.race({ track: 0, seed: 9 }), turned = Sim.race({ track: 0, seed: 9, grid: [3, 1, 0, 2] });
  assert.deepEqual(turned.cars.map((c) => c.i), [3, 1, 0, 2]);
  turned.cars.forEach((c, g) => {
    assert.deepEqual([c.x, c.y], [plain.cars[g].x, plain.cars[g].y], `casella ${g + 1}`);
    assert.equal(c.place, g + 1);
  });
  // il computer di ogni posto resta lui: stessa bravura ovunque parta
  for (const c of turned.cars) assert.equal(c.ai.look, plain.cars[c.i].ai.look);
  const events = run(turned);
  assert.ok(turned.over && turned.cars.every((c) => c.done));
  assert.ok(ofType(events, "finish").length === 4);
  assert.throws(() => Sim.race({ grid: [0, 0, 1, 2] }));
});

test("prova a tempo: una sola auto, del suo posto, in pole; chiude i giri e fa i record", () => {
  const r = Sim.race({ track: 1, rev: true, seed: 3, solo: 2 });
  assert.deepEqual(r.cars.map((c) => c.i), [2]);
  const pole = Sim.race({ track: 1, rev: true, seed: 3 }).cars[0];
  assert.deepEqual([r.cars[0].x, r.cars[0].y], [pole.x, pole.y]);
  const events = run(r, (r) => [null, null, r.ai(2)]);
  assert.ok(r.over && r.cars[0].done && r.cars[0].place === 1);
  assert.equal(ofType(events, "lap", 2).length, LAPS);
  assert.ok(events.every((e) => e.i === undefined || e.i === 2), "eventi solo per l'auto in pista");
  assert.ok(ofType(events, "record", 2).length > 0);
});

for (const [no, def] of TRACKS.entries()) {
  test(`${def.name} al contrario: stessa strada, zone negli stessi punti`, () => {
    const F = Sim.buildTrack(Sim.trackDef(no, false)), R = Sim.buildTrack(Sim.trackDef(no, true));
    assert.equal(R.N, F.N);
    assert.ok(Math.abs(R.L - F.L) < 0.5, "stessa lunghezza");
    assert.deepEqual([R.x[0], R.y[0]], [F.x[0], F.y[0]], "stesso traguardo");
    assert.ok(F.tx[0] * R.tx[0] + F.ty[0] * R.ty[0] < -0.99, "verso opposto");
    const near = (i) => Sim.locate(R, F.x[i], F.y[i], 0, true);
    for (let i = 0; i < F.N; i++) {
      assert.ok(Math.abs(near(i).lat) < 0.5, `la strada passa dagli stessi punti (${i})`);
      // dentro a una zona (lontano dai suoi bordi) la superficie è la stessa nei due versi
      const s = F.surf[i];
      if ([-2, -1, 1, 2].every((d) => F.surf[(i + d + F.N) % F.N] === s)) assert.equal(R.surf[near(i).i], s, `superficie al punto ${i}`);
      const dk = F.dark[i];
      if ([-2, -1, 1, 2].every((d) => F.dark[(i + d + F.N) % F.N] === dk)) assert.equal(R.dark[near(i).i], dk, `galleria al punto ${i}`);
    }
    // soffioni e chiazze d'olio: stessi punti dello schermo, al più un passo più in là
    for (const kind of ["vents", "oil"]) {
      assert.equal(R[kind].length, F[kind].length);
      for (const v of F[kind]) {
        const d = Math.min(...R[kind].map((w) => Math.hypot(w.x - v.x, w.y - v.y)));
        assert.ok(d <= Sim.STEP + 0.5, `${kind} al punto ${v.i}: ${d.toFixed(1)} px da quello dritto`);
      }
    }
    // le rampe dei salti: stesse, al più un paio di punti più in là
    const ramps = (T) => [...T.jump.keys()].filter((i) => T.jump[i]);
    assert.equal(ramps(R).length, ramps(F).length);
    for (const i of ramps(R)) {
      const d = Math.min(...ramps(F).map((j) => Math.hypot(R.x[i] - F.x[j], R.y[i] - F.y[j])));
      assert.ok(d <= 3 * Sim.STEP + 0.5, `salto al punto ${i}: ${d.toFixed(1)} px dal salto dritto`);
    }
  });
}

test("sul ghiaccio l'auto che sterza continua di traverso, sulla terra no", () => {
  // stessa auto, stessa velocità, sterzo tutto a destra per 0,15 s (circa 35° di svolta, senza
  // arrivare al bordo): sul ghiaccio la velocità segue il muso solo in parte (slide, ~14°), sulla terra tutta (0°)
  const track = TRACKS.findIndex((t) => t.zones.some((z) => z.t === "ice"));
  assert.ok(track >= 0, "nessuna pista col ghiaccio");
  const slip = (surf) => {
    const r = Sim.race({ track, seed: 5 }), T = r.T, c = r.cars[0];
    for (const o of r.cars.slice(1)) Object.assign(o, { x: -500, y: -500, done: true });
    const zone = [...T.surf.keys()].filter((i) => T.surf[i] === surf && !T.jump[i]);
    const k = zone[Math.floor(zone.length / 2)], a = Math.atan2(T.ty[k], T.tx[k]);
    placeOn(r, c, k);
    Object.assign(c, { a, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, idx: k, ghost: 0 });
    while (r.time < 0.15) assert.equal(ofType(r.step([{ s: 1, g: 1, r: 0, n: 0 }]), "wall").length, 0, "contro il bordo");
    const d = Math.atan2(c.vy, c.vx) - c.a;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
  };
  const ice = slip(4), dirt = slip(0);
  assert.ok(ice > 8, `sul ghiaccio solo ${ice.toFixed(1)}° di traverso`);
  assert.ok(dirt < 2, `sulla terra ${dirt.toFixed(1)}° di traverso`);
});

test("Fiume Torto: tre guadi di traverso alla corrente, che porta l'auto a valle", () => {
  const no = TRACKS.findIndex((t) => t.river);
  assert.ok(no >= 0, "nessuna pista col fiume");
  const fords = (rev) => Sim.buildTrack(Sim.trackDef(no, rev)).fords;
  for (const rev of [false, true]) {
    assert.equal(fords(rev).length, 3, "tre guadi");
    fords(rev).forEach((f, k) => {
      // stessa auto, stessi comandi (dritta, col gas) per 0,8 s dal guado meno 12 punti: con la
      // corrente finisce più a valle che senza
      const cross = (current) => {
        const r = Sim.race({ track: no, rev, seed: 1 }), T = r.T, c = r.cars[0];
        for (const o of r.cars.slice(1)) Object.assign(o, { x: -500, y: -500, done: true });
        if (!current) { T.cx.fill(0); T.cy.fill(0); }
        const j = (f.i - 12 + T.N) % T.N, a = Math.atan2(T.ty[j], T.tx[j]);
        Object.assign(c, { x: T.x[j], y: T.y[j], a, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, idx: j });
        assert.equal(T.surf[f.i], 2, "il guado è acqua");
        assert.ok(Math.abs(f.fx * T.tx[f.i] + f.fy * T.ty[f.i]) < 0.35, "la corrente va di traverso alla strada");
        while (r.time < 0.8) r.step([{ s: 0, g: 1, r: 0, n: 0 }]);
        return [c.x, c.y];
      };
      const [x1, y1] = cross(true), [x0, y0] = cross(false), drift = (x1 - x0) * f.fx + (y1 - y0) * f.fy;
      assert.ok(drift > 8, `${rev ? "al contrario, " : ""}guado ${k + 1}: solo ${drift.toFixed(1)} px a valle`);
    });
  }
  // il fiume è lo stesso: al contrario i guadi sono negli stessi punti e la corrente spinge dalla stessa parte
  for (const f of fords(false)) {
    const F = Sim.buildTrack(Sim.trackDef(no, false)), R = Sim.buildTrack(Sim.trackDef(no, true));
    const g = fords(true).find((g) => Math.hypot(R.x[g.i] - F.x[f.i], R.y[g.i] - F.y[f.i]) < 8);
    assert.ok(g && g.fx * f.fx + g.fy * f.fy > 0.95, "stesso guado, stessa corrente");
  }
});

test("Valle dei Soffioni: i soffioni ribollono, poi soffiano e lanciano in aria chi ci passa sopra", () => {
  const no = TRACKS.findIndex((t) => t.vents);
  assert.ok(no >= 0, "nessuna pista coi soffioni");
  // il ciclo: ogni getto arriva dopo VENT_WARN s di avviso e dura VENT_BLOW s
  {
    const r = Sim.race({ track: no, seed: 1 });
    for (const o of r.cars) Object.assign(o, { x: -500, y: -500, done: true });
    const seen = r.vents.map(() => []);
    while (r.time < 12) { r.step(); r.vents.forEach((v, k) => { if (seen[k].at(-1)?.s !== v.state) seen[k].push({ s: v.state, t: r.time }); }); }
    // il primo tratto di ogni soffione può essere cominciato prima del via: si guarda dal secondo
    for (const runs of seen) for (let j = 2; j + 1 < runs.length; j++) {
      const len = runs[j + 1].t - runs[j].t;
      if (runs[j].s === 2) {
        assert.equal(runs[j - 1].s, 1, "prima del getto ribolle");
        assert.ok(Math.abs(runs[j].t - runs[j - 1].t - Sim.VENT_WARN) < 0.02, "avviso lungo VENT_WARN");
        assert.ok(Math.abs(len - Sim.VENT_BLOW) < 0.02, "getto lungo VENT_BLOW");
      }
    }
  }
  // un'auto ferma sopra la bocca: quieta, niente; mentre soffia, in aria a girare e più lenta;
  // già in aria (un salto), ci passa sopra
  const onVent = (state, z) => {
    const r = Sim.race({ track: no, seed: 1 }), c = r.cars[0];
    for (const o of r.cars.slice(1)) Object.assign(o, { x: -500, y: -500, done: true });
    while (r.vents[0].state !== state) r.step([IDLE]);
    const v = r.vents[0];
    Object.assign(c, { x: v.x, y: v.y, vx: 120, vy: 0, z, vz: z ? 50 : 0, idx: v.i });
    const events = r.step([IDLE]);
    return { c, geyser: ofType(events, "geyser", c.i).length };
  };
  const quiet = onVent(0, 0), blow = onVent(2, 0), air = onVent(2, 10);
  assert.equal(quiet.geyser, 0); assert.ok(quiet.c.z <= 0.5);
  assert.equal(blow.geyser, 1); assert.ok(blow.c.vz > 100 && blow.c.spin > 0, "in aria, girando");
  // metà della velocità se ne va, più la spinta di 40 px/s via dalla bocca
  assert.ok(Math.hypot(blow.c.vx, blow.c.vy) < 105, "più lenta");
  assert.equal(air.geyser, 0, "in volo ci passa sopra");
});

test("il computer di solito passa dall'altra parte dei soffioni, ma non sempre", () => {
  const no = TRACKS.findIndex((t) => t.vents);
  let launched = 0, passes = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const r = Sim.race({ track: no, seed });
    launched += ofType(run(r), "geyser").length;
    passes += r.vents.length * LAPS * r.cars.length;
  }
  // senza scansarli, uno su cinque dei passaggi cade durante un getto
  assert.ok(launched > 0, "mai lanciato: il computer non sbaglia mai");
  assert.ok(launched < passes * 0.12, `${launched} lanci su ${passes} passaggi`);
});

test("Cantiere: sull'asfalto si va più forte che sulla terra", () => {
  const no = TRACKS.findIndex((t) => t.zones.some((z) => z.t === "asphalt"));
  assert.ok(no >= 0, "nessuna pista con l'asfalto");
  // da fermi, dritti col gas per 0,6 s, dove quella superficie ha il tratto più dritto davanti
  // (così l'auto non arriva al bordo di una curva)
  const speedOn = (surf) => {
    const r = Sim.race({ track: no, seed: 1 }), T = r.T, c = r.cars[0];
    for (const o of r.cars.slice(1)) Object.assign(o, { x: -500, y: -500, done: true });
    T.oil.length = 0; T.jump.fill(0);
    const turn = (i) => { const j = (i + 20) % T.N; return T.surf[j] === surf ? 1 - (T.tx[i] * T.tx[j] + T.ty[i] * T.ty[j]) : Infinity; };
    const k = [...T.surf.keys()].filter((i) => T.surf[i] === surf).sort((a, b) => turn(a) - turn(b))[0];
    const a = Math.atan2(T.ty[k], T.tx[k]);
    placeOn(r, c, k); Object.assign(c, { a, idx: k, ghost: 0 });
    while (r.time < 0.6) assert.equal(ofType(r.step([{ s: 0, g: 1, r: 0, n: 0 }]), "wall").length, 0, "contro il bordo");
    return Math.hypot(c.vx, c.vy);
  };
  const asphalt = speedOn(5), dirt = speedOn(0);
  assert.ok(asphalt > dirt * 1.05, `asfalto ${asphalt.toFixed(0)} px/s, terra ${dirt.toFixed(0)} px/s`);
});

test("Cantiere: sull'olio chi sterza fa mezzo testacoda; chi va dritto o la prende di striscio scivola e basta", () => {
  const no = TRACKS.findIndex((t) => t.oil);
  assert.ok(no >= 0, "nessuna pista con l'olio");
  // un'auto a 130 px/s che punta alla chiazza (spostata di lato di side raggi), con lo sterzo steer
  const cross = (steer, side) => {
    const r = Sim.race({ track: no, seed: 1 }), T = r.T, c = r.cars[0];
    for (const o of r.cars.slice(1)) Object.assign(o, { x: -500, y: -500, done: true });
    const p = T.oil[0], a = Math.atan2(T.ty[p.i], T.tx[p.i]), nx = -Math.sin(a), ny = Math.cos(a);
    const x = p.x - Math.cos(a) * 20 + nx * side * Sim.OIL_R, y = p.y - Math.sin(a) * 20 + ny * side * Sim.OIL_R;
    Object.assign(c, { x, y, a, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, idx: Sim.locate(T, x, y, p.i, false).i, steer, ghost: 10 });
    const events = [];
    while (r.time < 0.3) events.push(...r.step([{ s: steer, g: 1, r: 0, n: 0 }]));
    return { oil: ofType(events, "enter").filter((e) => e.s === 6).length, spin: ofType(events, "spin").length };
  };
  const turning = cross(1, 0), straight = cross(0, 0), graze = cross(1, 0.8);
  assert.equal(turning.oil, 1); assert.equal(turning.spin, 1, "sterzando in pieno: testacoda");
  assert.equal(straight.oil, 1); assert.equal(straight.spin, 0, "dritti: niente testacoda");
  assert.equal(graze.oil, 1); assert.equal(graze.spin, 0, "di striscio: niente testacoda");
});

test("Miniera Buia: due gallerie, buie solo per chi guarda; la gara non cambia", () => {
  const no = TRACKS.findIndex((t) => t.zones.some((z) => z.t === "tunnel"));
  assert.ok(no >= 0, "nessuna pista con le gallerie");
  const T = Sim.buildTrack(TRACKS[no]);
  const starts = [...T.dark.keys()].filter((i) => T.dark[i] && !T.dark[(i - 1 + T.N) % T.N]);
  assert.equal(starts.length, 2, "due gallerie");
  // stessa gara con e senza le gallerie: il buio lo disegna la TV, la guida è la stessa
  const finish = (dark) => {
    const r = Sim.race({ track: no, seed: 9 });
    if (!dark) r.T.dark.fill(0);
    run(r);
    return r.cars.map((c) => c.time);
  };
  assert.deepEqual(finish(true), finish(false));
});
