// Link-Vorschauen (Open Graph): Wird ein Link zu 9pintour.at in WhatsApp, Facebook & Co. geteilt, holt deren Server die Seite
// und liest og:title / og:description / og:image. Die App ist eine Single-Page-App → hier wird die index.html um passende
// Angaben ergänzt (Startseite, Turnier, Spielerprofil). Kostet nur ein paar DB-Abfragen, kein Bildrendern.
import type { Env } from "./env";
import { tierLabel } from "../rules/points";
import { fmtDays, slotsLine, tournamentDays } from "../rules/social";
import { computeSlotStats } from "../rules/slots";
import { toViennaWall } from "../rules/time";

export interface OgMeta { title: string; description: string; image: string | null; url: string; large?: boolean }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (origin: string, u: string | null | undefined) => (!u ? null : /^https?:\/\//.test(u) ? u : `${origin}${u.startsWith("/") ? "" : "/"}${u}`);
const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Vorschau-Angaben in die index.html einsetzen (Titel ersetzen, Meta-Tags vor </head>) */
export function injectMeta(html: string, m: OgMeta): string {
  const tags = [
    `<meta name="description" content="${esc(m.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="9-Pin Tour" />`,
    `<meta property="og:locale" content="de_AT" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    ...(m.image ? [`<meta property="og:image" content="${esc(m.image)}" />`, `<meta name="twitter:image" content="${esc(m.image)}" />`] : []),
    `<meta name="twitter:card" content="${m.large ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${esc(m.title)}" />`,
    `<meta name="twitter:description" content="${esc(m.description)}" />`,
  ].join("\n    ");
  const withTitle = /<title>[\s\S]*?<\/title>/.test(html) ? html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(m.title)}</title>`) : html;
  return withTitle.replace("</head>", `    ${tags}\n  </head>`);
}

async function settingsMap(db: D1Database) {
  const { results } = await db.prepare("SELECT key, value FROM app_settings WHERE key = 'dashboard_banner_url' OR key LIKE 'pdf_logo_%'").all<{ key: string; value: string | null }>();
  return Object.fromEntries(results.map((r) => [r.key, r.value ?? ""])) as Record<string, string>;
}
const TIER_LOGO: Record<string, string> = {
  "Grand Slam": "pdf_logo_grand_slam", "Masters 1000": "pdf_logo_masters_1000", "Masters 500": "pdf_logo_masters_500",
  "Masters 250": "pdf_logo_masters_250", Challenger: "pdf_logo_challenger", Competition: "pdf_logo_competition",
};

const HOME = {
  title: "9-Pin Tour – Kegelturniere außerhalb der Saison",
  description: "Turniere, Startpläne, Live-Ergebnisse und Ranglisten der 9-Pin Tour und der Nachwuchsserie 9PinFuture. Jetzt Startplatz sichern!",
};

/** Vorschau-Angaben zur aufgerufenen Adresse (null = Standard der Startseite) */
export async function metaFor(env: Env, url: URL, now = new Date()): Promise<OgMeta> {
  const origin = url.origin;
  const db = env.DB;
  const s = await settingsMap(db);
  const home: OgMeta = { ...HOME, image: abs(origin, s.dashboard_banner_url || s.pdf_logo_tour), url: `${origin}/`, large: !!s.dashboard_banner_url };

  const tm = url.pathname.match(/^\/tournaments\/([^/]+)\/?$/);
  if (tm && tm[1] !== "new") {
    const t = await db.prepare(
      `SELECT id, name, date, end_date, location, status, tier, series_type, mode, registration_type, logo_url, day_configs, venues, lane_count, slot_duration
         FROM tournaments WHERE id = ? AND deleted_at IS NULL`,
    ).bind(decodeURIComponent(tm[1])).first<{ id: string; name: string; date: string | null; end_date: string | null; location: string | null; status: string; tier: string | null;
      series_type: string; mode: string; registration_type: string; logo_url: string | null; day_configs: string | null; venues: string | null; lane_count: number | null; slot_duration: number | null }>();
    if (!t) return home;
    const parts = [tierLabel(t), fmtDays(tournamentDays(t)), t.location].filter(Boolean).join(" · ");
    let status = "";
    if (t.status === "abgeschlossen") {
      const { results } = await db.prepare(
        `SELECT r.notes, p.name FROM results r JOIN players p ON p.id = r.player_id WHERE r.tournament_id = ? AND r.position = 1 ORDER BY r.notes LIMIT 6`,
      ).bind(t.id).all<{ notes: string; name: string }>();
      status = results.length ? `🏆 Sieger: ${results.map((r) => `${r.notes} ${r.name}`).join(", ")}` : "Endergebnis online";
    } else if (t.status === "laufend") {
      status = "🔴 Läuft gerade – Live-Ergebnisse und Zwischenstand";
    } else {
      const { results: sched } = await db.prepare("SELECT day, start_time, lane, venue, player_id, team_id, is_placeholder FROM schedules WHERE tournament_id = ?").bind(t.id)
        .all<{ day: string | null; start_time: string | null; lane: number | null; venue: string | null; player_id: string | null; team_id: string | null; is_placeholder: number }>();
      const slots = computeSlotStats(t, sched, toViennaWall(now));
      status = slotsLine(t.registration_type, slots && slots.total ? { total: slots.total, free: slots.free } : null);
    }
    const badge = t.series_type === "future" ? s.pdf_logo_future : s[TIER_LOGO[t.tier ?? ""] ?? ""];
    return {
      title: `${t.name} | ${t.series_type === "future" ? "9PinFuture" : "9-Pin Tour"}`,
      description: clip([parts, status].filter(Boolean).join(" – ")),
      image: abs(origin, t.logo_url || badge || s.pdf_logo_tour) ?? home.image,
      url: `${origin}/tournaments/${t.id}`,
    };
  }

  const pid = url.pathname === "/stats" ? url.searchParams.get("id") : null;
  if (pid) {
    const p = await db.prepare("SELECT id, name, club, photo_url FROM players WHERE id = ?").bind(pid).first<{ id: string; name: string; club: string | null; photo_url: string | null }>();
    if (!p) return home;
    const agg = await db.prepare(
      `SELECT COUNT(DISTINCT r.tournament_id) AS n, COALESCE(SUM(r.points), 0) AS pts, MIN(r.position) AS best
         FROM results r JOIN tournaments t ON t.id = r.tournament_id WHERE r.player_id = ? AND t.deleted_at IS NULL`,
    ).bind(p.id).first<{ n: number; pts: number; best: number | null }>();
    const facts = [p.club, agg?.n ? `${agg.n} Turniere` : null, agg?.pts ? `${agg.pts} Punkte` : null, agg?.best ? `beste Platzierung: ${agg.best}.` : null].filter(Boolean).join(" · ");
    return {
      title: `${p.name} – Spielerprofil | 9-Pin Tour`,
      description: facts || "Ergebnisse, Platzierungen und Statistiken auf der 9-Pin Tour",
      image: abs(origin, p.photo_url || s.pdf_logo_tour) ?? home.image,
      url: `${origin}/stats?id=${encodeURIComponent(p.id)}`,
    };
  }
  return home;
}

/** Seitenaufruf außerhalb von /api: index.html mit Vorschau-Angaben ausliefern (nur für Seiten, sonst null) */
export async function ogPage(req: Request, env: Env & { ASSETS?: Fetcher }): Promise<Response | null> {
  if (req.method !== "GET" || !env.ASSETS) return null;
  const url = new URL(req.url);
  const page = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: req.headers }));
  if (!(page.headers.get("content-type") ?? "").includes("text/html")) return page;
  let meta: OgMeta;
  try { meta = await metaFor(env, url); } catch (e) { console.error("og", e); return page; }
  const html = injectMeta(await page.text(), meta);
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
}
