// Social-Media-Agent: Beitragsbilder 1080 × 1350 (4:5, Instagram/Facebook), gezeichnet mit Canvas.
// Design nach dem 9pintour-Banner: dunkler, facettierter Petrol-Hintergrund mit Lichtstreifen, Chrom-Schrift kursiv,
// Wappenfarben Rot/Dunkelblau, Banner oben, Kategorie-Abzeichen (NPT 500, Grand Slam, Future League …) aus dem PDF-Branding.
// Gleicher Code im Admin (Vorschau/Freigabe) und auf der Zeichen-Seite für den Cloudflare-Browser (vollautomatisch).
import "@fontsource/inter/400.css";
import "@fontsource/inter/700.css";
import "@fontsource/exo-2/800-italic.css";
import "@fontsource/exo-2/900-italic.css";

const W = 1080, PAD = 60;
let H = 1350; // Beiträge 4:5; Teilen-Karten (Story) 9:16 → 1920
const BODY = "Inter, sans-serif";
const HEAD = '"Exo 2", sans-serif';
const C = {
  text: "#eef3f5", muted: "#9fb2b8", dim: "#5f7479",
  red: "#d42a2a", red2: "#8f1116", navy: "#21468f", navy2: "#10234f",
  streak: "#d9f7a1", teal: "#6fdccf",
  glass: "rgba(6,14,17,0.72)", glass2: "rgba(6,14,17,0.5)",
};
const METAL = {
  chrome: ["#ffffff", "#dfe5e8", "#9aa6ad", "#f4f7f8", "#b9c3c8"],
  gold: ["#fff6c8", "#f2cf63", "#a87a12", "#ffe48a", "#c99a2e"],
  silver: ["#ffffff", "#e3e7ea", "#8e979d", "#f2f4f5", "#b3bbc0"],
  bronze: ["#ffe0c2", "#d99357", "#7c4118", "#f0b27a", "#a8642e"],
};

const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const WDL = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const dayShort = (d) => `${WD[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const dayLong = (d) => `${WDL[new Date(`${d}T12:00:00Z`).getUTCDay()]}, ${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
function fmtDays(days = []) {
  if (!days.length) return "Termin folgt";
  if (days.length === 1) return dayShort(days[0]);
  const a = days[0], b = days[days.length - 1];
  if (days.length === 2) return `${dayShort(a).slice(0, -4)} – ${dayShort(b)}`;
  return `${a.slice(8, 10)}.${a.slice(5, 7)}. – ${b.slice(8, 10)}.${b.slice(5, 7)}.${b.slice(0, 4)} · ${days.length} Spieltage`;
}

// ------------------------------------------------------------------ Grundformen
/** Fläche mit abgeschrägten Ecken (eckig wie die Facetten im Banner) */
function chamfer(ctx, x, y, w, h, c = 18) {
  ctx.beginPath();
  ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c);
  ctx.closePath();
}
function metalGrad(ctx, x0, y0, x1, y1, m = METAL.chrome) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  [0, 0.42, 0.52, 0.78, 1].forEach((s, i) => g.addColorStop(s, m[i]));
  return g;
}
const EDGE = ["rgba(255,255,255,0.35)", "rgba(255,255,255,0.08)", "rgba(255,255,255,0.03)", "rgba(255,255,255,0.18)", "rgba(255,255,255,0.06)"];
/** Glas-Kachel mit feiner Chromkante */
function panel(ctx, x, y, w, h, { c = 18, fill = C.glass, accent } = {}) {
  chamfer(ctx, x, y, w, h, c);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = metalGrad(ctx, x, y, x + w, y + h, EDGE);
  ctx.stroke();
  if (accent) { ctx.fillStyle = accent; ctx.fillRect(x, y + c, 6, h - c); }
}

function setFont(ctx, size, weight, font) { ctx.font = `${font === HEAD ? "italic " : ""}${weight} ${size}px ${font}`; }
function text(ctx, s, x, y, { size = 28, weight = 400, font = BODY, color = C.text, align = "left", maxW } = {}) {
  let sz = size;
  setFont(ctx, sz, weight, font);
  if (maxW) while (sz > 12 && ctx.measureText(s).width > maxW) { sz -= 1; setFont(ctx, sz, weight, font); }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
  return sz;
}
/** Chrom-Schrift kursiv wie im Logo: Metallverlauf, dunkler Schatten, feine Kontur */
function chrome(ctx, s, x, y, { size = 72, align = "left", maxW, metal = METAL.chrome, weight = 900 } = {}) {
  let sz = size;
  setFont(ctx, sz, weight, HEAD);
  if (maxW) while (sz > 14 && ctx.measureText(s).width > maxW) { sz -= 1; setFont(ctx, sz, weight, HEAD); }
  ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.75)"; ctx.shadowBlur = sz * 0.18; ctx.shadowOffsetY = sz * 0.06;
  ctx.fillStyle = metalGrad(ctx, 0, y - sz * 0.78, 0, y + sz * 0.08, metal);
  ctx.fillText(s, x, y);
  ctx.restore();
  ctx.lineWidth = Math.max(1, sz / 48); ctx.strokeStyle = "rgba(20,30,34,0.55)";
  ctx.strokeText(s, x, y);
  return sz;
}

