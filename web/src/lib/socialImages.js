// Social-Media-Agent: Beitragsbilder 1080 × 1350 (4:5, Instagram/Facebook) im Design der 9-Pin Tour, gezeichnet mit Canvas.
// Daten kommen fertig vom Server (post.payload). Ausgabe JPEG (Instagram verlangt JPEG).
// Gleicher Code im Admin (Vorschau/Freigabe) und auf der Zeichen-Seite für den Cloudflare-Browser (vollautomatisch).
import "@fontsource/inter/400.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/900.css";

const W = 1080, H = 1350, PAD = 60;
const BODY = "Inter, sans-serif";
const BASE = {
  bg1: "#0b1220", bg2: "#16233b", card: "rgba(255,255,255,0.06)", card2: "rgba(255,255,255,0.03)", line: "rgba(255,255,255,0.12)",
  text: "#eef2f8", muted: "#9aa7bb", dim: "#64748b", gold: "#f5b82e", silver: "#cbd5e1", bronze: "#d08b4f", red: "#ef4444",
};
// Akzentfarben: Tour blau/gold, 9PinFuture grün
const THEME = {
  standard: { accent: "#f5b82e", accent2: "#3b7be0", soft: "rgba(245,184,46,0.16)", label: "9-PIN TOUR" },
  future: { accent: "#34d399", accent2: "#10b981", soft: "rgba(52,211,153,0.16)", label: "9PINFUTURE" },
};
const themeOf = (p) => THEME[p?.t?.series === "future" ? "future" : "standard"];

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

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function box(ctx, x, y, w, h, r, fill) { ctx.fillStyle = fill; rr(ctx, x, y, w, h, r); ctx.fill(); }

function text(ctx, s, x, y, { size = 28, weight = 400, color = BASE.text, align = "left", maxW } = {}) {
  let sz = size;
  ctx.font = `${weight} ${sz}px ${BODY}`;
  if (maxW) while (sz > 12 && ctx.measureText(s).width > maxW) { sz -= 1; ctx.font = `${weight} ${sz}px ${BODY}`; }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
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

/** Überschrift auf max. `lines` Zeilen umbrechen, Schrift verkleinern bis es passt */
function fitBlock(ctx, s, maxW, size, lines = 2, weight = 900) {
  for (let sz = size; sz >= 28; sz -= 2) {
    ctx.font = `${weight} ${sz}px ${BODY}`;
    const l = wrapWords(ctx, s, maxW);
    if (l.length <= lines && l.every((x) => ctx.measureText(x).width <= maxW)) return { lines: l, size: sz };
  }
  ctx.font = `${weight} 28px ${BODY}`;
  return { lines: wrapWords(ctx, s, maxW).slice(0, lines), size: 28 };
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    const t = setTimeout(() => resolve(null), 8000);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = src;
  });
}
function logo(ctx, img, cx, cy, size) {
  if (!img) return false;
  const s = Math.min(size / img.width, size / img.height);
  ctx.drawImage(img, cx - (img.width * s) / 2, cy - (img.height * s) / 2, img.width * s, img.height * s);
  return true;
}

/** Hintergrund: dunkles Blau mit Kegelbahn-Linien und Akzentlinie oben */
function background(ctx, th) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, BASE.bg1); g.addColorStop(1, BASE.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Bahnen (perspektivisch zum Fluchtpunkt oben)
  ctx.strokeStyle = "rgba(255,255,255,0.03)"; ctx.lineWidth = 3;
  for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 18, -40); ctx.lineTo(W / 2 + i * 260, H); ctx.stroke(); }
  // Lichtkegel in Akzentfarbe
  const r = ctx.createRadialGradient(W - 120, 120, 10, W - 120, 120, 620);
  r.addColorStop(0, th.soft); r.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  const a = ctx.createLinearGradient(0, 0, W, 0);
  a.addColorStop(0, th.accent); a.addColorStop(1, th.accent2);
  ctx.fillStyle = a; ctx.fillRect(0, 0, W, 10);
}

/** Etikett oben links (z. B. „NEUES TURNIER“), liefert die Breite */
function pill(ctx, label, x, y, { fill, color = BASE.bg1, size = 26, dot } = {}) {
  ctx.font = `900 ${size}px ${BODY}`;
  const w = ctx.measureText(label).width + 48 + (dot ? 30 : 0);
  box(ctx, x, y, w, size + 30, (size + 30) / 2, fill);
  if (dot) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + 32, y + (size + 30) / 2, 9, 0, Math.PI * 2); ctx.fill(); }
  text(ctx, label, x + 24 + (dot ? 30 : 0), y + size + 6, { size, weight: 900, color });
  return w;
}

