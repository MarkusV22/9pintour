// Social-Media-Agent: /api/admin/social/* (nur Admins), /api/social/media/:id.jpg (öffentlich, Meta lädt die Bilder von dort)
// und /api/social/render/* (Zeichen-Seite im Cloudflare-Browser, Einmal-Schlüssel statt Anmeldung).
import { Hono } from "hono";
import { requireAdmin } from "../auth/session";
import { HttpError, nowIso, type AppEnv, type Ctx } from "../env";
import { viennaWallToUtc, toViennaWall } from "../../rules/time";
import { AUTO_KINDS } from "../../rules/social";
import { createPost, createServicePost, isKind, publishPost, runSocialStep, setSetting, socialSettings, storeImage, type SocialPostRow } from "../services/social";
import { metaAccount, instagramPermalink } from "../services/meta";

const social = new Hono<AppEnv>();
social.use("/admin/social/*", requireAdmin);
social.use("/admin/social", requireAdmin);

const MAX_IMAGE = 1_800_000; // D1: max. ~2 MB je Zeile
const MAX_IMAGES = 10;       // Instagram-Karussell
const PLATFORMS = ["facebook", "instagram", "discord"];

const audit = (c: Ctx, action: string, details: unknown) =>
  c.env.DB.prepare("INSERT INTO audit_log (user_id, action, details, created_at) VALUES (?, ?, ?, ?)").bind(c.var.user!.id, action, JSON.stringify(details), nowIso());

async function getPost(c: Ctx) {
  const p = await c.env.DB.prepare("SELECT * FROM social_posts WHERE id = ?").bind(c.req.param("id")).first<SocialPostRow>();
  if (!p) throw new HttpError(404, "Beitrag nicht gefunden.");
  return p;
}
const out = ({ render_token: _t, ...p }: SocialPostRow) => ({ ...p, payload: JSON.parse(p.payload), platforms: p.platforms.split(",").filter(Boolean) });

// ------------------------------------------------------------------ öffentlich: Bilder
social.get("/social/media/:file", async (c) => {
  const id = c.req.param("file").replace(/\.jpe?g$/, "");
  const m = await c.env.DB.prepare("SELECT data, mime FROM social_media WHERE id = ?").bind(id).first<{ data: ArrayBuffer | Uint8Array | number[]; mime: string }>();
  if (!m) return c.json({ error: "Nicht gefunden" }, 404);
  const bytes = m.data instanceof Uint8Array ? m.data : Array.isArray(m.data) ? new Uint8Array(m.data) : new Uint8Array(m.data);
  return new Response(bytes, { headers: { "Content-Type": m.mime, "Cache-Control": "public, max-age=86400" } });
});

// ------------------------------------------------------------------ Zeichen-Seite (Cloudflare-Browser)
async function renderPost(c: Ctx) {
  const token = c.req.query("token") ?? "";
  const p = await c.env.DB.prepare("SELECT * FROM social_posts WHERE id = ? AND auto = 1 AND status = 'draft'").bind(c.req.param("id")).first<SocialPostRow>();
  if (!p || !p.render_token || token.length < 20 || token !== p.render_token) throw new HttpError(404, "Nicht gefunden.");
  return p;
}
social.get("/social/render/:id", async (c) => c.json(out(await renderPost(c))));
social.put("/social/render/:id/images/:idx", async (c) => {
  const p = await renderPost(c);
  const idx = Number(c.req.param("idx"));
  if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_IMAGES) throw new HttpError(422, "Ungültige Bildnummer.");
  const buf = new Uint8Array(await c.req.arrayBuffer());
  if (buf.byteLength < 1000 || buf.byteLength > MAX_IMAGE) throw new HttpError(422, "Bild zu groß oder leer.");
  await storeImage(c.env.DB, p.id, idx, buf);
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ Admin
social.get("/admin/social", async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(
    `SELECT * FROM social_posts WHERE status IN ('draft','approved','failed') OR updated_at >= ? ORDER BY scheduled_at DESC LIMIT 60`,
  ).bind(new Date(Date.now() - 45 * 86400_000).toISOString()).all<SocialPostRow>();
  const { results: tournaments } = await db.prepare(
    "SELECT id, name, date, end_date, status, series_type, mode FROM tournaments WHERE deleted_at IS NULL ORDER BY date DESC",
  ).all();
  return c.json({
    settings: await socialSettings(db), meta: !!c.env.META_PAGE_TOKEN, discord: !!c.env.DISCORD_WEBHOOK_URL, browser: !!c.env.BROWSER,
    posts: results.map(out), tournaments,
  });
});