function wrapWords(ctx, str, maxW) {
  const out = [];
  let line = "";
  for (const w of String(str ?? "").split(/\s+/).filter(Boolean)) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width <= maxW || !line) line = t;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}
/** Überschrift (Chrom) auf max. `lines` Zeilen umbrechen, Schrift verkleinern bis es passt */
function fitHead(ctx, s, maxW, size, lines = 2) {
  for (let sz = size; sz >= 30; sz -= 2) {
    setFont(ctx, sz, 900, HEAD);
    const l = wrapWords(ctx, s, maxW);
    if (l.length <= lines && l.every((x) => ctx.measureText(x).width <= maxW)) return { lines: l, size: sz };
  }
  setFont(ctx, 30, 900, HEAD);
  return { lines: wrapWords(ctx, s, maxW).slice(0, lines), size: 30 };
}

// ------------------------------------------------------------------ Bilder
function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    const t = setTimeout(() => resolve(null), 10000);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = src;
  });
}
/** Logos haben weißen Hintergrund → vom Rand her freistellen (Flutfüllung über helle, ungesättigte Pixel, weicher Rand) */
function cutout(img) {
  const s = Math.min(1, 700 / Math.max(img.width, img.height));
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  let data;
  try { data = ctx.getImageData(0, 0, w, h); } catch { return img; } // fremde Herkunft → unverändert
  const d = data.data;
  if (d[3] < 250) return img; // Ecke schon transparent → bereits freigestellt
  const light = (i) => { const r = d[i], g = d[i + 1], b = d[i + 2]; return Math.min(r, g, b) > 205 && Math.max(r, g, b) - Math.min(r, g, b) < 28; };
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (!light(p * 4)) continue;
    seen[p] = 2;
    const x = p % w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (p >= w) stack.push(p - w);
    if (p < w * (h - 1)) stack.push(p + w);
  }
  for (let p = 0; p < w * h; p++) {
    if (seen[p] === 2) { d[p * 4 + 3] = 0; continue; }
    // Kante: Nachbar freigestellt → halbtransparent, je heller desto durchsichtiger
    const x = p % w;
    const edge = (x > 0 && seen[p - 1] === 2) || (x < w - 1 && seen[p + 1] === 2) || (p >= w && seen[p - w] === 2) || (p < w * (h - 1) && seen[p + w] === 2);
    if (edge) { const m = Math.min(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]); d[p * 4 + 3] = Math.max(60, Math.min(255, (255 - m) * 3)); }
  }
  ctx.putImageData(data, 0, 0);
  return cv;
}
function drawLogo(ctx, img, cx, cy, size, glow = true) {
  if (!img) return false;
  const s = Math.min(size / img.width, size / img.height);
  ctx.save();
  if (glow) { ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12; }
  ctx.drawImage(img, cx - (img.width * s) / 2, cy - (img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
  return true;
}

// ------------------------------------------------------------------ Hintergrund wie der Banner
function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function background(ctx, seed = 7) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#03080a"); g.addColorStop(0.45, "#0c1c21"); g.addColorStop(1, "#050c0e");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Facetten: Dreiecksnetz mit leicht unterschiedlicher Helligkeit
  const r = rng(seed), step = 180;
  const pts = [];
  for (let y = -1; y <= H / step + 1; y++) {
    pts.push([]);
    for (let x = -1; x <= W / step + 1; x++) pts[pts.length - 1].push([x * step + (r() - 0.5) * 120, y * step + (r() - 0.5) * 120]);
  }
  ctx.lineWidth = 1.5;
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < pts[j].length - 1; i++) {
    const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i], d = pts[j + 1][i + 1];
    for (const tri of [[a, b, d], [a, d, c]]) {
      ctx.beginPath(); ctx.moveTo(...tri[0]); ctx.lineTo(...tri[1]); ctx.lineTo(...tri[2]); ctx.closePath();
      ctx.fillStyle = `rgba(${110 + r() * 60},${170 + r() * 50},${180 + r() * 40},${0.015 + r() * 0.05})`; ctx.fill();
      ctx.strokeStyle = "rgba(160,210,220,0.05)"; ctx.stroke();
    }
  }
  // Lichtstreifen diagonal (gelbgrün/türkis) mit Glanzpunkten
  const streak = (x0, y0, x1, y1, color, width, alpha) => {
    const lg = ctx.createLinearGradient(x0, y0, x1, y1);
    lg.addColorStop(0, "rgba(0,0,0,0)"); lg.addColorStop(0.5, color); lg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = lg; ctx.lineWidth = width;
    ctx.shadowColor = color; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
  };
  streak(-100, H * 0.95, W * 0.95, -60, C.streak, 3, 0.55);
  streak(W * 0.15, H + 40, W + 120, H * 0.18, C.teal, 2, 0.4);
  streak(-60, H * 0.62, W * 0.55, -40, C.streak, 1.5, 0.3);
  const flare = (x, y, rad) => {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, "rgba(235,255,200,0.35)"); rg.addColorStop(1, "rgba(235,255,200,0)");
    ctx.fillStyle = rg; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  flare(W - 30, H * 0.46, 70); flare(24, H * 0.86, 50);
  // Vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