/** Kopf: Serie + Kategorie, Turniername groß, Unterzeile; Logo rechts. Liefert y unter dem Kopf. */
function header(ctx, th, p, imgs, kicker, sub) {
  const lg = imgs.get(p.t?.logo);
  const right = lg ? 230 : 0;
  text(ctx, `${th.label}${kicker ? `  ·  ${kicker}` : ""}`.toUpperCase(), PAD, PAD + 44, { size: 26, weight: 900, color: th.accent, maxW: W - 2 * PAD - right });
  const f = fitBlock(ctx, p.t?.name ?? "", W - 2 * PAD - right, 70, 2);
  let y = PAD + 66;
  f.lines.forEach((l) => { y += f.size * 1.08; text(ctx, l, PAD, y, { size: f.size, weight: 900 }); });
  if (sub) { y += 52; text(ctx, sub, PAD, y, { size: 30, color: BASE.muted, maxW: W - 2 * PAD - right }); }
  if (lg) logo(ctx, lg, W - PAD - 100, PAD + 120, 200);
  return Math.max(y, lg ? PAD + 240 : 0) + 44;
}

function footer(ctx, th, note) {
  ctx.fillStyle = BASE.line; ctx.fillRect(PAD, H - 96, W - 2 * PAD, 2);
  text(ctx, "9PINTOUR.AT", W - PAD, H - 44, { size: 34, weight: 900, align: "right", color: BASE.text });
  if (note) text(ctx, note, PAD, H - 46, { size: 24, color: BASE.muted, maxW: W - 2 * PAD - 300 });
}

/** Info-Kachel: kleine Beschriftung + Wert (max. 2 Zeilen) */
function tile(ctx, th, x, y, w, h, label, value) {
  box(ctx, x, y, w, h, 24, BASE.card);
  text(ctx, label.toUpperCase(), x + 28, y + 44, { size: 20, weight: 700, color: th.accent });
  // "\n" = gewollter Zeilenumbruch, sonst automatisch umbrechen (max. 2 Zeilen)
  const wrap = () => String(value || "–").split("\n").flatMap((part) => wrapWords(ctx, part, w - 56));
  let size = 34;
  ctx.font = `700 ${size}px ${BODY}`;
  let lines = wrap();
  while (lines.length > 2 && size > 22) { size -= 2; ctx.font = `700 ${size}px ${BODY}`; lines = wrap(); }
  lines.slice(0, 2).forEach((l, i) => text(ctx, l, x + 28, y + 92 + i * (size + 8), { size, weight: 700, maxW: w - 56 }));
}

// ------------------------------------------------------------------ Neues Turnier
function drawNew(ctx, p, imgs) {
  const th = themeOf(p);
  background(ctx, th);
  pill(ctx, p.t.series === "future" ? "NEUES NACHWUCHS-TURNIER" : "NEUES TURNIER", PAD, PAD, { fill: th.accent });
  const lg = imgs.get(p.t.logo);
  let y = PAD + 120;
  if (lg) { logo(ctx, lg, W / 2, y + 150, 300); y += 330; }
  else {
    // ohne Logo: großes Serien-Emblem
    text(ctx, th.label, W / 2, y + 150, { size: 120, weight: 900, color: "rgba(255,255,255,0.07)", align: "center", maxW: W - 2 * PAD });
    y += 230;
  }
  const f = fitBlock(ctx, p.t.name, W - 2 * PAD, 78, 2);
  f.lines.forEach((l) => { y += f.size * 1.1; text(ctx, l, W / 2, y, { size: f.size, weight: 900, align: "center" }); });
  y += 50;
  text(ctx, p.t.tier.toUpperCase(), W / 2, y, { size: 30, weight: 900, color: th.accent, align: "center" });
  y += 40;
  const tiles = [
    ["Datum", fmtDays(p.t.days).replace(" · ", "\n")], ["Ort", p.t.location || "folgt"],
    ["Format", p.format.replace(" · ", "\n")], ["Anmeldung", p.registration === "offen" ? "Offen – jetzt anmelden!" : "Auf Einladung"],
  ];
  const tw = (W - 2 * PAD - 24) / 2;
  const avail = H - 140 - y;
  const rows = Math.ceil(tiles.length / 2);
  const gap = 24, th2 = Math.min(190, (avail - (rows - 1) * gap) / rows);
  y += Math.max(0, (avail - rows * th2 - (rows - 1) * gap) / 2); // restlichen Platz gleichmäßig verteilen
  tiles.forEach(([l, v], i) => tile(ctx, th, PAD + (i % 2) * (tw + 24), y + Math.floor(i / 2) * (th2 + gap), tw, th2, l, v));
  footer(ctx, th, "Infos & Startplan auf");
}

