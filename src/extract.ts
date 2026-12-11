import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

export type Word = { x: number; y: number; w: number; s: string };
export type Line = { y: number; page: number; words: Word[] };

export type ItineraryRow = {
  aVide: boolean;
  enCharge: boolean;
  dept: string;
  itineraire: string;
};

export type TrajetInfo = { checked: boolean; de: string; a: string };

export type DemandeData = {
  numeroDA: string;
  transporteur: string;
  mandataire: string;
  agissant: string;
  categorie: string;
  typeTransport: string;
  aVide: { longueur: string; largeur: string; hauteur: string; poids: string };
  enCharge: { longueur: string; largeur: string; hauteur: string; ptr: string };
  chargeEssieu: string;
  distanceInterEssieux: string;
  natureAutorisation: string;
  dateDebut: string;
  dureeMois: string;
  nbVoyages: string;
  trajets: {
    approcheAVide: TrajetInfo;
    trajetEnCharge: TrajetInfo;
    retourAVide: TrajetInfo;
    allerRetourAVide: TrajetInfo;
    allerRetourEnCharge: TrajetInfo;
  };
  itineraire73: ItineraryRow[];
};

const Y_TOL = 5.5;
const GAP_SPACE = 1.6;

function norm(s: string): string {
  return s.replace(/[\u2018\u2019\u02BC]/g, "'").replace(/\s+/g, " ").trim();
}