/** Banner oben (volle Breite oder auf Höhe `h`, seitlich weich auslaufend); liefert die Unterkante */
function banner(ctx, img, h) {
  if (!img) {
    chrome(ctx, "9PINTOUR", W / 2, (h ?? 230) * 0.62, { size: Math.round((h ?? 230) * 0.45), align: "center" });
    return h ?? 230;
  }
  const s = h ? h / img.height : W / img.width;
  const bw = Math.round(img.width * s), bh = Math.round(img.height * s), bx = (W - bw) / 2;
  const cv = document.createElement("canvas");
  cv.width = bw; cv.height = bh;
  const b = cv.getContext("2d");
  b.drawImage(img, 0, 0, bw, bh);
  b.globalCompositeOperation = "destination-in";
  const fade = (x0, y0, x1, y1, stops) => { const g = b.createLinearGradient(x0, y0, x1, y1); stops.forEach(([s2, a]) => g.addColorStop(s2, `rgba(0,0,0,${a})`)); b.fillStyle = g; b.fillRect(0, 0, bw, bh); };
  fade(0, 0, 0, bh, [[0, 1], [0.86, 1], [1, 0]]);
  if (bw < W) fade(0, 0, bw, 0, [[0, 0], [0.14, 1], [0.86, 1], [1, 0]]);
  ctx.drawImage(cv, bx, 0);
  return bh;
}

/** Etikett als schräges Wappen-Band: Rot | Dunkelblau (wie das Logo) */
function kicker(ctx, label, x, y, { live = false, align = "left" } = {}) {
  setFont(ctx, 30, 900, HEAD);
  const tw = ctx.measureText(label).width + (live ? 34 : 0);
  const w = tw + 70, h = 56, k = 18;
  const x0 = align === "center" ? x - w / 2 : x;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
  ctx.beginPath(); ctx.moveTo(x0 + k, y); ctx.lineTo(x0 + w, y); ctx.lineTo(x0 + w - k, y + h); ctx.lineTo(x0, y + h); ctx.closePath();
  const g = ctx.createLinearGradient(x0, y, x0 + w, y + h);
  if (live) { g.addColorStop(0, C.red); g.addColorStop(1, C.red2); }
  else { g.addColorStop(0, C.red); g.addColorStop(0.47, C.red2); g.addColorStop(0.53, C.navy); g.addColorStop(1, C.navy2); }
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  ctx.lineWidth = 2; ctx.strokeStyle = metalGrad(ctx, x0, y, x0, y + h); ctx.stroke();
  if (live) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x0 + 44, y + h / 2, 9, 0, Math.PI * 2); ctx.fill(); }
  text(ctx, label, x0 + 35 + (live ? 34 : 0), y + 40, { size: 30, weight: 900, font: HEAD, color: "#fff" });
  return w;
}

function footer(ctx, note) {
  ctx.fillStyle = metalGrad(ctx, PAD, 0, W - PAD, 0, ["rgba(255,255,255,0)", "rgba(255,255,255,0.35)", "rgba(255,255,255,0.15)", "rgba(255,255,255,0.35)", "rgba(255,255,255,0)"]);
  ctx.fillRect(PAD, H - 92, W - 2 * PAD, 2);
  chrome(ctx, "9PINTOUR.AT", W - PAD, H - 36, { size: 40, align: "right" });
  if (note) text(ctx, note, PAD, H - 42, { size: 24, color: C.muted, maxW: W - 2 * PAD - 330 });
}

/** Info-Kachel: Beschriftung + Wert ("\n" = gewollter Umbruch, max. 2 Zeilen) */
function tile(ctx, x, y, w, h, label, value, accent = C.red) {
  panel(ctx, x, y, w, h, { accent });
  text(ctx, label.toUpperCase(), x + 30, y + 44, { size: 20, weight: 700, color: C.teal });
  const wrap = (size) => { setFont(ctx, size, 700, BODY); return String(value || "–").split("\n").flatMap((part) => wrapWords(ctx, part, w - 60)); };
  let size = 34, lines = wrap(size);
  while (lines.length > 2 && size > 22) { size -= 2; lines = wrap(size); }
  lines.slice(0, 2).forEach((l, i) => text(ctx, l, x + 30, y + 92 + i * (size + 8), { size, weight: 700, maxW: w - 60 }));
}

const seedOf = (p) => [...String(p?.t?.id ?? p?.title ?? "9")].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 100000, 7) + 1;

/** Kacheltext Anmeldung/Startplätze */
function registrationText(p) {
  if (p.registration !== "offen") return "Auf Einladung";
  if (!p.slots) return "Offen –\njetzt anmelden!";
  if (p.slots.free <= 0) return "Ausgebucht";
  return `${p.slots.free} von ${p.slots.total} frei\njetzt anmelden!`;
}

