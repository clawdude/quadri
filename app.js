(() => {
  "use strict";

  const GAP_PX = 44;   // spazio (px) tra il muro e la zona "da appendere"
  const SPAZIO = 8;    // cm tra i quadri nella zona "da appendere"
  const SNAP_PX = 10;  // distanza (px) entro cui un bordo si allinea
  const KEY_CORRENTE = "quadri:corrente";
  const KEY_VERSIONI = "quadri:versioni";

  const W = MURO.larghezza;
  const H = MURO.altezza;
  // Altezza del chiodo misurata dal soffitto (bordo alto) o dal basso
  const DA_SOFFITTO = (MURO.chiodoDa || "soffitto") === "soffitto";
  const BASE = DA_SOFFITTO ? "dal soffitto" : "dal basso";
  const altezza = (c) => (DA_SOFFITTO ? H - c.y : c.y);
  const aperture = MURO.aperture || [];
  const quadri = QUADRI.map((q, i) => ({
    gancio: 0,
    ...q,
    i,
    id: q.id || `q${q.n ?? i + 1}`,
    etichetta: String(q.n ?? i + 1),
    nome: q.nome || `Quadro ${q.n ?? i + 1}`,
  }));
  const CORNICI = { oro: "#c6a046", marrone: "#5b3b26", legno: "#a06f3e", "bianco/oro": "#efe8d8" };
  const perId = new Map(quadri.map((q) => [q.id, q]));

  const $ = (id) => document.getElementById(id);
  const area = $("area");
  const stage = $("stage");
  const stato = $("stato");
  const selVersioni = $("versioni");
  const dialogo = $("misure");
  const contenutoMisure = $("misure-contenuto");

  let s = 1;                 // pixel per centimetro
  let appesi = pulisci(leggi(KEY_CORRENTE)) || {};  // id -> {x, y} (angolo in basso a sinistra, cm)
  let selezionato = null;
  let drag = null;

  // ── Utilità ──────────────────────────────────────────────
  function leggi(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  function scrivi(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* niente */ } }
  function pulisci(p) {
    if (!p || typeof p !== "object") return null;
    const out = {};
    for (const [id, v] of Object.entries(p)) {
      if (perId.has(id) && v && Number.isFinite(v.x) && Number.isFinite(v.y)) out[id] = { x: v.x, y: v.y };
    }
    return out;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(v, Math.max(a, b)));
  const num = (v) => (Math.round(v * 2) / 2).toLocaleString("it-IT");
  const cm = (v) => num(v) + " cm";
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function div(cls, parent = stage) { const e = document.createElement("div"); e.className = cls; parent.append(e); return e; }
  function box(e, l, t, w, h) {
    e.style.left = l + "px"; e.style.top = t + "px";
    if (w != null) { e.style.width = w + "px"; e.style.height = h + "px"; }
  }
  const muroPx = (x, y, h) => ({ left: x * s, top: (H - y - h) * s });
  const rettQ = (q, p) => ({ x: p.x, y: p.y, w: q.larghezza, h: q.altezza });
  const rettA = (a) => ({ x: a.x, y: a.y, w: a.larghezza, h: a.altezza });
  const sovrapposti = (a, b) =>
    a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
  const chiodo = (q, p) => ({ x: p.x + q.larghezza / 2, y: p.y + q.altezza - q.gancio });
  const colore = (q) => CORNICI[q.cornice] || "#9a958c";

  // Posizione sul muro (tiene conto del trascinamento in corso)
  function pos(q) {
    if (drag && drag.q === q && drag.mosso) return drag.pos;
    return appesi[q.id] || null;
  }

  // ── Zona "da appendere": ogni quadro ha il suo posto ─────
  // Dispone i quadri in righe larghe al massimo `max` cm.
  function disponi(max) {
    const posti = new Map();
    let x = 0, y = 0, riga = 0, w = 0;
    for (const q of quadri) {
      if (x > 0 && x + q.larghezza > max) { y += riga + SPAZIO; x = 0; riga = 0; }
      posti.set(q.id, { x, y });
      x += q.larghezza + SPAZIO;
      w = Math.max(w, x - SPAZIO);
      riga = Math.max(riga, q.altezza);
    }
    return { posti, w, h: quadri.length ? y + riga : 0 };
  }
  // Sotto o accanto al muro: si sceglie la disposizione che rende il muro più grande
  let pav = { posti: new Map(), w: 0, h: 0, tx: 0, ty: 0 };

  // ── Costruzione della pagina ─────────────────────────────
  $("dimensioni").textContent = `Muro ${num(W)} × ${num(H)} cm`;

  const muroEl = div("muro");
  const apertureEls = aperture.map((a) => { const e = div("apertura"); e.textContent = a.nome || ""; return e; });
  const pavEl = div("pavimento");
  const pavLabel = div("etichetta");
  pavLabel.textContent = "Da appendere";
  if (!quadri.length) { pavEl.hidden = true; pavLabel.hidden = true; }

  const guidaV = div("guida v");
  const guidaH = div("guida h");
  const quote = [0, 1, 2, 3].map(() => { const e = div("quota"); e.append(document.createElement("span")); return e; });

  const els = new Map();
  for (const q of quadri) {
    const e = div("quadro");
    e.title = q.nome;
    const segnaposto = () => {
      e.classList.add("vuoto");
      e.style.setProperty("--cornice", colore(q));
      const t = document.createElement("span");
      t.textContent = q.etichetta;
      e.prepend(t);
    };
    if (q.foto) {
      const img = new Image();
      img.src = q.foto;
      img.alt = q.nome;
      img.draggable = false;
      img.onload = () => { q.fotoOk = true; };
      img.onerror = () => { img.remove(); segnaposto(); };
      e.append(img);
    } else segnaposto();
    div("chiodo", e);
    if (q.foto) div("numero", e).textContent = q.etichetta;
    div("misura", e).textContent = `${num(q.larghezza)}×${num(q.altezza)}`;
    e.addEventListener("pointerdown", (ev) => inizia(ev, q));
    e.addEventListener("pointermove", muovi);
    e.addEventListener("pointerup", fine);
    e.addEventListener("pointercancel", annulla);
    els.set(q.id, e);
  }

  // ── Disegno in scala ─────────────────────────────────────
  function misura() {
    const cs = getComputedStyle(area);
    const aw = area.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = area.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    // Prova varie larghezze, sotto e accanto al muro; tiene la scala più grande
    const maxQ = Math.max(0, ...quadri.map((q) => q.larghezza));
    const totale = quadri.reduce((t, q) => t + q.larghezza + SPAZIO, 0);
    let migliore = null;
    for (let max = maxQ; max <= Math.max(maxQ, totale); max += 5) {
      const L = disponi(max);
      const sotto = Math.min(aw / Math.max(W, L.w), (ah - GAP_PX - 10) / (H + L.h));
      const accanto = Math.min((aw - GAP_PX - 10) / (W + L.w), ah / H, (ah - GAP_PX) / L.h);
      if (!migliore || sotto > migliore.s) migliore = { s: sotto, L, lato: "sotto" };
      if (accanto > migliore.s * 1.05) migliore = { s: accanto, L, lato: "accanto" };
    }
    s = Math.max(0.2, migliore ? migliore.s : Math.min(aw / W, ah / H));
    const L = migliore ? migliore.L : { posti: new Map(), w: 0, h: 0 };
    pav = migliore && migliore.lato === "accanto"
      ? { ...L, tx: W * s + GAP_PX, ty: GAP_PX - 14 }
      : { ...L, tx: 0, ty: H * s + GAP_PX };

    stage.classList.add("fermo");
    stage.style.width = Math.max(W * s, pav.tx + pav.w * s) + "px";
    stage.style.height = Math.max(H * s, pav.ty + pav.h * s + (quadri.length ? 10 : 0)) + "px";
    box(muroEl, 0, 0, W * s, H * s);
    aperture.forEach((a, i) => {
      const p = muroPx(a.x, a.y, a.altezza);
      box(apertureEls[i], p.left, p.top, a.larghezza * s, a.altezza * s);
    });
    box(pavLabel, pav.tx, pav.ty - 30);
    box(pavEl, pav.tx - 10, pav.ty - 10, pav.w * s + 20, pav.h * s + 20);
    for (const q of quadri) posiziona(q);
    void stage.offsetWidth; // applica subito, senza animazione
    stage.classList.remove("fermo");
    aggiorna();
  }

  function posiziona(q) {
    if (drag && drag.q === q) return;
    const e = els.get(q.id);
    const w = q.larghezza * s, h = q.altezza * s;
    const p = appesi[q.id];
    if (p) {
      const px = muroPx(p.x, p.y, q.altezza);
      box(e, px.left, px.top, w, h);
    } else {
      const f = pav.posti.get(q.id);
      box(e, pav.tx + f.x * s, pav.ty + f.y * s, w, h);
    }
    e.classList.toggle("a-terra", !p);
    e.style.fontSize = clamp(Math.min(w, h) * 0.3, 10, 28) + "px";
    e.style.setProperty("--spessore", Math.max(2, 3 * s) + "px");
    e.querySelector(".chiodo").style.top = q.gancio * s + "px";
  }

  // ── Trascinamento ────────────────────────────────────────
  function inizia(ev, q) {
    if (ev.button > 0 || drag) return;
    ev.preventDefault();
    const e = els.get(q.id);
    e.setPointerCapture(ev.pointerId);
    const r = stage.getBoundingClientRect();
    drag = {
      q, e, id: ev.pointerId, mosso: false, pos: null,
      sx: ev.clientX, sy: ev.clientY,
      ox: ev.clientX - r.left - e.offsetLeft,
      oy: ev.clientY - r.top - e.offsetTop,
    };
    seleziona(q);
  }

  function muovi(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    if (!drag.mosso && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 4) return;
    if (!drag.mosso) { drag.mosso = true; drag.e.classList.add("trascina"); selVersioni.value = ""; }

    const { q, e } = drag;
    const r = stage.getBoundingClientRect();
    const left = ev.clientX - r.left - drag.ox;
    const top = ev.clientY - r.top - drag.oy;
    const cx = left + (q.larghezza * s) / 2;
    const cy = top + (q.altezza * s) / 2;

    if (cx >= 0 && cx <= W * s && cy >= 0 && cy <= H * s) {
      // Sopra il muro: resta dentro i bordi, si allinea agli altri quadri
      const x = clamp(left / s, 0, W - q.larghezza);
      const y = clamp(H - top / s - q.altezza, 0, H - q.altezza);
      const a = aggancia(q, x, y);
      drag.pos = { x: a.x, y: a.y };
      const px = muroPx(a.x, a.y, q.altezza);
      box(e, px.left, px.top);
      e.classList.remove("a-terra");
      mostraGuide(a);
      mostraQuote(q, a.x, a.y);
    } else {
      // Fuori dal muro: se lo lascia qui torna tra quelli da appendere
      drag.pos = null;
      box(e, left, top);
      e.classList.add("a-terra");
      nascondiGuide();
    }
    aggiorna();
  }

  function fine(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    const { q, e, mosso, pos: p } = drag;
    drag = null;
    e.classList.remove("trascina");
    if (mosso) {
      if (p) appesi[q.id] = p; else delete appesi[q.id];
      scrivi(KEY_CORRENTE, appesi);
    }
    nascondiGuide();
    posiziona(q);
    aggiorna();
  }

  function annulla(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    const { q, e } = drag;
    drag = null;
    e.classList.remove("trascina");
    nascondiGuide();
    posiziona(q);
    aggiorna();
  }

  // Allinea bordi e centri a quelli degli altri quadri e al centro del muro
  function aggancia(q, x, y) {
    const t = SNAP_PX / s;
    const w = q.larghezza, h = q.altezza;
    const altri = quadri.filter((o) => o !== q && appesi[o.id]).map((o) => rettQ(o, appesi[o.id]));
    const candX = [[W / 2, w / 2]];
    const candY = [];
    for (const o of altri) {
      candX.push([o.x, 0], [o.x + o.w / 2, w / 2], [o.x + o.w, w]);
      candY.push([o.y, 0], [o.y + o.h / 2, h / 2], [o.y + o.h, h]);
    }
    const migliore = (v, cand) => {
      let best = null;
      for (const [target, off] of cand) {
        const d = Math.abs(v + off - target);
        if (d <= t && (!best || d < best.d)) best = { d, v: target - off, g: target };
      }
      return best;
    };
    const bx = migliore(x, candX);
    const by = migliore(y, candY);
    return {
      x: bx ? clamp(bx.v, 0, W - w) : Math.round(x),
      y: by ? clamp(by.v, 0, H - h) : Math.round(y),
      gx: bx ? bx.g : null,
      gy: by ? by.g : null,
    };
  }

  function mostraGuide(a) {
    guidaV.style.display = a.gx != null ? "block" : "none";
    guidaH.style.display = a.gy != null ? "block" : "none";
    if (a.gx != null) box(guidaV, a.gx * s, 0, 0, H * s);
    if (a.gy != null) box(guidaH, 0, (H - a.gy) * s, W * s, 0);
  }

  function nascondiGuide() {
    guidaV.style.display = guidaH.style.display = "none";
    for (const e of quote) e.style.display = "none";
  }

  // Distanze dal vicino più prossimo in ogni direzione
  function mostraQuote(q, x, y) {
    const R = { x, y, w: q.larghezza, h: q.altezza };
    const vicini = [
      ...quadri.filter((o) => o !== q && appesi[o.id]).map((o) => rettQ(o, appesi[o.id])),
      ...aperture.map(rettA),
    ];
    const best = {};
    const prova = (k, g, o) => { if (g >= 0 && (!best[k] || g < best[k].g)) best[k] = { g, o }; };
    for (const o of vicini) {
      if (o.y < R.y + R.h && o.y + o.h > R.y) {
        prova("sx", R.x - (o.x + o.w), o);
        prova("dx", o.x - (R.x + R.w), o);
      }
      if (o.x < R.x + R.w && o.x + o.w > R.x) {
        prova("giu", R.y - (o.y + o.h), o);
        prova("su", o.y - (R.y + R.h), o);
      }
    }
    const midY = (o) => (Math.max(o.y, R.y) + Math.min(o.y + o.h, R.y + R.h)) / 2;
    const midX = (o) => (Math.max(o.x, R.x) + Math.min(o.x + o.w, R.x + R.w)) / 2;
    const orizz = (e, x1, x2, yy, g) => { e.className = "quota o"; box(e, x1 * s, (H - yy) * s, (x2 - x1) * s, 0); fine2(e, g); };
    const vert = (e, xx, y1, y2, g) => { e.className = "quota vert"; box(e, xx * s, (H - y2) * s, 0, (y2 - y1) * s); fine2(e, g); };
    const fine2 = (e, g) => { e.firstChild.textContent = cm(g); e.style.display = "block"; };
    const [qs, qd, qg, qu] = quote;
    for (const e of quote) e.style.display = "none";
    if (best.sx) { const o = best.sx.o; orizz(qs, o.x + o.w, R.x, midY(o), best.sx.g); }
    if (best.dx) { const o = best.dx.o; orizz(qd, R.x + R.w, o.x, midY(o), best.dx.g); }
    if (best.giu) { const o = best.giu.o; vert(qg, midX(o), o.y + o.h, R.y, best.giu.g); }
    if (best.su) { const o = best.su.o; vert(qu, midX(o), R.y + R.h, o.y, best.su.g); }
  }

  // ── Selezione, stato, sovrapposizioni ────────────────────
  function seleziona(q) {
    selezionato = q;
    for (const o of quadri) els.get(o.id).classList.toggle("selez", o === q);
    aggiorna();
  }

  function aggiorna() {
    const sulMuro = [];
    for (const q of quadri) { const p = pos(q); if (p) sulMuro.push({ q, r: rettQ(q, p) }); }
    const ap = aperture.map(rettA);
    const male = new Set();
    for (let i = 0; i < sulMuro.length; i++) {
      for (let j = i + 1; j < sulMuro.length; j++) {
        if (sovrapposti(sulMuro[i].r, sulMuro[j].r)) { male.add(sulMuro[i].q); male.add(sulMuro[j].q); }
      }
      if (ap.some((a) => sovrapposti(sulMuro[i].r, a))) male.add(sulMuro[i].q);
    }
    for (const q of quadri) els.get(q.id).classList.toggle("conflitto", male.has(q));

    const q = drag && drag.mosso ? drag.q : selezionato;
    let testo;
    if (q) {
      const p = pos(q);
      if (p) {
        const c = chiodo(q, p);
        testo = `<b>${esc(q.nome)}</b> · chiodo a <b>${cm(c.x)}</b> da sinistra e <b>${cm(altezza(c))}</b> ${esc(BASE)}`;
      } else {
        testo = `<b>${esc(q.nome)}</b> · ${num(q.larghezza)} × ${num(q.altezza)} cm`;
      }
      if (q.nota) testo += ` · <i>${esc(q.nota)}</i>`;
    } else {
      testo = sulMuro.length ? "Tocca un quadro per vedere dove va il chiodo." : "Trascina i quadri sul muro.";
    }
    if (male.size) testo += ` <span class="avviso">· alcuni quadri si sovrappongono</span>`;
    stato.innerHTML = `<span>${testo}</span>`;
  }

  // Piccoli spostamenti con le frecce (1 cm, con Maiusc 5 cm)
  document.addEventListener("keydown", (ev) => {
    if (dialogo.open) return;
    if (ev.key === "Escape") return seleziona(null);
    if (!selezionato || drag || !appesi[selezionato.id]) return;
    const passo = ev.shiftKey ? 5 : 1;
    const d = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo] }[ev.key];
    if (!d) return;
    ev.preventDefault();
    const p = appesi[selezionato.id];
    p.x = clamp(p.x + d[0], 0, W - selezionato.larghezza);
    p.y = clamp(p.y + d[1], 0, H - selezionato.altezza);
    scrivi(KEY_CORRENTE, appesi);
    selVersioni.value = "";
    posiziona(selezionato);
    aggiorna();
  });

  area.addEventListener("pointerdown", (ev) => { if (!ev.target.closest(".quadro")) seleziona(null); });

  // ── Versioni salvate ─────────────────────────────────────
  function aggiornaVersioni(scelta = "") {
    const v = leggi(KEY_VERSIONI) || {};
    const nomi = Object.keys(v);
    selVersioni.innerHTML =
      `<option value="">${nomi.length ? "Versioni salvate…" : "Nessuna versione"}</option>` +
      nomi.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
    selVersioni.disabled = !nomi.length;
    selVersioni.value = scelta;
  }

  selVersioni.addEventListener("change", () => {
    const p = pulisci((leggi(KEY_VERSIONI) || {})[selVersioni.value]);
    if (!p) return;
    appesi = p;
    scrivi(KEY_CORRENTE, appesi);
    seleziona(null);
    quadri.forEach(posiziona);
    aggiorna();
  });

  $("salva").addEventListener("click", () => {
    const v = leggi(KEY_VERSIONI) || {};
    const nome = prompt("Nome di questa versione:", `Versione ${Object.keys(v).length + 1}`);
    if (!nome || !nome.trim()) return;
    v[nome.trim()] = JSON.parse(JSON.stringify(appesi));
    scrivi(KEY_VERSIONI, v);
    aggiornaVersioni(nome.trim());
  });

  $("svuota").addEventListener("click", () => {
    if (!Object.keys(appesi).length || !confirm("Togliere tutti i quadri dal muro?")) return;
    appesi = {};
    scrivi(KEY_CORRENTE, appesi);
    selVersioni.value = "";
    seleziona(null);
    quadri.forEach(posiziona);
    aggiorna();
  });

  // ── Misure per i chiodi ──────────────────────────────────
  $("misure-btn").addEventListener("click", () => {
    const lista = quadri
      .filter((q) => appesi[q.id])
      .map((q) => ({ q, p: appesi[q.id], c: chiodo(q, appesi[q.id]) }))
      .sort((a, b) => a.c.x - b.c.x || b.c.y - a.c.y);

    if (!lista.length) {
      contenutoMisure.innerHTML = `<p class="nota">Non c'è ancora nessun quadro sul muro.</p>`;
    } else {
      const fs = Math.max(W, H) / 30;
      const Y = (y) => H - y;
      const svg = `
        <svg viewBox="${-fs} ${-fs} ${W + 2 * fs} ${H + 2 * fs}" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="0" width="${W}" height="${H}" fill="#fbf3ef" stroke="#b9b2a6" stroke-width="${fs / 10}"/>
          ${aperture.map((a) => `<rect x="${a.x}" y="${Y(a.y + a.altezza)}" width="${a.larghezza}" height="${a.altezza}" fill="#e4e0d9"/>`).join("")}
          ${lista.map(({ q, p }) => `
            <rect x="${p.x}" y="${Y(p.y + q.altezza)}" width="${q.larghezza}" height="${q.altezza}" fill="#f6f3ec"/>
            ${q.fotoOk ? `<image href="${esc(q.foto)}" x="${p.x}" y="${Y(p.y + q.altezza)}" width="${q.larghezza}" height="${q.altezza}" preserveAspectRatio="xMidYMid slice" opacity=".55"/>`
              : `<rect x="${p.x + 1.5}" y="${Y(p.y + q.altezza) + 1.5}" width="${q.larghezza - 3}" height="${q.altezza - 3}" fill="none" stroke="${colore(q)}" stroke-width="3"/>`}
            <rect x="${p.x}" y="${Y(p.y + q.altezza)}" width="${q.larghezza}" height="${q.altezza}" fill="none" stroke="#2b2a28" stroke-width="${fs / 12}"/>`).join("")}
          ${lista.map(({ q, c }) => `
            <circle cx="${c.x}" cy="${Y(c.y)}" r="${fs * 0.8}" fill="#c2663a" stroke="#fff" stroke-width="${fs / 8}"/>
            <text x="${c.x}" y="${Y(c.y)}" dy=".35em" text-anchor="middle" font-size="${fs * (q.etichetta.length > 1 ? 0.8 : 1)}" font-weight="700" fill="#fff" font-family="system-ui, sans-serif">${esc(q.etichetta)}</text>`).join("")}
        </svg>`;
      const righe = lista.map(({ q, c }) =>
        `<tr><td class="num">${esc(q.etichetta)}</td><td class="tenue">${num(q.larghezza)} × ${num(q.altezza)} cm</td><td class="n">${cm(c.x)}</td><td class="n">${cm(altezza(c))}</td></tr>`).join("");
      contenutoMisure.innerHTML = `${svg}
        <table>
          <thead><tr><th>N.</th><th>Misura</th><th class="n">Da sinistra</th><th class="n">${esc(BASE.replace(/^\w/, (c) => c.toUpperCase()))}</th></tr></thead>
          <tbody>${righe}</tbody>
        </table>
        <p class="nota">Ogni misura indica il punto del chiodo: dal bordo sinistro del muro e ${esc(BASE)} (misurando lungo il muro, in verticale).</p>`;
    }
    dialogo.showModal();
  });

  $("chiudi").addEventListener("click", () => dialogo.close());
  $("stampa").addEventListener("click", () => window.print());
  dialogo.addEventListener("click", (ev) => {
    const r = dialogo.getBoundingClientRect();
    const fuori = ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
    if (ev.target === dialogo && fuori) dialogo.close();
  });

  // ── Avvio ────────────────────────────────────────────────
  aggiornaVersioni();
  window.addEventListener("resize", misura);
  misura();
})();