social.get("/admin/social/connection", async (c) => {
  if (!c.env.META_PAGE_TOKEN) return c.json({ ok: false, error: "Noch nicht verbunden: Secret META_PAGE_TOKEN fehlt (siehe Anleitung)." });
  try {
    return c.json({ ok: true, ...(await metaAccount(c.env)) });
  } catch (e) {
    return c.json({ ok: false, error: (e as Error).message });
  }
});

/** Einstellungen – body { enabled?, auto?, kinds?, future? }. Beim ersten Einschalten beginnt der Agent „ab jetzt“. */
social.put("/admin/social/settings", async (c) => {
  const db = c.env.DB;
  const b = (await c.req.json().catch(() => ({}))) as { enabled?: boolean; auto?: boolean; kinds?: string[]; future?: boolean };
  const stmts = [audit(c, "social_settings", b)];
  if (typeof b.enabled === "boolean") {
    stmts.push(setSetting(db, "social_enabled", String(b.enabled)));
    const s = await socialSettings(db);
    if (b.enabled && !s.since) stmts.push(setSetting(db, "social_since", toViennaWall(new Date())));
  }
  if (typeof b.auto === "boolean") stmts.push(setSetting(db, "social_auto", String(b.auto)));
  if (typeof b.future === "boolean") stmts.push(setSetting(db, "social_future", String(b.future)));
  if (Array.isArray(b.kinds)) stmts.push(setSetting(db, "social_kinds", b.kinds.filter((k) => (AUTO_KINDS as string[]).includes(k)).join(",")));
  await db.batch(stmts);
  return c.json({ settings: await socialSettings(db) });
});

/** Zeitplan-Schritt von Hand („Jetzt prüfen“) */
social.post("/admin/social/run", async (c) => c.json(await runSocialStep(c.env)));

/** Beitrag von Hand erstellen bzw. neu erzeugen – body { kind, tournament_id, day? } → Entwurf zum Prüfen */
social.post("/admin/social/posts", async (c) => {
  const b = (await c.req.json().catch(() => ({}))) as { kind?: string; tournament_id?: string; day?: string };
  if (!isKind(b.kind) || b.kind === "service" || !b.tournament_id) throw new HttpError(422, "Bitte Art und Turnier wählen.");
  if (b.day && !/^\d{4}-\d{2}-\d{2}$/.test(b.day)) throw new HttpError(422, "Datum im Format JJJJ-MM-TT.");
  const r = await createPost(c.env, b.kind, b.tournament_id, { day: b.day, replace: true });
  await audit(c, "social_draft", { id: r.id, kind: b.kind, tournament_id: b.tournament_id }).run();
  return c.json(r, 201);
});

const serviceFields = (b: Record<string, unknown>) => {
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const f = { title: s(b.title, 60), subtitle: s(b.subtitle, 120), body: s(b.body, 1200) };
  if (!f.title || !f.body) throw new HttpError(422, "Bitte Überschrift und Bildtext angeben.");
  return f;
};
social.post("/admin/social/service", async (c) => {
  const b = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const f = serviceFields(b);
  const caption = typeof b.caption === "string" && b.caption.trim() ? b.caption.slice(0, 2200) : `${f.title}\n\n${f.body}`;
  const r = await createServicePost(c.env, { ...f, caption });
  await audit(c, "social_service", { id: r.id, title: f.title }).run();
  return c.json(r, 201);
});