/** Großer Aufruf: freie Startplätze (Chrom-Zahl) + „Jetzt anmelden“ */
function slotsCta(ctx, p, y, h) {
  const open = p.registration === "offen";
  panel(ctx, PAD, y, W - 2 * PAD, h, { c: 26, accent: C.red, fill: "rgba(10,22,48,0.72)" });
  const cy = y + h / 2;
  if (open && p.slots && p.slots.free > 0) {
    chrome(ctx, String(p.slots.free), PAD + 50, cy + 52, { size: 140 });
    setFont(ctx, 140, 900, HEAD);
    const nx = PAD + 50 + ctx.measureText(String(p.slots.free)).width + 36;
    text(ctx, "FREIE STARTPLÄTZE", nx, cy - 14, { size: 34, weight: 900, font: HEAD, color: C.text, maxW: W - PAD - 40 - nx });
    text(ctx, `von ${p.slots.total} · jetzt anmelden auf 9pintour.at`, nx, cy + 30, { size: 26, color: C.teal, maxW: W - PAD - 40 - nx });
  } else {
    const [a, b] = !open ? ["AUF EINLADUNG", "Startplan & Infos auf 9pintour.at"]
      : p.slots && p.slots.free <= 0 ? ["AUSGEBUCHT", "Danke für die vielen Anmeldungen!"] : ["ANMELDUNG OFFEN", "Jetzt Startplatz sichern auf 9pintour.at"];
    chrome(ctx, a, W / 2, cy + 6, { size: 64, align: "center", maxW: W - 2 * PAD - 60 });
    text(ctx, b, W / 2, cy + 52, { size: 26, color: C.teal, align: "center" });
  }
}

// ------------------------------------------------------------------ Erinnerung (1–2 Wochen vorher)
function drawReminder(ctx, p, imgs) {
  background(ctx, seedOf(p) + 5);
  let y = banner(ctx, imgs.banner, null);
  kicker(ctx, p.days_left === 1 ? "MORGEN GEHT'S LOS" : `NOCH ${p.days_left} TAGE`, W / 2, y + 4, { align: "center" });
  y += 70;
  if (drawLogo(ctx, imgs.badge, W / 2, y + 95, 190)) y += 200; else y += 10;
  const f = fitHead(ctx, p.t.name, W - 2 * PAD, 74, 2);
  f.lines.forEach((l) => { y += f.size * 1.02; chrome(ctx, l, W / 2, y, { size: f.size, align: "center" }); });
  y += 44;
  text(ctx, `${fmtDays(p.t.days)}${p.t.location ? ` · ${p.t.location}` : ""}`, W / 2, y, { size: 28, color: C.muted, align: "center", maxW: W - 2 * PAD });
  y += 30;
  const ctaH = 210, tilesH = 150, gap = 24;
  y += Math.max(0, (H - 120 - y - ctaH - gap - tilesH) / 2);
  slotsCta(ctx, p, y, ctaH);
  y += ctaH + gap;
  const tw = (W - 2 * PAD - 24) / 2;
  tile(ctx, PAD, y, tw, tilesH, "Kategorie", p.t.tier, C.navy);
  tile(ctx, PAD + tw + 24, y, tw, tilesH, "Format", p.format.replace(" · ", "\n"), C.red);
  footer(ctx, p.registration === "offen" ? "Anmeldung & Startplan auf" : "Infos & Startplan auf");
}

// ------------------------------------------------------------------ Neues Turnier
function drawNew(ctx, p, imgs) {
  background(ctx, seedOf(p));
  let y = banner(ctx, imgs.banner, null);
  kicker(ctx, p.t.series === "future" ? "NEUES NACHWUCHS-TURNIER" : "NEUES TURNIER", W / 2, y + 4, { align: "center" });
  y += 70;
  if (drawLogo(ctx, imgs.badge, W / 2, y + 115, 230)) y += 236; else y += 20;
  const f = fitHead(ctx, p.t.name, W - 2 * PAD, 76, 2);
  f.lines.forEach((l) => { y += f.size * 1.02; chrome(ctx, l, W / 2, y, { size: f.size, align: "center" }); });
  y += 44;
  text(ctx, p.t.tier.toUpperCase(), W / 2, y, { size: 26, weight: 700, color: C.teal, align: "center" });
  y += 30;
  const tiles = [
    ["Datum", fmtDays(p.t.days).replace(" · ", "\n"), C.red], ["Ort", p.t.location || "folgt", C.navy],
    ["Format", p.format.replace(" · ", "\n"), C.navy], [p.registration === "offen" && p.slots ? "Startplätze" : "Anmeldung", registrationText(p), C.red],
  ];
  const tw = (W - 2 * PAD - 24) / 2, gap = 22;
  const avail = H - 120 - y;
  const th = Math.min(170, (avail - gap) / 2);
  y += Math.max(0, (avail - 2 * th - gap) / 2);
  tiles.forEach(([l, v, a], i) => tile(ctx, PAD + (i % 2) * (tw + 24), y + Math.floor(i / 2) * (th + gap), tw, th, l, v, a));
  footer(ctx, "Infos & Startplan auf");
}

