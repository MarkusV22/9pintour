// Social-Media-Agent der 9-Pin Tour (Aufbau wie bei 9pinfantasy):
// Zeitplan-Schritt alle 10 Minuten (Cron) – höchstens EINE Aktion je Lauf:
//   1. freigegebene, fällige Beiträge veröffentlichen
//   2. automatischen Beitrag im Cloudflare-Browser zeichnen (/social-render.html) und sofort veröffentlichen
//   3. sonst den nächsten fälligen Beitrag anlegen (neues Turnier, Turnierstart, Zwischenstand, Endergebnis)
import { HttpError, nowIso, type Env } from "../env";
import { newId } from "../auth/crypto";
import { toViennaWall } from "../../rules/time";
import { tierLabel } from "../../rules/points";
import { generateResultRecords, startplanIds } from "../../rules/results";
import { finishedInSeason, standardRanking } from "../../rules/ranking";
import { isEmptyScore, isNoShow, isWalkover } from "../../rules/scoreNotes";
import { computeSlotStats } from "../../rules/slots";
import {
  AUTO_KINDS, KIND_LABEL, SOCIAL_KINDS, captionFor, duePosts, refKey, teamFormat, titleFor, tournamentDays,
  type Group, type LivePayload, type NewPayload, type Brand, type PlanTournament, type ReminderPayload, type ResultsPayload, type Slots, type SocialKind, type StandingsPayload, type TournamentRef,
} from "../../rules/social";
import { activeSeason, loadPlans, loadPlayers, loadResults, loadScores, loadTournaments } from "./data";
import { metaAccount, publishFacebook, publishInstagram, MetaError } from "./meta";
import { publishDiscord } from "./discord";
import { renderInBrowser } from "./socialRender";
import { sendMail } from "../mail";

type DB = D1Database;
const MAX_RENDER_ATTEMPTS = 3;
/** Browser-Zeit teilt sich die Tour mit 9pinfantasy (Gratis-Plan: 10 Min./Tag je Cloudflare-Konto) → Tour max. 2 Min./Tag */
const BROWSER_BUDGET_SECONDS = 120;

export const isKind = (k: unknown): k is SocialKind => typeof k === "string" && (SOCIAL_KINDS as string[]).includes(k);

// ------------------------------------------------------------------ Einstellungen
export async function getSetting(db: DB, key: string) {
  return (await db.prepare("SELECT value FROM app_settings WHERE key = ?").bind(key).first<{ value: string | null }>())?.value ?? null;
}
export const setSetting = (db: DB, key: string, value: string) =>
  db.prepare("INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").bind(key, value, nowIso());

export interface SocialSettings { enabled: boolean; auto: boolean; kinds: string[]; future: boolean; since: string | null }
export async function socialSettings(db: DB): Promise<SocialSettings> {
  const { results } = await db.prepare("SELECT key, value FROM app_settings WHERE key IN ('social_enabled','social_auto','social_kinds','social_future','social_since','future_series_visible')").all<{ key: string; value: string | null }>();
  const s = Object.fromEntries(results.map((r) => [r.key, r.value ?? ""]));
  return {
    enabled: s.social_enabled === "true",
    auto: s.social_auto !== "false",
    kinds: (s.social_kinds ?? AUTO_KINDS.join(",")).split(",").filter(Boolean),
    // Future nur, wenn die Serie auf der Seite sichtbar ist
    future: s.social_future !== "false" && s.future_series_visible !== "false",
    since: s.social_since || null,
  };
}

/** öffentliche Adresse (Meta lädt die Bilder von dort, Links im Text) */
export const publicBase = (env: Env) => (env.APP_URL || "").replace(/\/$/, "");
const linkOf = (env: Env, id: string) => `${publicBase(env).replace(/^https?:\/\//, "")}/tournaments/${id}`;

/** verbundene Plattformen (für neue Beiträge vorausgewählt) */
export function defaultPlatforms(env: Env): string[] {
  const p = env.META_PAGE_TOKEN || !env.DISCORD_WEBHOOK_URL ? ["facebook", "instagram"] : [];
  if (env.DISCORD_WEBHOOK_URL) p.push("discord");
  return p;
}
const hasAnyPlatform = (env: Env) => !!(env.META_PAGE_TOKEN || env.DISCORD_WEBHOOK_URL);