social.post("/admin/social/posts/:id/regenerate", async (c) => {
  const p = await getPost(c);
  if (!p.tournament_id || p.kind === "service") throw new HttpError(422, "Kein Turnier zugeordnet.");
  return c.json(await createPost(c.env, p.kind, p.tournament_id, { refKey: p.ref_key, replace: true }));
});

/** Text, Plattformen, Zeitpunkt ändern – body { caption?, platforms?, scheduled_wall? ('YYYY-MM-DDTHH:MM' Wiener Zeit), service? } */
social.put("/admin/social/posts/:id", async (c) => {
  const p = await getPost(c);
  if (p.status === "published") throw new HttpError(409, "Schon veröffentlicht.");
  const b = (await c.req.json().catch(() => ({}))) as { caption?: string; platforms?: string[]; scheduled_wall?: string; service?: Record<string, unknown> };
  const caption = typeof b.caption === "string" ? b.caption.slice(0, 2200) : p.caption;
  if (!caption.trim()) throw new HttpError(422, "Der Text darf nicht leer sein.");
  const platforms = Array.isArray(b.platforms) ? b.platforms.filter((x) => PLATFORMS.includes(x)) : p.platforms.split(",");
  if (!platforms.length) throw new HttpError(422, "Bitte mindestens eine Plattform wählen.");
  let scheduled = p.scheduled_at;
  if (b.scheduled_wall) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.scheduled_wall)) throw new HttpError(422, "Zeitpunkt im Format JJJJ-MM-TTTHH:MM.");
    scheduled = viennaWallToUtc(b.scheduled_wall).toISOString();
  }
  let payload = p.payload, title = p.title;
  if (p.kind === "service" && b.service) {
    const f = serviceFields(b.service);
    payload = JSON.stringify({ ...JSON.parse(p.payload), ...f });
    title = `Service: ${f.title}`.slice(0, 120);
    if (payload !== p.payload) await c.env.DB.prepare("DELETE FROM social_media WHERE post_id = ?").bind(p.id).run();
  }
  await c.env.DB.prepare("UPDATE social_posts SET caption = ?, platforms = ?, scheduled_at = ?, payload = ?, title = ?, updated_at = ? WHERE id = ?")
    .bind(caption, platforms.join(","), scheduled, payload, title, nowIso(), p.id).run();
  return c.json(out(await getPost(c)));
});

/** Bild hochladen (JPEG, im Browser des Admins gezeichnet) – idx 0 löscht vorher alle alten */
social.put("/admin/social/posts/:id/images/:idx", async (c) => {
  const p = await getPost(c);
  if (p.status === "published") throw new HttpError(409, "Schon veröffentlicht.");
  const idx = Number(c.req.param("idx"));
  if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_IMAGES) throw new HttpError(422, "Ungültige Bildnummer.");
  if (!/^image\/jpeg/.test(c.req.header("Content-Type") ?? "")) throw new HttpError(422, "Bitte JPEG hochladen (Instagram verlangt JPEG).");
  const buf = new Uint8Array(await c.req.arrayBuffer());
  if (buf.byteLength < 1000 || buf.byteLength > MAX_IMAGE) throw new HttpError(422, `Bild zu groß oder leer (${Math.round(buf.byteLength / 1000)} KB, max. ${MAX_IMAGE / 1e6} MB).`);
  await storeImage(c.env.DB, p.id, idx, buf);
  return c.json({ ok: true, idx, bytes: buf.byteLength });
});