// ------------------------------------------------------------------ Turnierstart
function drawLive(ctx, p, imgs) {
  background(ctx, seedOf(p) + 3);
  let y = banner(ctx, imgs.banner, null);
  kicker(ctx, "HEUTE LIVE", W / 2, y + 4, { live: true, align: "center" });
  y += 70;
  if (drawLogo(ctx, imgs.badge, W / 2, y + 100, 200)) y += 210;
  const f = fitHead(ctx, p.t.name, W - 2 * PAD, 74, 2);
  f.lines.forEach((l) => { y += f.size * 1.02; chrome(ctx, l, W / 2, y, { size: f.size, align: "center" }); });
  y += 46;
  text(ctx, `${dayLong(p.day)}${p.t.location ? ` · ${p.t.location}` : ""}`, W / 2, y, { size: 30, color: C.muted, align: "center", maxW: W - 2 * PAD });
  y += 34;
  const stats = [
    p.teams > 1 ? ["Mannschaften", String(p.teams)] : null,
    p.starters ? ["Starter", String(p.starters)] : null,
    p.t.days.length > 1 ? ["Spieltage", String(p.t.days.length)] : null,
    p.venues.length > 1 ? ["Spielorte", String(p.venues.length)] : null,
  ].filter(Boolean).slice(0, 3);
  const blockH = (p.first_start ? 172 : 0) + (stats.length ? 172 : 0) + (p.livestream ? 96 : 0);
  y += Math.max(0, (H - 120 - y - blockH) / 2);
  if (p.first_start) {
    panel(ctx, PAD, y, W - 2 * PAD, 150, { c: 26, accent: C.red });
    text(ctx, "ERSTER START", PAD + 50, y + 88, { size: 26, weight: 700, color: C.teal });
    chrome(ctx, `${p.first_start} UHR`, W - PAD - 40, y + 108, { size: 92, align: "right" });
    y += 172;
  }
  if (stats.length) {
    const sw = (W - 2 * PAD - (stats.length - 1) * 22) / stats.length;
    stats.forEach(([l, v], i) => {
      const x = PAD + i * (sw + 22);
      panel(ctx, x, y, sw, 150);
      chrome(ctx, v, x + sw / 2, y + 90, { size: 70, align: "center" });
      text(ctx, l.toUpperCase(), x + sw / 2, y + 128, { size: 20, weight: 700, color: C.muted, align: "center" });
    });
    y += 172;
  }
  if (p.livestream && y < H - 220) {
    panel(ctx, PAD, y, W - 2 * PAD, 96, { accent: C.red });
    text(ctx, "▶ LIVESTREAM", PAD + 34, y + 60, { size: 26, weight: 900, font: HEAD, color: "#ff5a5a" });
    text(ctx, p.livestream.replace(/^https?:\/\/(www\.)?/, ""), W - PAD - 30, y + 60, { size: 28, weight: 700, align: "right", maxW: W - 2 * PAD - 340 });
  }
  footer(ctx, p.t.series === "future" ? "Gut Holz unserem Nachwuchs! Live-Ergebnisse:" : "Gut Holz! Live-Ergebnisse auf");
}

// ------------------------------------------------------------------ Wertungen (Zwischenstand, Endergebnis, Rangliste)
const ROW_MAX = 88, ROW_MIN = 62, GROUP_H = 58, GROUP_GAP = 18;
const groupHeight = (g, rowH = ROW_MIN) => GROUP_H + Math.max(1, g.rows.length) * rowH + GROUP_GAP;
const rowHeightFor = (groups, avail) => {
  const rows = groups.reduce((s, g) => s + Math.max(1, g.rows.length), 0) || 1;
  const fixed = groups.length * (GROUP_H + GROUP_GAP);
  return Math.max(ROW_MIN, Math.min(ROW_MAX, Math.floor((avail - fixed) / rows)));
};
/** Gruppen auf Seiten verteilen (Gruppe wird nicht geteilt) */
function paginate(groups, avail) {
  const pages = [];
  let cur = [], h = 0;
  for (const g of groups) {
    const gh = groupHeight(g);
    if (cur.length && h + gh > avail) { pages.push(cur); cur = []; h = 0; }
    cur.push(g); h += gh;
  }
  if (cur.length) pages.push(cur);
  return pages.length ? pages : [[]];
}

const MEDALS = [METAL.gold, METAL.silver, METAL.bronze];
function rankRow(ctx, r, x, y, w, i, rowH) {
  const k = Math.max(0.85, rowH / ROW_MAX);
  const h = rowH - 8, top = y + 4, cy = y + rowH / 2;
  panel(ctx, x, top, w, h, { c: 14, fill: i % 2 ? C.glass2 : C.glass });
  // Platz als schräges Metallschild (Gold/Silber/Bronze wie die Kategorie-Abzeichen)
  const m = MEDALS[r.rank - 1];
  const bw = 64, sk = 12;
  ctx.beginPath(); ctx.moveTo(x + sk, top); ctx.lineTo(x + bw + sk, top); ctx.lineTo(x + bw, top + h); ctx.lineTo(x, top + h); ctx.closePath();
  ctx.fillStyle = m ? metalGrad(ctx, 0, top, 0, top + h, m) : "rgba(255,255,255,0.08)"; ctx.fill();
  text(ctx, String(r.rank), x + bw / 2 + sk / 2, cy + 11 * k, { size: Math.round(32 * k), weight: 900, font: HEAD, align: "center", color: m ? "#1a1a1a" : C.text });
  const big = Math.round(32 * k), small = Math.round(21 * Math.max(0.9, k));
  const nx = x + bw + 30, nameW = w - (bw + 30) - 270;
  const lineTop = cy - small * 0.3, lineBot = cy + big * 0.62 + 4;
  if (r.club) {
    text(ctx, r.name, nx, lineTop, { size: big, weight: 700, maxW: nameW });
    text(ctx, r.club, nx, lineBot, { size: small, color: C.muted, maxW: nameW });
  } else text(ctx, r.name, nx, cy + big * 0.36, { size: big, weight: 700, maxW: nameW });
  const vx = x + w - 26, metal = m ?? METAL.chrome;
  if (r.extra) {
    chrome(ctx, r.value, vx, lineTop + 2, { size: big + 2, align: "right", metal });
    text(ctx, r.extra, vx, lineBot, { size: small, weight: 700, color: C.teal, align: "right" });
  } else chrome(ctx, r.value, vx, cy + big * 0.38, { size: big + 2, align: "right", metal });
}