// ------------------------------------------------------------------ Turnierstart
function drawLive(ctx, p, imgs) {
  const th = themeOf(p);
  background(ctx, th);
  pill(ctx, "HEUTE LIVE", PAD, PAD, { fill: BASE.red, color: "#fff", dot: true });
  const lg = imgs.get(p.t.logo);
  let y = PAD + 120;
  if (lg) { logo(ctx, lg, W / 2, y + 130, 260); y += 290; } else y += 60;
  const f = fitBlock(ctx, p.t.name, W - 2 * PAD, 78, 2);
  f.lines.forEach((l) => { y += f.size * 1.1; text(ctx, l, W / 2, y, { size: f.size, weight: 900, align: "center" }); });
  y += 50;
  text(ctx, `${dayLong(p.day)}${p.t.location ? ` · ${p.t.location}` : ""}`, W / 2, y, { size: 32, color: BASE.muted, align: "center", maxW: W - 2 * PAD });
  y += 50;
  // großer Startzeitpunkt
  if (p.first_start) {
    box(ctx, PAD, y, W - 2 * PAD, 170, 28, th.soft);
    text(ctx, "ERSTER START", W / 2, y + 56, { size: 24, weight: 900, color: th.accent, align: "center" });
    text(ctx, `${p.first_start} Uhr`, W / 2, y + 138, { size: 80, weight: 900, align: "center" });
    y += 200;
  }
  const stats = [
    p.teams > 1 ? ["Mannschaften", String(p.teams)] : null,
    p.starters ? ["Starter", String(p.starters)] : null,
    p.t.days.length > 1 ? ["Spieltage", String(p.t.days.length)] : null,
    p.venues.length > 1 ? ["Spielorte", String(p.venues.length)] : null,
  ].filter(Boolean).slice(0, 3);
  if (stats.length) {
    const sw = (W - 2 * PAD - (stats.length - 1) * 24) / stats.length;
    stats.forEach(([l, v], i) => {
      const x = PAD + i * (sw + 24);
      box(ctx, x, y, sw, 150, 24, BASE.card);
      text(ctx, v, x + sw / 2, y + 86, { size: 64, weight: 900, align: "center" });
      text(ctx, l.toUpperCase(), x + sw / 2, y + 126, { size: 20, weight: 700, color: BASE.muted, align: "center" });
    });
    y += 174;
  }
  if (p.livestream && y < H - 230) {
    box(ctx, PAD, y, W - 2 * PAD, 96, 24, BASE.card);
    text(ctx, "▶ LIVESTREAM", PAD + 28, y + 60, { size: 26, weight: 900, color: BASE.red });
    text(ctx, p.livestream.replace(/^https?:\/\/(www\.)?/, ""), W - PAD - 28, y + 60, { size: 28, weight: 700, align: "right", maxW: W - 2 * PAD - 320 });
  }
  footer(ctx, th, p.t.series === "future" ? "Gut Holz unserem Nachwuchs! Live-Ergebnisse:" : "Gut Holz! Live-Ergebnisse auf");
}