// ------------------------------------------------------------------ Turnierdaten
interface TRow {
  id: string; name: string; date: string | null; end_date: string | null; location: string | null; status: string; tier: string | null; series_type: string;
  category: string | null; team_size: number | null; lane_count: number | null; logo_url: string | null; livestream_url: string | null; day_configs: string | null;
  description: string | null; mode: string; registration_type: string; venues: string | null; season_id: string | null; created_at: string; updated_at: string;
  slot_duration: number | null;
}
async function loadTournament(db: DB, id: string): Promise<TRow> {
  const t = await db.prepare("SELECT * FROM tournaments WHERE id = ? AND deleted_at IS NULL").bind(id).first<TRow>();
  if (!t) throw new HttpError(404, "Turnier nicht gefunden.");
  return t;
}
/** Bild-Adressen absolut machen (Zeichen-Seite läuft auf derselben Adresse, Admin-Vorschau ebenso) */
const absUrl = (env: Env, u: string | null) => (!u ? null : /^https?:\/\//.test(u) ? u : `${publicBase(env)}${u.startsWith("/") ? "" : "/"}${u}`);

/** Markenbilder aus den Einstellungen (PDF-Branding): Banner, Tour-Logo, Abzeichen je Kategorie bzw. 9PinFuture */
const TIER_LOGO: Record<string, string> = {
  "Grand Slam": "pdf_logo_grand_slam", "Masters 1000": "pdf_logo_masters_1000", "Masters 500": "pdf_logo_masters_500",
  "Masters 250": "pdf_logo_masters_250", Challenger: "pdf_logo_challenger", Competition: "pdf_logo_competition",
};
export async function brandFor(env: Env, t: { tier?: string | null; series_type?: string | null } | null): Promise<Brand> {
  const { results } = await env.DB.prepare("SELECT key, value FROM app_settings WHERE key = 'dashboard_banner_url' OR key LIKE 'pdf_logo_%'").all<{ key: string; value: string | null }>();
  const s = Object.fromEntries(results.map((r) => [r.key, r.value]));
  const badgeKey = t?.series_type === "future" ? "pdf_logo_future" : TIER_LOGO[t?.tier ?? ""] ?? "pdf_logo_tour";
  return { banner: absUrl(env, s.dashboard_banner_url ?? null), tour: absUrl(env, s.pdf_logo_tour ?? null), badge: absUrl(env, s[badgeKey] ?? s.pdf_logo_tour ?? null) };
}

function ref(env: Env, t: TRow, brand: Brand): TournamentRef {
  return { brand,
    id: t.id, name: t.name, series: t.series_type === "future" ? "future" : "standard", tier: tierLabel(t) || "9-Pin Tour",
    category: t.category, location: t.location, logo: absUrl(env, t.logo_url), days: tournamentDays(t), link: linkOf(env, t.id),
  };
}

function venueNames(t: TRow): string[] {
  try {
    const v = JSON.parse(t.venues || "[]");
    if (Array.isArray(v)) return v.map((x, i) => [x?.name || `Spielort ${i + 1}`, x?.location].filter(Boolean).join(" – ")).filter(Boolean);
  } catch { /* kein Multi-Spielort */ }
  return [];
}

const short = (s: string | null, n: number) => (!s ? null : s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const GENDERS = ["Herren", "Damen"];
const AGE_ORDER = ["U-10", "U-15", "U-19"];
const groupOrder = (name: string) => {
  const age = AGE_ORDER.findIndex((a) => name.startsWith(a));
  const g = GENDERS.findIndex((x) => name.endsWith(x));
  return (age === -1 ? 9 : age) * 10 + (g === -1 ? 9 : g);
};

/** Bestes gültiges Ergebnis je Spieler (Kegel) */
function bestScores(scores: { player_id: string | null; score: number | null; notes: string | null; grp?: string | null }[]) {
  const best = new Map<string, number>();
  for (const s of scores) {
    if (!s.player_id || s.score == null || isEmptyScore(s) || isNoShow(s.notes) || isWalkover(s.notes)) continue;
    if (s.score > (best.get(s.player_id) ?? -1)) best.set(s.player_id, s.score);
  }
  return best;
}

/** Wertungsgruppen aus Platzierungen bauen (Future: Altersklasse + Geschlecht) */
function buildGroups(
  records: { player_id: string; position: number; points: number; notes: string | null }[],
  players: Map<string, { name: string; club?: string | null; category?: string | null }>,
  best: Map<string, number>, future: boolean, top: number, withPoints: boolean,
): Group[] {
  const groups = new Map<string, Group>();
  for (const r of records) {
    const p = players.get(r.player_id);
    if (!p) continue;
    const name = future ? `${r.notes || "Sonstige"} ${p.category || "Herren"}` : (r.notes || p.category || "Herren");
    const g = groups.get(name) ?? groups.set(name, { name, rows: [], total: 0 }).get(name)!;
    g.total = (g.total ?? 0) + 1;
    const pins = best.get(r.player_id);
    g.rows.push({ rank: r.position, name: p.name, club: p.club ?? null, value: pins != null ? `${pins} Kegel` : "W.O.", extra: withPoints && r.points ? `+${r.points} P` : null });
  }
  return [...groups.values()]
    .map((g) => ({ ...g, rows: g.rows.sort((a, b) => a.rank - b.rank).slice(0, top) }))
    .sort((a, b) => groupOrder(a.name) - groupOrder(b.name) || a.name.localeCompare(b.name));
}

/** freie Startplätze wie in der Turnierliste der App */
async function slotsOf(env: Env, t: TRow, now: Date): Promise<Slots | null> {
  const { results } = await env.DB.prepare("SELECT day, start_time, lane, venue, player_id, team_id, is_placeholder FROM schedules WHERE tournament_id = ?").bind(t.id)
    .all<{ day: string | null; start_time: string | null; lane: number | null; venue: string | null; player_id: string | null; team_id: string | null; is_placeholder: number }>();
  const s = computeSlotStats(t, results, toViennaWall(now));
  return s && s.total ? { total: s.total, free: s.free } : null;
}

async function newPayload(env: Env, t: TRow, now: Date): Promise<NewPayload> {
  return {
    t: ref(env, t, await brandFor(env, t)), format: teamFormat(t.team_size, t.category), registration: t.registration_type === "offen" ? "offen" : "einladung",
    lanes: t.lane_count, description: short(t.description?.replace(/\s+/g, " ").trim() ?? null, 220), slots: await slotsOf(env, t, now),
  };
}

async function reminderPayload(env: Env, t: TRow, now: Date): Promise<ReminderPayload> {
  const r = ref(env, t, await brandFor(env, t));
  const today = toViennaWall(now).slice(0, 10);
  const first = r.days[0] ?? today;
  const days_left = Math.max(1, Math.round((Date.parse(`${first}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400_000));
  return {
    t: r, format: teamFormat(t.team_size, t.category), registration: t.registration_type === "offen" ? "offen" : "einladung",
    days_left, slots: await slotsOf(env, t, now),
  };
}

async function livePayload(env: Env, t: TRow, today: string): Promise<LivePayload> {
  const db = env.DB;
  const r = ref(env, t, await brandFor(env, t));
  const day = r.days.includes(today) ? today : (r.days[0] ?? today);
  const plan = (await loadPlans(db, t.id)).get(t.id) ?? { teams: [], schedules: [] };
  const { results: slots } = await db.prepare("SELECT day, start_time FROM schedules WHERE tournament_id = ? AND is_placeholder = 0 AND start_time IS NOT NULL").bind(t.id).all<{ day: string | null; start_time: string }>();
  // Tag-Namen („Tag 1“) → Datum
  const names = new Map<string, string>();
  try { for (const d of JSON.parse(t.day_configs || "[]")) if (d?.name && d?.date) names.set(String(d.name), String(d.date).slice(0, 10)); } catch { /* egal */ }
  const dateOf = (d: string | null) => (!d ? null : /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : names.get(d) ?? null);
  const times = slots.filter((s) => { const d = dateOf(s.day); return !d || d === day; }).map((s) => s.start_time.slice(0, 5)).sort();
  return {
    t: r, day, first_start: times[0] ?? null, teams: plan.teams.length, starters: startplanIds(plan.teams, plan.schedules).size,
    livestream: t.livestream_url || null, venues: venueNames(t),
  };
}

async function standingsPayload(env: Env, t: TRow, day: string): Promise<StandingsPayload> {
  const db = env.DB;
  const [scores, players, plans] = await Promise.all([loadScores(db, t.id), loadPlayers(db), loadPlans(db, t.id)]);
  const plan = plans.get(t.id) ?? { teams: [], schedules: [] };
  const future = t.series_type === "future";
  const records = generateResultRecords({
    scores, players, tier: t.tier || "Masters 250", tournamentId: t.id, isFinal: t.mode === "final",
    includeHobby: true, seriesType: t.series_type || "standard", teams: plan.teams, schedules: plan.schedules,
  });
  const r = ref(env, t, await brandFor(env, t));
  return { t: r, day, day_no: Math.max(1, r.days.indexOf(day) + 1), groups: buildGroups(records, players, bestScores(scores), future, future ? 3 : 5, false) };
}

async function resultsPayload(env: Env, t: TRow): Promise<ResultsPayload> {
  const db = env.DB;
  const future = t.series_type === "future";
  const [records, players, scores] = await Promise.all([loadResults(db, t.id), loadPlayers(db), loadScores(db, t.id)]);
  if (!records.length) throw new HttpError(409, "Für dieses Turnier sind noch keine Platzierungen vergeben.");
  const groups = buildGroups(records, players, bestScores(scores), future, future ? 3 : 5, true);
  let ranking: ResultsPayload["ranking"] = null;
  if (!future) {
    // Tour-Rangliste nach diesem Turnier (nur wenn es in der aktiven Saison zählt)
    const season = await activeSeason(db);
    const [all, allResults, allScores] = await Promise.all([loadTournaments(db), loadResults(db), loadScores(db)]);
    const finished = finishedInSeason(all, allResults, season, "standard");
    if (season && finished.some((x) => x.id === t.id)) {
      ranking = {
        season: season.name,
        groups: GENDERS.map((g) => ({
          name: g,
          rows: standardRanking(g, finished, allResults, allScores).slice(0, 5).map((x) => ({
            rank: x.rank, name: players.get(x.player_id)?.name ?? "?", club: players.get(x.player_id)?.club ?? null, value: `${x.points} P`, extra: `${x.tournaments} Turniere`,
          })),
        })),
      };
    }
  }
  return { t: ref(env, t, await brandFor(env, t)), groups, participants: records.length, ranking };
}

export async function buildPayload(env: Env, kind: SocialKind, tournamentId: string, o: { day?: string; now?: Date } = {}): Promise<unknown> {
  const t = await loadTournament(env.DB, tournamentId);
  const today = toViennaWall(o.now ?? new Date()).slice(0, 10);
  switch (kind) {
    case "new": return newPayload(env, t, o.now ?? new Date());
    case "reminder": return reminderPayload(env, t, o.now ?? new Date());
    case "live": return livePayload(env, t, today);
    case "standings": return standingsPayload(env, t, o.day ?? today);
    case "results": return resultsPayload(env, t);
    case "service": throw new HttpError(422, "Service-Posts werden von Hand erstellt.");
  }
}

// ------------------------------------------------------------------ Beiträge
export interface SocialPostRow {
  id: string; kind: SocialKind; ref_key: string; tournament_id: string | null; title: string; scheduled_at: string; status: string; caption: string; payload: string;
  platforms: string; image_count: number; fb_post_id: string | null; ig_media_id: string | null; discord_message_id: string | null; error: string | null;
  auto: number; render_token: string | null; render_attempts: number; created_at: string; updated_at: string; approved_at: string | null; approved_by: string | null; published_at: string | null;
}

/** Beitrag anlegen bzw. (replace) mit aktuellen Daten neu erzeugen – nie für schon veröffentlichte */
export async function createPost(env: Env, kind: Exclude<SocialKind, "service">, tournamentId: string, o: { day?: string; replace?: boolean; auto?: boolean; now?: Date; refKey?: string } = {}) {
  const db = env.DB;
  const key = o.refKey ?? refKey(kind, tournamentId, kind === "standings" ? o.day ?? toViennaWall(o.now ?? new Date()).slice(0, 10) : undefined);
  const existing = await db.prepare("SELECT id, status FROM social_posts WHERE ref_key = ?").bind(key).first<{ id: string; status: string }>();
  if (existing && !o.replace) return { id: existing.id, created: false };
  if (existing?.status === "published") throw new HttpError(409, "Dieser Beitrag ist schon veröffentlicht.");
  const payload = await buildPayload(env, kind, tournamentId, { day: o.day ?? (kind === "standings" ? key.split(":")[2] : undefined), now: o.now });
  const caption = captionFor(kind, payload);
  const title = titleFor(kind, payload);
  const now = nowIso();
  if (existing) {
    await db.batch([
      db.prepare("UPDATE social_posts SET title = ?, caption = ?, payload = ?, status = 'draft', image_count = 0, error = NULL, approved_at = NULL, approved_by = NULL, updated_at = ? WHERE id = ?")
        .bind(title, caption, JSON.stringify(payload), now, existing.id),
      db.prepare("DELETE FROM social_media WHERE post_id = ?").bind(existing.id),
    ]);
    return { id: existing.id, created: false, title };
  }
  const id = newId();
  await db.prepare(
    `INSERT INTO social_posts (id, kind, ref_key, tournament_id, title, scheduled_at, status, caption, payload, platforms, auto, render_token, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, kind, key, tournamentId, title, (o.now ?? new Date()).toISOString(), caption, JSON.stringify(payload), defaultPlatforms(env).join(","),
    o.auto ? 1 : 0, o.auto ? newId() + newId() : null, now, now).run();
  return { id, created: true, title };
}

/** Service-Post (von Hand): eigener Bildtext + Beitragstext */
export async function createServicePost(env: Env, b: { title: string; subtitle: string; body: string; caption: string }) {
  const id = newId(), now = nowIso();
  const payload = { t: null, brand: await brandFor(env, null), title: b.title, subtitle: b.subtitle, body: b.body };
  await env.DB.prepare(
    `INSERT INTO social_posts (id, kind, ref_key, tournament_id, title, scheduled_at, status, caption, payload, platforms, created_at, updated_at) VALUES (?, 'service', ?, NULL, ?, ?, 'draft', ?, ?, ?, ?, ?)`,
  ).bind(id, `service:${id}`, titleFor("service", payload), now, b.caption, JSON.stringify(payload), defaultPlatforms(env).join(","), now, now).run();
  return { id };
}

/** Turniere in der Form des Zeitplans */
async function planTournaments(db: DB): Promise<PlanTournament[]> {
  const { results } = await db.prepare(
    `SELECT t.id, t.series_type, t.mode, t.status, t.created_at, t.updated_at, t.date, t.end_date, t.day_configs,
            EXISTS (SELECT 1 FROM results r WHERE r.tournament_id = t.id) AS has_results
       FROM tournaments t WHERE t.deleted_at IS NULL`,
  ).all<{ id: string; series_type: string; mode: string; status: string; created_at: string; updated_at: string; date: string | null; end_date: string | null; day_configs: string | null; has_results: number }>();
  // Tage mit eingetragenen Ergebnissen – nur für laufende Turniere (Zwischenstand)
  const open = results.filter((t) => t.status !== "abgeschlossen").map((t) => t.id);
  const scoreDays = new Map<string, Set<string>>();
  if (open.length) {
    const { results: sc } = await db.prepare(`SELECT tournament_id, updated_at FROM scores WHERE score IS NOT NULL AND tournament_id IN (${open.map(() => "?").join(",")})`)
      .bind(...open).all<{ tournament_id: string; updated_at: string }>();
    for (const s of sc) (scoreDays.get(s.tournament_id) ?? scoreDays.set(s.tournament_id, new Set()).get(s.tournament_id)!).add(toViennaWall(s.updated_at).slice(0, 10));
  }
  return results.map((t) => ({
    id: t.id, series: t.series_type === "future" ? "future" : "standard", mode: t.mode, status: t.status,
    created_wall: toViennaWall(t.created_at), updated_wall: toViennaWall(t.updated_at), days: tournamentDays(t),
    score_days: [...(scoreDays.get(t.id) ?? [])], has_results: !!t.has_results,
  }));
}

async function notifyAdmins(env: Env, subject: string, text: string) {
  const { results } = await env.DB.prepare("SELECT email FROM users WHERE role = 'admin'").all<{ email: string }>();
  for (const a of results) {
    await sendMail(env, "request", { to: a.email, subject, text: `Servus!\n\n${text}\n\n${publicBase(env)}/social-media\n\nGut Holz!` })
      .catch((e) => console.error("Hinweis-Mail fehlgeschlagen", e));
  }
}

// ------------------------------------------------------------------ Veröffentlichen
const toBytes = (d: ArrayBuffer | Uint8Array | number[]) => (d instanceof Uint8Array ? d : Array.isArray(d) ? new Uint8Array(d) : new Uint8Array(d));

export async function publishPost(env: Env, id: string): Promise<SocialPostRow> {
  const db = env.DB;
  const post = await db.prepare("SELECT * FROM social_posts WHERE id = ?").bind(id).first<SocialPostRow>();
  if (!post) throw new HttpError(404, "Beitrag nicht gefunden.");
  if (post.status === "published") return post;
  if (!["approved", "failed"].includes(post.status)) throw new HttpError(422, "Der Beitrag ist noch nicht freigegeben.");
  const { results: media } = await db.prepare("SELECT id, idx FROM social_media WHERE post_id = ? ORDER BY idx").bind(id).all<{ id: string; idx: number }>();
  const base = publicBase(env);
  const urls = media.map((m) => `${base}/api/social/media/${m.id}.jpg`);
  const platforms = post.platforms.split(",").filter(Boolean);
  let fb = post.fb_post_id, ig = post.ig_media_id, dc = post.discord_message_id;
  const errors: string[] = [];
  if (platforms.includes("discord") && !dc) {
    try {
      if (!media.length) throw new Error("Keine Bilder hochgeladen.");
      const { results: blobs } = await db.prepare("SELECT idx, data FROM social_media WHERE post_id = ? ORDER BY idx").bind(id).all<{ idx: number; data: ArrayBuffer | Uint8Array | number[] }>();
      dc = await publishDiscord(env, blobs.map((b) => ({ bytes: toBytes(b.data), name: `9pintour_${post.kind}_${b.idx + 1}.jpg` })), post.caption);
    } catch (e) { errors.push(`Discord: ${(e as Error).message.replace(/^Discord: /, "")}`); }
  }
  try {
    if (!platforms.includes("facebook") && !platforms.includes("instagram")) throw null;
    if (!env.META_PAGE_TOKEN) throw new MetaError("Facebook/Instagram: noch nicht verbunden (META_PAGE_TOKEN fehlt).");
    if (!base) throw new MetaError("Öffentliche Adresse der App unbekannt (APP_URL).");
    if (!urls.length) throw new MetaError("Keine Bilder hochgeladen.");
    const acc = await metaAccount(env);
    if (platforms.includes("facebook") && !fb) {
      try { fb = await publishFacebook(env, acc.page_id, urls, post.caption); } catch (e) { errors.push(`Facebook: ${(e as Error).message}`); }
    }
    if (platforms.includes("instagram") && !ig) {
      if (!acc.ig_id) errors.push("Instagram: Mit der Facebook-Seite ist kein Instagram-Business-Konto verknüpft.");
      else try { ig = await publishInstagram(env, acc.ig_id, urls, post.caption.slice(0, 2200)); } catch (e) { errors.push(`Instagram: ${(e as Error).message}`); }
    }
  } catch (e) {
    if (e) errors.push((e as Error).message);
  }
  const now = nowIso();
  const status = errors.length ? "failed" : "published";
  await db.batch([
    db.prepare("UPDATE social_posts SET status = ?, fb_post_id = ?, ig_media_id = ?, discord_message_id = ?, error = ?, published_at = ?, updated_at = ? WHERE id = ?")
      .bind(status, fb, ig, dc, errors.length ? errors.join(" · ").slice(0, 1000) : null, status === "published" ? now : post.published_at, now, id),
    db.prepare("INSERT INTO audit_log (user_id, action, details, created_at) VALUES (NULL, ?, ?, ?)").bind(`social_${status}`, JSON.stringify({ id, title: post.title, fb, ig, dc, errors }), now),
  ]);
  return (await db.prepare("SELECT * FROM social_posts WHERE id = ?").bind(id).first<SocialPostRow>())!;
}

export interface SocialRun { at: string; action: "published" | "failed" | "draft" | "nothing" | "disabled"; detail?: string }

/** ein Schritt des Zeitplans */
export async function runSocialStep(env: Env, o: { now?: Date; force?: boolean } = {}): Promise<SocialRun> {
  const db = env.DB;
  const now = o.now ?? new Date();
  const at = now.toISOString();
  // 1. Freigegebene Beiträge veröffentlichen (fehlgeschlagene nicht automatisch wiederholen)
  const due = await db.prepare("SELECT id, title FROM social_posts WHERE status = 'approved' AND scheduled_at <= ? ORDER BY scheduled_at LIMIT 1").bind(at).first<{ id: string; title: string }>();
  if (due) {
    const r = await publishPost(env, due.id);
    return { at, action: r.status === "published" ? "published" : "failed", detail: `${due.title}${r.error ? `: ${r.error}` : ""}` };
  }
  // 2. Automatischen Beitrag zeichnen und veröffentlichen
  const auto = await db.prepare("SELECT id FROM social_posts WHERE auto = 1 AND status = 'draft' ORDER BY created_at LIMIT 1").first<{ id: string }>();
  if (auto) return renderAndPublish(env, auto.id, at);
  // 3. Fälligen Beitrag anlegen
  const s = await socialSettings(db);
  if (!s.enabled || !s.since) return { at, action: "disabled" };
  const plans = duePosts(toViennaWall(now), await planTournaments(db), { since: s.since, kinds: s.kinds, future: s.future });
  if (plans.length) {
    const { results: have } = await db.prepare(`SELECT ref_key FROM social_posts WHERE ref_key IN (${plans.map(() => "?").join(",")})`).bind(...plans.map((p) => p.ref_key)).all<{ ref_key: string }>();
    const exists = new Set(have.map((h) => h.ref_key));
    const next = plans.find((p) => !exists.has(p.ref_key));
    if (next) {
      const isAuto = s.auto && !!env.BROWSER && hasAnyPlatform(env);
      const r = await createPost(env, next.kind, next.tournament_id, { day: next.day, refKey: next.ref_key, auto: isAuto, now });
      if (r.created && !isAuto) await notifyAdmins(env, `Social-Media-Entwurf: ${r.title}`, `Der Social-Media-Agent hat einen Entwurf erstellt: ${r.title}\nBitte prüfen und freigeben.`);
      return { at, action: "draft", detail: `${KIND_LABEL[next.kind]}: ${r.title} (${isAuto ? "wird automatisch gepostet" : "Entwurf – bitte freigeben"})` };
    }
  }
  // Aufräumen: Bilder veröffentlichter Beiträge nach 30 Tagen löschen (Meta/Discord haben eigene Kopien)
  await db.prepare("DELETE FROM social_media WHERE post_id IN (SELECT id FROM social_posts WHERE status = 'published' AND published_at < ?)")
    .bind(new Date(now.getTime() - 30 * 86400_000).toISOString()).run();
  return { at, action: "nothing" };
}

async function browserBudget(db: DB, now: Date) {
  const today = now.toISOString().slice(0, 10);
  const raw = await getSetting(db, "social_browser_budget");
  const b = raw ? (JSON.parse(raw) as { day: string; seconds: number }) : null;
  const used = b?.day === today ? b.seconds : 0;
  return { today, used, ok: used < BROWSER_BUDGET_SECONDS };
}

/** Bilder im Cloudflare-Browser zeichnen lassen und ohne Freigabe veröffentlichen. Nach 3 Fehlversuchen bleibt ein Entwurf. */
async function renderAndPublish(env: Env, id: string, at: string): Promise<SocialRun> {
  const db = env.DB;
  const p = (await db.prepare("SELECT * FROM social_posts WHERE id = ?").bind(id).first<SocialPostRow>())!;
  const fail = async (msg: string, attempts: number) => {
    const giveUp = attempts >= MAX_RENDER_ATTEMPTS;
    await db.prepare("UPDATE social_posts SET render_attempts = ?, auto = ?, error = ?, updated_at = ? WHERE id = ?")
      .bind(attempts, giveUp ? 0 : 1, giveUp ? `Automatisch posten fehlgeschlagen (${msg}) – bitte unter Social Media freigeben.` : null, nowIso(), id).run();
    if (giveUp) await notifyAdmins(env, `Social Media: ${p.title} nicht gepostet`, `Automatisch posten ist fehlgeschlagen (${msg}). Der Beitrag liegt als Entwurf bereit.`);
    return { at, action: "failed" as const, detail: `${p.title}: Bilder zeichnen – ${msg}${giveUp ? " (gebe auf, Entwurf liegt bereit)" : ""}` };
  };
  if (!env.BROWSER) return fail("kein Cloudflare-Browser", MAX_RENDER_ATTEMPTS);
  const base = publicBase(env);
  if (!base) return fail("öffentliche Adresse unbekannt", MAX_RENDER_ATTEMPTS);
  const budget = await browserBudget(db, new Date(at));
  if (!budget.ok) return { at, action: "nothing", detail: "Browser-Zeit der Tour für heute aufgebraucht" };
  const attempts = p.render_attempts + 1;
  const t0 = Date.now();
  let res;
  try {
    res = await renderInBrowser(env.BROWSER, `${base}/social-render.html?id=${encodeURIComponent(id)}&token=${encodeURIComponent(p.render_token ?? "")}`);
  } catch (e) {
    res = { ok: false, error: String((e as Error)?.message ?? e).slice(0, 200) };
  } finally {
    await setSetting(db, "social_browser_budget", JSON.stringify({ day: budget.today, seconds: budget.used + (Date.now() - t0) / 1000 + 2 })).run();
  }
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM social_media WHERE post_id = ?").bind(id).first<{ n: number }>())?.n ?? 0;
  if (!res.ok || !n || (res.count != null && res.count !== n)) return fail(res.error ?? `Bilder unvollständig (${n})`, attempts);
  const now = nowIso();
  await db.prepare("UPDATE social_posts SET status = 'approved', auto = 0, render_token = NULL, render_attempts = ?, image_count = ?, scheduled_at = ?, approved_at = ?, error = NULL, updated_at = ? WHERE id = ?")
    .bind(attempts, n, now, now, now, id).run();
  const r = await publishPost(env, id);
  return { at, action: r.status === "published" ? "published" : "failed", detail: `${p.title} (automatisch)${r.error ? `: ${r.error}` : ""}` };
}

/** Bild speichern (Admin-Upload und Zeichen-Seite) – idx 0 löscht vorher alle alten */
export async function storeImage(db: DB, postId: string, idx: number, buf: Uint8Array) {
  await db.batch([
    idx === 0 ? db.prepare("DELETE FROM social_media WHERE post_id = ?").bind(postId) : db.prepare("DELETE FROM social_media WHERE post_id = ? AND idx = ?").bind(postId, idx),
    db.prepare("INSERT INTO social_media (id, post_id, idx, mime, data, created_at) VALUES (?, ?, ?, 'image/jpeg', ?, ?)").bind(newId() + newId(), postId, idx, buf, nowIso()),
  ]);
}