const BANNER_SMALL = 190;
/** Kopf der Wertungsseiten: kleiner Banner, Abzeichen links, Etikett + Turniername + Unterzeile. Liefert y. */
function groupsHeader(ctx, p, imgs, label, sub) {
  let y = banner(ctx, imgs.banner, BANNER_SMALL) + 6;
  const has = !!imgs.badge;
  if (has) drawLogo(ctx, imgs.badge, PAD + 80, y + 86, 165);
  const x = has ? PAD + 190 : PAD, maxW = W - PAD - x;
  kicker(ctx, label, x, y);
  y += 56;
  const f = fitHead(ctx, p.t.name, maxW, 60, 2);
  f.lines.forEach((l) => { y += f.size * 1.02; chrome(ctx, l, x, y, { size: f.size }); });
  if (sub) { y += 40; text(ctx, sub, x, y, { size: 26, color: C.muted, maxW }); }
  return Math.max(y, has ? BANNER_SMALL + 6 + 172 : 0) + 26;
}

function drawGroupsPage(ctx, p, imgs, { label, sub, groups, note }) {
  background(ctx, seedOf(p) + groups.length);
  let y = groupsHeader(ctx, p, imgs, label, sub);
  const rowH = rowHeightFor(groups, H - 120 - y);
  for (const g of groups) {
    text(ctx, g.name.toUpperCase(), PAD, y + 38, { size: 30, weight: 900, font: HEAD, color: C.teal });
    if (g.total && g.total > g.rows.length) text(ctx, `${g.total} gewertet`, W - PAD, y + 38, { size: 21, color: C.muted, align: "right" });
    y += GROUP_H;
    if (!g.rows.length) { text(ctx, "noch keine Ergebnisse", PAD, y + 44, { size: 26, color: C.muted }); y += rowH; }
    g.rows.forEach((r, i) => { rankRow(ctx, r, PAD, y, W - 2 * PAD, i, rowH); y += rowH; });
    y += GROUP_GAP;
  }
  footer(ctx, note);
}

/** Seiten eines Wertungs-Beitrags (je Seite ein Bild); headerY = gemessene Kopfhöhe */
function pagesFor(post, headerY) {
  const p = post.payload;
  const avail = H - 120 - headerY;
  if (post.kind === "standings") {
    const pages = paginate(p.groups, avail);
    return pages.map((groups, i) => ({ label: `ZWISCHENSTAND${pages.length > 1 ? ` ${i + 1}/${pages.length}` : ""}`, sub: `nach Spieltag ${p.day_no} · ${dayShort(p.day)}`, groups, note: "Live-Ergebnisse auf" }));
  }
  if (post.kind === "results") {
    const pages = paginate(p.groups, avail);
    const out = pages.map((groups, i) => ({ label: `ENDERGEBNIS${pages.length > 1 ? ` ${i + 1}/${pages.length}` : ""}`, sub: `${p.t.tier} · ${fmtDays(p.t.days)}`, groups, note: p.participants ? `${p.participants} Teilnehmer · alle Ergebnisse auf` : "Alle Ergebnisse auf" }));
    if (p.ranking?.groups?.some((g) => g.rows.length)) out.push({ label: `TOUR-RANGLISTE ${p.ranking.season}`, sub: `Stand nach ${p.t.name}`, groups: p.ranking.groups, note: "Komplette Rangliste auf" });
    return out.slice(0, 10);
  }
  return [null];
}

// ------------------------------------------------------------------ Service-Post (von Hand)
function drawService(ctx, p, imgs) {
  background(ctx, seedOf(p));
  let y = banner(ctx, imgs.banner, null);
  kicker(ctx, "SERVICE-INFO", PAD, y + 4);
  y += 70;
  const f = fitHead(ctx, p.title, W - 2 * PAD, 72, 2);
  f.lines.forEach((l) => { y += f.size * 1.02; chrome(ctx, l, PAD, y, { size: f.size }); });
  if (p.subtitle) { y += 48; text(ctx, p.subtitle, PAD, y, { size: 30, color: C.muted, maxW: W - 2 * PAD }); }
  const blocks = String(p.body ?? "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const important = b.startsWith("!");
    return { important, rows: (important ? b.slice(1).trim() : b).split("\n").map((l) => l.trim()).filter(Boolean) };
  });
  const top = y + 40, bottom = H - 120, innerW = W - 2 * PAD - 70;
  const layout = (size) => {
    setFont(ctx, size, 400, BODY);
    const lh = Math.round(size * 1.35);
    let h = 0;
    const out = blocks.map((b) => {
      const lines = b.rows.flatMap((r) => {
        const bullet = /^[•\-–]\s*/.test(r);
        return wrapWords(ctx, r.replace(/^[•\-–]\s*/, ""), innerW - (bullet ? 36 : 0)).map((l, i) => ({ text: l, bullet: bullet && i === 0, indent: bullet }));
      });
      const bh = lines.length * lh + 52;
      h += bh + 20;
      return { ...b, lines, bh };
    });
    return { out, h: h - 20, lh };
  };
  let size = 36, L = layout(size);
  while (size > 20 && L.h > bottom - top) { size -= 1; L = layout(size); }
  y = top;
  for (const b of L.out) {
    panel(ctx, PAD, y, W - 2 * PAD, b.bh, { accent: b.important ? C.red : C.navy, fill: b.important ? "rgba(120,16,20,0.45)" : C.glass });
    let ly = y + 26 + size;
    for (const l of b.lines) {
      if (l.bullet) { ctx.fillStyle = C.teal; ctx.beginPath(); ctx.arc(PAD + 46, ly - size * 0.33, size * 0.16, 0, Math.PI * 2); ctx.fill(); }
      text(ctx, l.text, PAD + 36 + (l.indent ? 36 : 0), ly, { size, weight: b.important ? 700 : 400 });
      ly += L.lh;
    }
    y += b.bh + 20;
  }
  footer(ctx, "Turniere außerhalb der Saison");
}