// ------------------------------------------------------------------ Wertungen (Zwischenstand, Endergebnis, Rangliste)
const ROW_MAX = 88, ROW_MIN = 64, GROUP_H = 62, GROUP_GAP = 22;
const groupHeight = (g, rowH = ROW_MIN) => GROUP_H + Math.max(1, g.rows.length) * rowH + GROUP_GAP;
/** Zeilenhöhe so, dass die Gruppen einer Seite den Platz füllen (zwischen ROW_MIN und ROW_MAX) */
const rowHeightFor = (groups, avail) => {
  const rows = groups.reduce((s, g) => s + Math.max(1, g.rows.length), 0) || 1;
  const fixed = groups.reduce((s) => s + GROUP_H + GROUP_GAP, 0);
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

const MEDAL = [BASE.gold, BASE.silver, BASE.bronze];
function rankRow(ctx, th, r, x, y, w, i, rowH) {
  const k = rowH / ROW_MAX;
  box(ctx, x, y + 4, w, rowH - 8, 18, i % 2 ? BASE.card2 : BASE.card);
  const cy = y + rowH / 2;
  const m = MEDAL[r.rank - 1];
  ctx.fillStyle = m ?? "rgba(255,255,255,0.10)";
  ctx.beginPath(); ctx.arc(x + 46, cy, 25 * Math.max(0.85, k), 0, Math.PI * 2); ctx.fill();
  text(ctx, String(r.rank), x + 46, cy + 10, { size: 28, weight: 900, align: "center", color: m ? BASE.bg1 : BASE.text });
  const big = Math.round(33 * Math.max(0.85, k)), small = Math.round(22 * Math.max(0.9, k));
  const valueW = 250;
  const nameW = w - 100 - valueW - 20;
  const top = cy - small * 0.35, bottom = cy + big * 0.62 + 4;
  if (r.club) {
    text(ctx, r.name, x + 92, top, { size: big, weight: 700, maxW: nameW });
    text(ctx, r.club, x + 92, bottom, { size: small, color: BASE.muted, maxW: nameW });
  } else text(ctx, r.name, x + 92, cy + big * 0.35, { size: big, weight: 700, maxW: nameW });
  const vColor = r.rank <= 3 ? th.accent : BASE.text;
  if (r.extra) {
    text(ctx, r.value, x + w - 24, top, { size: big, weight: 900, align: "right", color: vColor });
    text(ctx, r.extra, x + w - 24, bottom, { size: small, weight: 700, color: BASE.muted, align: "right" });
  } else text(ctx, r.value, x + w - 24, cy + big * 0.35, { size: big, weight: 900, align: "right", color: vColor });
}

function drawGroupsPage(ctx, p, imgs, { kicker, sub, groups, note }) {
  const th = themeOf(p);
  background(ctx, th);
  let y = header(ctx, th, p, imgs, kicker, sub);
  const rowH = rowHeightFor(groups, H - 130 - y);
  for (const g of groups) {
    text(ctx, g.name.toUpperCase(), PAD, y + 40, { size: 30, weight: 900, color: th.accent });
    if (g.total && g.total > g.rows.length) text(ctx, `${g.total} gewertet`, W - PAD, y + 40, { size: 22, color: BASE.muted, align: "right" });
    y += GROUP_H;
    if (!g.rows.length) { text(ctx, "noch keine Ergebnisse", PAD, y + 46, { size: 26, color: BASE.muted }); y += rowH; }
    g.rows.forEach((r, i) => { rankRow(ctx, th, r, PAD, y, W - 2 * PAD, i, rowH); y += rowH; });
    y += GROUP_GAP;
  }
  footer(ctx, th, note);
}

/** Seiten eines Wertungs-Beitrags (je Seite ein Bild); headerY = gemessene Kopfhöhe */
function pagesFor(post, headerY) {
  const p = post.payload;
  const avail = H - 130 - headerY;
  if (post.kind === "standings") {
    const pages = paginate(p.groups, avail);
    return pages.map((groups, i) => ({ kicker: `Zwischenstand${pages.length > 1 ? ` ${i + 1}/${pages.length}` : ""}`, sub: `nach Spieltag ${p.day_no} · ${dayShort(p.day)}`, groups, note: "Live-Ergebnisse auf" }));
  }
  if (post.kind === "results") {
    const pages = paginate(p.groups, avail);
    const out = pages.map((groups, i) => ({ kicker: `Endergebnis${pages.length > 1 ? ` ${i + 1}/${pages.length}` : ""}`, sub: `${p.t.tier} · ${fmtDays(p.t.days)}`, groups, note: p.participants ? `${p.participants} Teilnehmer · alle Ergebnisse auf` : "Alle Ergebnisse auf" }));
    if (p.ranking?.groups?.some((g) => g.rows.length)) out.push({ kicker: `Tour-Rangliste ${p.ranking.season}`, sub: `Stand nach ${p.t.name}`, groups: p.ranking.groups, note: "Komplette Rangliste auf", ranking: true });
    return out.slice(0, 10);
  }
  return [null];
}

// ------------------------------------------------------------------ Service-Post (von Hand)
function drawService(ctx, p) {
  const th = THEME.standard;
  background(ctx, th);
  pill(ctx, "SERVICE-INFO", PAD, PAD, { fill: th.accent });
  let y = PAD + 110;
  const f = fitBlock(ctx, p.title, W - 2 * PAD, 74, 2);
  f.lines.forEach((l) => { y += f.size * 1.1; text(ctx, l, PAD, y, { size: f.size, weight: 900 }); });
  if (p.subtitle) { y += 52; text(ctx, p.subtitle, PAD, y, { size: 30, color: BASE.muted, maxW: W - 2 * PAD }); }
  const blocks = String(p.body ?? "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const important = b.startsWith("!");
    return { important, rows: (important ? b.slice(1).trim() : b).split("\n").map((l) => l.trim()).filter(Boolean) };
  });
  const top = y + 50, bottom = H - 130, innerW = W - 2 * PAD - 64;
  const layout = (size) => {
    ctx.font = `400 ${size}px ${BODY}`;
    const lh = Math.round(size * 1.35);
    let h = 0;
    const out = blocks.map((b) => {
      const lines = b.rows.flatMap((r) => {
        const bullet = /^[•\-–]\s*/.test(r);
        return wrapWords(ctx, r.replace(/^[•\-–]\s*/, ""), innerW - (bullet ? 36 : 0)).map((l, i) => ({ text: l, bullet: bullet && i === 0, indent: bullet }));
      });
      const bh = lines.length * lh + 52;
      h += bh + 22;
      return { ...b, lines, bh };
    });
    return { out, h: h - 22, lh };
  };
  let size = 36, L = layout(size);
  while (size > 20 && L.h > bottom - top) { size -= 1; L = layout(size); }
  y = top;
  for (const b of L.out) {
    box(ctx, PAD, y, W - 2 * PAD, b.bh, 24, b.important ? th.soft : BASE.card);
    if (b.important) { ctx.fillStyle = th.accent; rr(ctx, PAD, y, 8, b.bh, 4); ctx.fill(); }
    let ly = y + 26 + size;
    for (const l of b.lines) {
      if (l.bullet) { ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(PAD + 42, ly - size * 0.33, size * 0.16, 0, Math.PI * 2); ctx.fill(); }
      text(ctx, l.text, PAD + 32 + (l.indent ? 36 : 0), ly, { size, weight: b.important ? 700 : 400 });
      ly += L.lh;
    }
    y += b.bh + 22;
  }
  footer(ctx, th, "Turniere außerhalb der Saison");
}