function normKey(s: string): string {
  return norm(s)
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isNumeric(s: string): boolean {
  return /^\d[\d\s.,]*$/.test(s.trim());
}

function wordEnd(w: Word): number {
  return w.x + w.w;
}

export async function parseDemande(buf: Uint8Array): Promise<DemandeData> {
  const doc = await pdfjs.getDocument({ data: buf, isEvalSupported: false, useSystemFonts: true }).promise;

  const pages: { words: Word[]; lines: Line[] }[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const words: Word[] = [];
    for (const it of tc.items as any[]) {
      if (!("str" in it)) continue;
      const s: string = it.str;
      if (!s || !s.trim()) continue;
      words.push({ x: it.transform[4], y: it.transform[5], w: it.width, s: norm(s) });
      if (/\s$/.test(s)) continue;
    }
    pages.push({ words, lines: buildLines(words, p) });
  }

  const allLines: Line[] = pages.flatMap((p) => p.lines);

  const data: DemandeData = {
    numeroDA: "",
    transporteur: "",
    mandataire: "",
    agissant: "",
    categorie: "",
    typeTransport: "",
    aVide: { longueur: "", largeur: "", hauteur: "", poids: "" },
    enCharge: { longueur: "", largeur: "", hauteur: "", ptr: "" },
    chargeEssieu: "",
    distanceInterEssieux: "",
    natureAutorisation: "",
    dateDebut: "",
    dureeMois: "",
    nbVoyages: "",
    trajets: {
      approcheAVide: { checked: false, de: "", a: "" },
      trajetEnCharge: { checked: false, de: "", a: "" },
      retourAVide: { checked: false, de: "", a: "" },
      allerRetourAVide: { checked: false, de: "", a: "" },
      allerRetourEnCharge: { checked: false, de: "", a: "" },
    },
    itineraire73: [],
  };

  extractNumeroDA(allLines, data);
  extractIdentification(pages, allLines, data);
  extractCategorie(pages, data);
  extractTypeTransport(pages, data);
  extractCaracteristiques(allLines, data);
  extractNatureAutorisation(allLines, data);
  extractTrajets(allLines, data);
  extractItineraire(pages, allLines, data);
  return data;
}

function buildLines(words: Word[], page: number): Line[] {
  const sorted = [...words].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  let cur: Word[] = [];
  let curY = NaN;
  for (const w of sorted) {
    if (cur.length === 0 || Math.abs(w.y - curY) <= Y_TOL) {
      if (cur.length === 0) curY = w.y;
      else curY = Math.max(curY, w.y);
      cur.push(w);
    } else {
      lines.push({ y: curY, page, words: cur });
      cur = [w];
      curY = w.y;
    }
  }
  if (cur.length) lines.push({ y: curY, page, words: cur });
  for (const l of lines) l.words.sort((a, b) => a.x - b.x);
  return lines;
}

function lineText(l: Line, dropX = false): string {
  let out = "";
  let prevEnd = NaN;
  for (const w of l.words) {
    if (dropX && w.s === "X" && w.w < 10) continue;
    if (!Number.isNaN(prevEnd) && w.x - prevEnd > GAP_SPACE) out += " ";
    out += w.s;
    prevEnd = wordEnd(w);
  }
  return out;
}

function findLine(lines: Line[], re: RegExp, from = 0): number {
  for (let i = from; i < lines.length; i++) {
    if (re.test(normKey(lineText(lines[i])))) return i;
  }
  return -1;
}

function nextLineBelow(lines: Line[], idx: number): Line | null {
  for (let i = idx + 1; i < lines.length; i++) {
    if (lines[i].page !== lines[idx].page) return null;
    return lines[i];
  }
  return null;
}

function xWordsOnLine(l: Line): Word[] {
  return l.words.filter((w) => w.s === "X" && w.w < 10);
}

function extractNumeroDA(lines: Line[], data: DemandeData) {
  for (const l of lines) {
    const t = norm(lineText(l));
    let m = t.match(/Dossier n°\s*DA([0-9A-Za-z]+)/);
    if (!m) m = t.match(/demande d'autorisation n°\s*DA([0-9A-Za-z]+)/i);
    if (m) {
      data.numeroDA = m[1];
      return;
    }
  }
}

function extractIdentification(pages: { lines: Line[] }[], allLines: Line[], data: DemandeData) {
  const fp = findLine(allLines, /IDENTIFICATION DU DEMANDEUR/);
  if (fp < 0) return;
  const transporteurIdx = findLine(allLines, /TRANSPORTEUR\s*\(/, fp);
  if (transporteurIdx >= 0) {
    const nxt = nextLineBelow(allLines, transporteurIdx);
    const t = nxt ? norm(lineText(nxt)) : "";
    data.transporteur = /^ADRESSE\b/.test(normKey(t)) ? "" : t;
  }
  const mandIdx = findLine(allLines, /MANDATAIRE\s*\(/, fp);
  if (mandIdx >= 0) {
    const nxt = nextLineBelow(allLines, mandIdx);
    const t = nxt ? norm(lineText(nxt)) : "";
    data.mandataire = /^ADRESSE\b/.test(normKey(t)) ? "" : t;
  }
  const agIdx = findLine(allLines, /AGISSANT/, fp);
  if (agIdx >= 0) {
    const l = allLines[agIdx];
    const phrases = ["pour son compte propre", "pour le compte d'autrui", "comme particulier"];
    const starts: { label: string; x: number | null }[] = phrases.map((label) => {
      const w = l.words.find((w) => norm(w.s) === label);
      return { label, x: w ? w.x : null };
    });
    const xs = xWordsOnLine(l);
    for (const s of starts) {
      if (s.x === null) continue;
      if (xs.some((x) => x.x > s.x! - 30 && x.x < s.x! + 2)) {
        data.agissant = s.label;
        break;
      }
    }
  }
}

function extractCategorieFromBlock(allLines: Line[], blockIdx: number, data: DemandeData): boolean {
  if (blockIdx < 0) return false;
  let catIdx = -1;
  for (let i = blockIdx + 1; i < Math.min(blockIdx + 12, allLines.length); i++) {
    if (/CATEGORIE\s*:/.test(normKey(lineText(allLines[i])))) {
      catIdx = i;
      break;
    }
  }
  if (catIdx < 0) return false;
  const l = allLines[catIdx];
  const ws = l.words;
  type Opt = { num: string; x0: number; x1: number };
  const opts: Opt[] = [];
  for (let i = 0; i < ws.length; i++) {
    if (!/^[1-3]$/.test(ws[i].s)) continue;
    for (let j = i + 1; j <= i + 3 && j < ws.length; j++) {
      if (ws[j].s !== "catégorie") continue;
      if (ws[j].x - wordEnd(ws[i]) < 60) {
        opts.push({ num: ws[i].s, x0: ws[i].x - 28, x1: wordEnd(ws[j]) + 3 });
      }
      break;
    }
  }
  const xs = xWordsOnLine(l);
  for (const o of opts) {
    if (xs.some((x) => x.x >= o.x0 && x.x <= o.x1)) {
      data.categorie = o.num === "1" ? "1ère catégorie" : `${o.num}ème catégorie`;
      return true;
    }
  }
  return false;
}

function extractCategorie(pages: { lines: Line[] }[], data: DemandeData) {
  const allLines: Line[] = pages.flatMap((p) => p.lines);
  const sup = findLine(allLines, /DE PTR EN CHARGE SUPERIEUR/);
  if (extractCategorieFromBlock(allLines, sup, data)) return;
  const inf = findLine(allLines, /DE PTR EN CHARGE INFERIEUR/);
  if (extractCategorieFromBlock(allLines, inf, data)) return;
  const anyCat = findLine(allLines, /CATEGORIE\s*:/);
  extractCategorieFromBlock(allLines, anyCat - 1 >= 0 ? anyCat - 1 : anyCat, data);
}

function extractTypeTransport(pages: { lines: Line[] }[], data: DemandeData) {
  const allLines: Line[] = pages.flatMap((p) => p.lines);
  const h = findLine(allLines, /2\.2\s*TYPE DE TRANSPORT/);
  if (h < 0) return;
  for (let i = h + 1; i < allLines.length; i++) {
    const l = allLines[i];
    if (/2\.3\s*CARACTERISTIQUES/.test(normKey(lineText(l)))) break;
    const content = l.words.filter((w) => !(w.s === "X" && w.w < 10));
    if (content.length === 0) continue;
    const first = content[0];
    if (xWordsOnLine(l).some((x) => x.x >= first.x - 30 && x.x <= first.x + 2)) {
      data.typeTransport = norm(lineText(l, true));
      break;
    }
  }
}

type CaracMode = "avide" | "charge" | null;

function extractCaracteristiques(allLines: Line[], data: DemandeData) {
  const start = findLine(allLines, /2\.3\s*CARACTERISTIQUES DU CONVOI/);
  if (start < 0) return;
  const end = findLine(allLines, /3\.\s*NATURE ET DUREE/, start);
  const stop = end >= 0 ? end : allLines.length;
  let mode: CaracMode = null;
  const belowLabels: { key: string; idx: number; y: number; page: number }[] = [];

  for (let i = start; i < stop; i++) {
    const l = allLines[i];
    const key = normKey(lineText(l));
    if (/CARACTERISTIQUES MAXIMALES DU CONVOI A VIDE/.test(key)) {
      mode = "avide";
      continue;
    }
    if (/CARACTERISTIQUES MAXIMALES DU CONVOI EN CHARGE/.test(key)) {
      mode = "charge";
      continue;
    }
    if (!mode) continue;
    const labels: { key: string; w: Word }[] = [];
    for (const w of l.words) {
      if (w.s === "Longueur") labels.push({ key: "longueur", w });
      else if (w.s === "Largeur") labels.push({ key: "largeur", w });
      else if (w.s === "Hauteur") labels.push({ key: "hauteur", w });
      else if (/^Poids à vide/.test(w.s)) {
        labels.push({ key: "poids", w });
        belowLabels.push({ key: "poids", idx: i, y: l.y, page: l.page });
      } else if (/^Poids total roulant/.test(w.s)) {
        labels.push({ key: "ptr", w });
        belowLabels.push({ key: "ptr", idx: i, y: l.y, page: l.page });
      } else if (/^Charge maximale/.test(w.s)) {
        labels.push({ key: "chargeEssieu", w });
        belowLabels.push({ key: "chargeEssieu", idx: i, y: l.y, page: l.page });
      } else if (/^Distance inter/.test(w.s)) {
        labels.push({ key: "distanceInter", w });
        belowLabels.push({ key: "distanceInter", idx: i, y: l.y, page: l.page });
      }
    }
    if (labels.length === 0) continue;
    const nums = l.words.filter((w) => isNumeric(w.s) && !/kg/i.test(w.s));
    for (const v of nums) {
      let best: { key: string; dist: number } | null = null;
      for (const lb of labels) {
        const dist = v.x - wordEnd(lb.w);
        if (dist < -2 || dist > 90) continue;
        if (Math.abs(v.y - lb.w.y) > 6) continue;
        if (!best || dist < best.dist) best = { key: lb.key, dist };
      }
      if (!best) continue;
      const val = v.s.replace(/\s/g, "");
      if (best.key === "longueur") (mode === "avide" ? data.aVide : data.enCharge).longueur = val;
      else if (best.key === "largeur") (mode === "avide" ? data.aVide : data.enCharge).largeur = val;
      else if (best.key === "hauteur") (mode === "avide" ? data.aVide : data.enCharge).hauteur = val;
    }
  }

  for (const bl of belowLabels) {
    for (let i = bl.idx + 1; i < stop; i++) {
      const l = allLines[i];
      if (l.page !== bl.page) break;
      if (bl.y - l.y > 50 || bl.y - l.y < 2) break;
      const v = l.words.find((w) => w.x < 110 && isNumeric(w.s));
      if (v) {
        const val = v.s.replace(/\s/g, "");
        if (bl.key === "poids") data.aVide.poids = val;
        else if (bl.key === "ptr") data.enCharge.ptr = val;
        else if (bl.key === "chargeEssieu") data.chargeEssieu = val;
        else if (bl.key === "distanceInter") data.distanceInterEssieux = val;
        break;
      }
    }
  }
}

function extractNatureAutorisation(allLines: Line[], data: DemandeData) {
  const start = findLine(allLines, /3\.\s*NATURE ET DUREE/);
  if (start < 0) return;
  const end = findLine(allLines, /4\.\s*DESCRIPTION DU TRAJET/, start);
  const stop = end >= 0 ? end : allLines.length;

  const tryMode = (modeRe: RegExp): boolean => {
    let modeIdx = -1;
    for (let i = start; i < stop; i++) {
      if (modeRe.test(normKey(lineText(allLines[i])))) {
        modeIdx = i;
        break;
      }
    }
    if (modeIdx < 0) return false;
    for (let i = modeIdx + 1; i < stop; i++) {
      const l = allLines[i];
      const key = normKey(lineText(l));
      if (/^\s*-?\s*AUTORISATION (PERMANENTE|AU VOYAGE)/.test(key)) break;
      if (!/SUR ITINERAIRE PRECIS/.test(key)) continue;
      const words = l.words.filter((w) => !/^(N\.?C\.?)$/i.test(w.s));
      let date = "";
      const nums: string[] = [];
      for (const w of words) {
        const s = w.s.trim();
        if (!date && /^\d{2}\/\d{2}\/\d{4}$/.test(s)) date = s;
        else if (isNumeric(s) && s.trim().length <= 4 && !nums.includes(s)) nums.push(s.replace(/\s/g, ""));
      }
      data.natureAutorisation = modeRe.source.includes("VOYAGE") ? "Autorisation au voyage" : "Autorisation permanente";
      data.dateDebut = date;
      data.dureeMois = nums[0] ?? "";
      data.nbVoyages = nums[1] ?? "";
      return date !== "" || nums.length > 0;
    }
    return false;
  };

  if (tryMode(/AUTORISATION AU VOYAGE/)) return;
  tryMode(/AUTORISATION PERMANENTE/);
}

const TRAJETS: { key: keyof DemandeData["trajets"]; label: string }[] = [
  { key: "approcheAVide", label: "Approche à vide" },
  { key: "trajetEnCharge", label: "Trajet en charge" },
  { key: "retourAVide", label: "Retour à vide" },
  { key: "allerRetourAVide", label: "Aller et retour identiques à vide" },
  { key: "allerRetourEnCharge", label: "Aller et retour identiques en charge" },
];

function extractTrajets(allLines: Line[], data: DemandeData) {
  const start = findLine(allLines, /4\.\s*DESCRIPTION DU TRAJET/);
  if (start < 0) return;
  let stop = findLine(allLines, /DEPARTEMENT\s*\(N°\)/, start);
  if (stop < 0) stop = findLine(allLines, /^A EN DEPARTEMENT/, start);
  if (stop < 0) stop = allLines.length;

  for (const t of TRAJETS) {
    const labelLc = t.label.toLowerCase();
    for (let i = start; i < stop; i++) {
      const l1 = allLines[i];
      const l2 = i + 1 < stop ? allLines[i + 1] : null;
      const raws = [
        ...l1.words.map((w) => ({ w, fromL2: false })),
        ...(l2 && l2.page === l1.page ? l2.words.map((w) => ({ w, fromL2: true })) : []),
      ];
      const items = raws.filter((r) => !(r.w.s === "X" && r.w.w < 10));
      let text = "";
      const offsets: { start: number; end: number; w: Word }[] = [];
      let prevEnd = NaN;
      let boundary = -1;
      for (const r of items) {
        if (r.fromL2 && boundary < 0) {
          if (text.length > 0) text += " ";
          boundary = text.length;
          prevEnd = NaN;
        }
        if (!Number.isNaN(prevEnd) && r.w.x - prevEnd > GAP_SPACE) text += " ";
        const startOff = text.length;
        text += r.w.s;
        offsets.push({ start: startOff, end: text.length, w: r.w });
        prevEnd = wordEnd(r.w);
      }
      const pos = text.toLowerCase().indexOf(labelLc);
      if (pos < 0) continue;
      if (boundary >= 0 && pos >= boundary) continue;
      const labelEnd = pos + labelLc.length;
      const startItem = offsets.find((o) => o.start <= pos && pos < o.end) ?? offsets[0];
      const checked = l1.words.some(
        (w) => w.s === "X" && w.w < 10 && w.x >= startItem.w.x - 30 && w.x <= startItem.w.x + 2
      );
      const rest = (boundary >= 0 && labelEnd <= boundary ? text.slice(labelEnd, boundary) : text.slice(labelEnd)).trim();
      let de = "";
      let a = "";
      const m = rest.match(/^de\s+(.+?)\s*à\s*(.*)$/i);
      if (m) {
        de = m[1].trim();
        a = m[2].trim();
      }
      data.trajets[t.key] = { checked, de, a };
      break;
    }
  }
}

function extractItineraire(pages: { lines: Line[] }[], allLines: Line[], data: DemandeData) {
  let headerIdx = -1;
  for (let i = 0; i < allLines.length; i++) {
    const k1 = normKey(lineText(allLines[i]));
    if (!k1.includes("DEPARTEMENT")) continue;
    const k2 = i + 1 < allLines.length ? normKey(lineText(allLines[i + 1])) : "";
    const k3 = i + 2 < allLines.length ? normKey(lineText(allLines[i + 2])) : "";
    const joined = `${k1} ${k2} ${k3}`;
    if (joined.includes("(N°)") && joined.includes("ITINERAIRE") && joined.includes("VIDE") && joined.includes("CHARGE")) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) return;

  const headerWords = [
    ...allLines[headerIdx].words,
    ...(allLines[headerIdx + 1]?.words ?? []),
    ...(allLines[headerIdx + 2]?.words ?? []),
  ];
  const avideX = headerWords.find((w) => normKey(w.s) === "A" && w.w < 15)?.x ?? null;
  const enchargeX = headerWords.find((w) => normKey(w.s) === "EN")?.x ?? null;
  const numAnchor = headerWords.find((w) => normKey(w.s) === "(N°)")?.x ?? null;
  const deptHeaderX = headerWords.find((w) => normKey(w.s).startsWith("DEPARTEMENT"))?.x ?? null;
  const itinX = headerWords.find((w) => normKey(w.s).startsWith("ITINERAIRE"))?.x ?? null;
  if (numAnchor === null && deptHeaderX === null) return;
  const deptAnchor = numAnchor ?? deptHeaderX! + 20;
  const itinLeft = deptAnchor + 16;

  const rows: ItineraryRow[] = [];

  const ROW_GAP = 17.5;
  let cluster: { aVide: boolean; enCharge: boolean; dept: string; texts: string[] } | null = null;
  let prevY = NaN;
  let prevPage = -1;

  const flush = () => {
    if (!cluster) return;
    if (cluster.dept !== "") {
      rows.push({ aVide: cluster.aVide, enCharge: cluster.enCharge, dept: cluster.dept, itineraire: norm(cluster.texts.join(" ")) });
    }
    cluster = null;
  };

  for (let i = headerIdx + 3; i < allLines.length; i++) {
    const l = allLines[i];
    const key = normKey(lineText(l));
    if (/^5\.\s/.test(key) || /DESCRIPTION DE LA CONFIGURATION/.test(key)) break;
    if (/^DEMANDE D'AUTORISATION N°/.test(key)) continue;
    if (/^PAGE \d+ SUR \d+$/.test(key)) continue;
    if (key === "") continue;

    if (cluster && (l.page !== prevPage || prevY - l.y > ROW_GAP)) flush();
    if (!cluster) cluster = { aVide: false, enCharge: false, dept: "", texts: [] };
    prevY = l.y;
    prevPage = l.page;

    for (const w of l.words) {
      if (w.s === "X" && w.w < 10) {
        if (avideX !== null && Math.abs(w.x - avideX) <= 14) cluster.aVide = true;
        else if (enchargeX !== null && Math.abs(w.x - enchargeX) <= 14) cluster.enCharge = true;
      } else if (/^\d{1,3}$/.test(w.s) && Math.abs(w.x - deptAnchor) <= 16) {
        cluster.dept = w.s;
      }
    }

    const itinWords = l.words.filter((w) => w.x >= itinLeft && !(w.s === "X" && w.w < 10));
    if (itinWords.length) cluster.texts.push(itinWords.map((w) => w.s).join(" "));
  }
  flush();

  data.itineraire73 = rows.filter((r) => r.dept === "73");
}