// ------------------------------------------------------------------ Ausgabe
const toJpeg = (cv) => new Promise((res, rej) => { try { cv.toBlob((b) => (b ? res(b) : rej(new Error("leer"))), "image/jpeg", 0.9); } catch (e) { rej(e); } });

async function fonts() {
  await Promise.all([document.fonts?.load(`italic 900 70px "Exo 2"`), document.fonts?.load(`italic 800 30px "Exo 2"`), document.fonts?.load(`700 30px Inter`), document.fonts?.load(`400 24px Inter`)].filter(Boolean)).catch(() => {});
}

function drawPage(ctx, post, page, imgs) {
  const p = post.payload;
  switch (post.kind) {
    case "new": return drawNew(ctx, p, imgs);
    case "reminder": return drawReminder(ctx, p, imgs);
    case "live": return drawLive(ctx, p, imgs);
    case "service": return drawService(ctx, p, imgs);
    default: return drawGroupsPage(ctx, p, imgs, page);
  }
}

/** alle Bilder eines Beitrags als JPEG-Blobs (Zwischenstand/Ergebnis ggf. mehrere → Karussell) */
export async function renderSocialImages(post) {
  await fonts();
  const brand = post.payload?.t?.brand ?? post.payload?.brand ?? {};
  const [bannerImg, badgeImg] = await Promise.all([loadImage(brand.banner), loadImage(brand.badge)]);
  const imgs = { banner: bannerImg, badge: badgeImg ? cutout(badgeImg) : null };
  const probe = document.createElement("canvas").getContext("2d");
  const headerY = post.payload?.t && ["standings", "results"].includes(post.kind) ? groupsHeader(probe, post.payload, imgs, "X", "x") : 0;
  const out = [];
  for (const page of pagesFor(post, headerY)) {
    const draw = (withImgs) => {
      const cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      drawPage(cv.getContext("2d"), post, page, withImgs ? imgs : {});
      return cv;
    };
    // Bild ohne CORS-Freigabe „verschmutzt“ das Canvas → dann ohne Bilder
    try { out.push(await toJpeg(draw(true))); } catch { out.push(await toJpeg(draw(false))); }
  }
  return out;
}

// ------------------------------------------------------------------ Teilen-Karten (Story 1080 × 1920) für Spieler
const STORY_H = 1920;
async function brandImages(brand) {
  const [b, g, p] = await Promise.all([loadImage(brand?.banner), loadImage(brand?.badge), loadImage(brand?.photo)]);
  return { banner: b, badge: g ? cutout(g) : null, photo: p };
}
async function renderStory(draw) {
  await fonts();
  H = STORY_H;
  try {
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    draw(cv.getContext("2d"));
    return await toJpeg(cv);
  } finally { H = 1350; }
}
/** großer Stat-Block: Wert in Chrom, Beschriftung darunter */
function statTile(ctx, x, y, w, h, label, value, accent) {
  panel(ctx, x, y, w, h, { accent });
  chrome(ctx, value, x + w / 2, y + h / 2 + 18, { size: 64, align: "center", maxW: w - 40 });
  text(ctx, label.toUpperCase(), x + w / 2, y + h - 26, { size: 20, weight: 700, color: C.teal, align: "center", maxW: w - 30 });
}
function circlePhoto(ctx, img, cx, cy, r, name) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = "#102229"; ctx.fill(); ctx.clip();
  if (img) {
    const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
    ctx.drawImage(img, cx - (img.width * s) / 2, cy - r, img.width * s, img.height * s);
  } else {
    const ini = String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    chrome(ctx, ini, cx, cy + r * 0.28, { size: Math.round(r * 0.8), align: "center" });
  }
  ctx.restore();
  ctx.lineWidth = 8; ctx.strokeStyle = metalGrad(ctx, cx - r, cy - r, cx + r, cy + r); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
}

/**
 * „Meine Platzierung“ – d: { player, club, tournament, tier, date, position, total, group, score, points, voll, abr, feh, future }
 * brand: { banner, badge }
 */
