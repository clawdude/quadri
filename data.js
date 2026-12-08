// ─────────────────────────────────────────────────────────────
//  DATI DEL MURO E DEI QUADRI — tutte le misure in centimetri.
//  Coordinate: x = dal bordo SINISTRO del muro, y = dal BASSO.
// ─────────────────────────────────────────────────────────────

const MURO = {
  larghezza: 350,
  altezza: 190,

  // L'altezza del chiodo si misura dal soffitto ("soffitto") o dal basso ("basso").
  // Il bordo basso del muro è poco sopra il mobile.
  chiodoDa: "soffitto",

  // Parti che NON sono muro (passavivande, finestre, porte...).
  // x, y = angolo in basso a sinistra dell'apertura.
  aperture: [
    // 110 cm in totale, ma a destra restano 13 cm di muro → 97 cm di apertura
    { nome: "Passavivande", x: 240, y: 0, larghezza: 97, altezza: 85 },
  ],
};

// n        = numero del quadro (come sulla lista)
// larghezza × altezza = misure esterne, cornice compresa
// cornice  = oro | marrone | legno | bianco/oro (colore finché manca la foto)
// gancio   = cm sotto il bordo alto dove sta il chiodo (0 = sul bordo, al centro)
// foto     = se il file non c'è, si vede il numero nella cornice
const QUADRI = [
  { n: 2,  larghezza: 44, altezza: 43,  cornice: "oro" },
  { n: 3,  larghezza: 42, altezza: 38,  cornice: "bianco/oro" },
  { n: 4,  larghezza: 26, altezza: 32,  cornice: "marrone" },
  { n: 5,  larghezza: 46, altezza: 35,  cornice: "legno" },
  { n: 6,  larghezza: 27, altezza: 27,  cornice: "oro" },
  { n: 7,  larghezza: 24, altezza: 34,  cornice: "",        nota: "misura da verificare, cornice da cambiare" },
  { n: 8,  larghezza: 32, altezza: 24,  cornice: "marrone" },
  { n: 9,  larghezza: 30, altezza: 22,  cornice: "",        nota: "misura da verificare, cornice da cambiare" },
  { n: 10, larghezza: 53, altezza: 44,  cornice: "oro" },
  { n: 11, larghezza: 44, altezza: 53,  cornice: "marrone" },
  { n: 12, larghezza: 44, altezza: 53,  cornice: "marrone" },
  { n: 13, larghezza: 74, altezza: 105, cornice: "oro" },
].map((q) => ({ gancio: 0, foto: `foto/${q.n}.jpg`, ...q }));