/** Freigeben – body { image_count, caption?, platforms?, now? }. Ist der Zeitpunkt vorbei, wird sofort veröffentlicht. */
social.post("/admin/social/posts/:id/approve", async (c) => {
  const p = await getPost(c);
  if (p.status === "published") throw new HttpError(409, "Schon veröffentlicht.");
  const b = (await c.req.json().catch(() => ({}))) as { image_count?: number; caption?: string; platforms?: string[]; now?: boolean };
  const db = c.env.DB;
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM social_media WHERE post_id = ?").bind(p.id).first<{ n: number }>())?.n ?? 0;
  if (!n || (b.image_count != null && n !== b.image_count)) throw new HttpError(422, `Bilder unvollständig hochgeladen (${n} von ${b.image_count ?? "?"}). Bitte nochmal freigeben.`);
  const caption = typeof b.caption === "string" && b.caption.trim() ? b.caption.slice(0, 2200) : p.caption;
  const platforms = Array.isArray(b.platforms) ? b.platforms.filter((x) => PLATFORMS.includes(x)) : p.platforms.split(",");
  if (!platforms.length) throw new HttpError(422, "Bitte mindestens eine Plattform wählen.");
  const now = nowIso();
  const scheduled = b.now ? now : p.scheduled_at;
  await db.batch([
    db.prepare("UPDATE social_posts SET status = 'approved', auto = 0, render_token = NULL, caption = ?, platforms = ?, image_count = ?, scheduled_at = ?, error = NULL, approved_at = ?, approved_by = ?, updated_at = ? WHERE id = ?")
      .bind(caption, platforms.join(","), n, scheduled, now, c.var.user!.id, now, p.id),
    audit(c, "social_approve", { id: p.id, title: p.title, now: !!b.now }),
  ]);
  if (scheduled <= now) {
    const ready = (platforms.includes("discord") && c.env.DISCORD_WEBHOOK_URL) || ((platforms.includes("facebook") || platforms.includes("instagram")) && c.env.META_PAGE_TOKEN);
    if (!ready) throw new HttpError(422, "Freigegeben – aber die gewählten Plattformen sind noch nicht verbunden. Wird gepostet, sobald verbunden.");
    return c.json(out(await publishPost(c.env, p.id)));
  }
  return c.json(out(await getPost(c)));
});

/** fehlgeschlagenen Beitrag erneut senden (nur an die Plattform, die gefehlt hat) */
social.post("/admin/social/posts/:id/retry", async (c) => {
  const p = await getPost(c);
  if (p.status !== "failed") throw new HttpError(422, "Nur fehlgeschlagene Beiträge können erneut gesendet werden.");
  return c.json(out(await publishPost(c.env, p.id)));
});

/** zurück auf Entwurf bzw. verwerfen */
social.post("/admin/social/posts/:id/status", async (c) => {
  const p = await getPost(c);
  const b = (await c.req.json().catch(() => ({}))) as { status?: string };
  if (!["draft", "discarded"].includes(b.status ?? "")) throw new HttpError(422, "Ungültiger Status.");
  if (p.status === "published") throw new HttpError(409, "Schon veröffentlicht – bitte direkt auf Facebook/Instagram/Discord löschen.");
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE social_posts SET status = ?, auto = 0, updated_at = ? WHERE id = ?").bind(b.status, nowIso(), p.id),
    audit(c, "social_status", { id: p.id, status: b.status }),
  ]);
  return c.json({ ok: true });
});

social.get("/admin/social/posts/:id/links", async (c) => {
  const p = await getPost(c);
  const fb = p.fb_post_id ? `https://www.facebook.com/${p.fb_post_id}` : null;
  const ig = p.ig_media_id && c.env.META_PAGE_TOKEN ? await instagramPermalink(c.env, p.ig_media_id) : null;
  return c.json({ facebook: fb, instagram: ig });
});

social.get("/admin/social/posts/:id/images", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT id, idx FROM social_media WHERE post_id = ? ORDER BY idx").bind(c.req.param("id")).all<{ id: string; idx: number }>();
  return c.json(results.map((r) => ({ idx: r.idx, url: `/api/social/media/${r.id}.jpg` })));
});

export default social;