export async function renderPlacementCard(d, brand) {
  const imgs = await brandImages(brand);
  return renderStory((ctx) => {
    background(ctx, [...String(d.tournament)].length * 13 + d.position);
    let y = banner(ctx, imgs.banner, null);
    kicker(ctx, "MEINE PLATZIERUNG", W / 2, y + 4, { align: "center" });
    y += 76;
    if (drawLogo(ctx, imgs.badge, W / 2, y + 120, 240)) y += 250;
    const f = fitHead(ctx, d.tournament, W - 2 * PAD, 70, 2);
    f.lines.forEach((l) => { y += f.size * 1.02; chrome(ctx, l, W / 2, y, { size: f.size, align: "center" }); });
    y += 44;
    text(ctx, [d.tier, d.date].filter(Boolean).join(" · "), W / 2, y, { size: 28, color: C.muted, align: "center", maxW: W - 2 * PAD });
    // große Platzierung in Gold/Silber/Bronze
    y += 300;
    chrome(ctx, `${d.position}.`, W / 2, y, { size: 300, align: "center", metal: MEDALS[d.position - 1] ?? METAL.chrome });
    y += 70;
    text(ctx, `PLATZ${d.total ? ` VON ${d.total}` : ""}${d.group ? ` · ${String(d.group).toUpperCase()}` : ""}`, W / 2, y, { size: 34, weight: 900, font: HEAD, color: C.teal, align: "center" });
    y += 110;
    chrome(ctx, d.player, W / 2, y, { size: 66, align: "center", maxW: W - 2 * PAD });
    if (d.club) { y += 52; text(ctx, d.club, W / 2, y, { size: 30, color: C.muted, align: "center", maxW: W - 2 * PAD }); }
    y += 60;
    const tw = (W - 2 * PAD - 24) / 2, th = 170;
    const tiles = [
      ["Kegel", d.score != null ? String(d.score) : "–", C.red],
      [d.future ? "Future-Punkte" : "Tour-Punkte", d.points ? `+${d.points}` : "0", C.navy],
      ["Volle / Abräumen", d.voll != null && d.abr != null ? `${d.voll} / ${d.abr}` : "–", C.navy],
      ["Fehlwürfe", d.feh != null ? String(d.feh) : "–", C.red],
    ];
    y = Math.min(y, H - 130 - 2 * th - 24);
    tiles.forEach(([l, v, a], i) => statTile(ctx, PAD + (i % 2) * (tw + 24), y + Math.floor(i / 2) * (th + 24), tw, th, l, v, a));
    footer(ctx, "Alle Ergebnisse auf");
  });
}

/**
 * „Spielerprofil“ – d: { player, club, number, season, rank, points, tournaments, best_score, avg_score, best_position, future }
 * brand: { banner, badge, photo }
 */
export async function renderProfileCard(d, brand) {
  const imgs = await brandImages(brand);
  return renderStory((ctx) => {
    background(ctx, [...String(d.player)].length * 17);
    let y = banner(ctx, imgs.banner, null);
    kicker(ctx, d.future ? "9PINFUTURE · SPIELERPROFIL" : "SPIELERPROFIL", W / 2, y + 4, { align: "center" });
    y += 86;
    circlePhoto(ctx, imgs.photo, W / 2, y + 190, 190, d.player);
    if (imgs.badge) drawLogo(ctx, imgs.badge, W / 2 + 200, y + 330, 150);
    y += 400;
    y += 80;
    chrome(ctx, d.player, W / 2, y, { size: 84, align: "center", maxW: W - 2 * PAD });
    y += 56;
    text(ctx, [d.club, d.number ? `#${d.number}` : null].filter(Boolean).join(" · "), W / 2, y, { size: 32, color: C.muted, align: "center", maxW: W - 2 * PAD });
    y += 70;
    if (d.season) { text(ctx, `SAISON ${d.season}`.toUpperCase(), W / 2, y, { size: 28, weight: 900, font: HEAD, color: C.teal, align: "center" }); y += 40; }
    const tiles = [
      [d.future ? "Future-Rangliste" : "Tour-Rangliste", d.rank ? `${d.rank}.` : "–", C.red],
      [d.future ? "Punkte" : "Tour-Punkte", String(d.points ?? 0), C.navy],
      ["Turniere", String(d.tournaments ?? 0), C.navy],
      ["Bestes Ergebnis", d.best_score ? `${d.best_score}` : "–", C.red],
      ["Ø Kegel", d.avg_score ? `${Math.round(d.avg_score)}` : "–", C.red],
      ["Beste Platzierung", d.best_position ? `${d.best_position}.` : "–", C.navy],
    ];
    const tw = (W - 2 * PAD - 24) / 2, th = 170, gap = 24;
    y += Math.max(10, (H - 130 - y - 3 * th - 2 * gap) / 2);
    tiles.forEach(([l, v, a], i) => statTile(ctx, PAD + (i % 2) * (tw + gap), y + Math.floor(i / 2) * (th + gap), tw, th, l, v, a));
    footer(ctx, "Turniere, Ranglisten & Profile auf");
  });
}

/** Bild teilen (Handy: Teilen-Menü mit WhatsApp/Instagram …), sonst herunterladen. Liefert "geteilt" | "heruntergeladen" | "abgebrochen". */
export async function shareOrDownload(blob, filename, title, text) {
  const file = new File([blob], filename, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title, ...(text ? { text } : {}) }); return "geteilt"; } catch (e) { if (e?.name === "AbortError") return "abgebrochen"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return "heruntergeladen";
}