// ------------------------------------------------------------------ Ausgabe
const toJpeg = (cv) => new Promise((res, rej) => { try { cv.toBlob((b) => (b ? res(b) : rej(new Error("leer"))), "image/jpeg", 0.9); } catch (e) { rej(e); } });

async function fonts() {
  await Promise.all([document.fonts?.load(`900 70px Inter`), document.fonts?.load(`700 30px Inter`), document.fonts?.load(`400 24px Inter`)].filter(Boolean)).catch(() => {});
}

function drawPage(ctx, post, page, imgs) {
  const p = post.payload;
  switch (post.kind) {
    case "new": return drawNew(ctx, p, imgs);
    case "live": return drawLive(ctx, p, imgs);
    case "service": return drawService(ctx, p);
    default: return drawGroupsPage(ctx, p, imgs, page);
  }
}

/** alle Bilder eines Beitrags als JPEG-Blobs (Zwischenstand/Ergebnis ggf. mehrere → Karussell) */
export async function renderSocialImages(post) {
  await fonts();
  const urls = [post.payload?.t?.logo].filter(Boolean);
  const loaded = await Promise.all(urls.map(loadImage));
  const imgs = new Map(urls.map((u, i) => [u, loaded[i]]));
  // Kopfhöhe einmal messen (Turniername ein- oder zweizeilig, mit/ohne Logo), damit die Gruppen passen
  const probe = document.createElement("canvas").getContext("2d");
  const headerY = post.payload?.t ? header(probe, themeOf(post.payload), post.payload, imgs, "x", "x") : 0;
  const out = [];
  for (const page of pagesFor(post, headerY)) {
    const draw = (withImgs) => {
      const cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      drawPage(cv.getContext("2d"), post, page, withImgs ? imgs : new Map());
      return cv;
    };
    // Logo ohne CORS-Freigabe „verschmutzt“ das Canvas → dann ohne Logo
    try { out.push(await toJpeg(draw(true))); } catch { out.push(await toJpeg(draw(false))); }
  }
  return out;
}

export async function shareOrDownload(blob, filename, title) {
  const file = new File([blob], filename, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return; } catch (e) { if (e?.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
