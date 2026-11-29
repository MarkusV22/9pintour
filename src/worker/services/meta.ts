// Veröffentlichen über die offizielle Meta-Schnittstelle (Graph API): Facebook-Seite + verknüpftes Instagram-Business-Konto.
// Zugang: Secret META_PAGE_TOKEN (dauerhaftes Seiten-Token mit pages_manage_posts, pages_read_engagement,
// instagram_basic, instagram_content_publish). Seiten- und Instagram-ID werden daraus ermittelt.
import type { Env } from "../env";

const base = (env: Env) => `https://graph.facebook.com/${env.META_GRAPH_VERSION || "v25.0"}`;

export class MetaError extends Error {}

async function graph<T>(env: Env, method: "GET" | "POST", path: string, params: Record<string, string> = {}): Promise<T> {
  if (!env.META_PAGE_TOKEN) throw new MetaError("Kein Meta-Zugang: Secret META_PAGE_TOKEN fehlt.");
  const p = new URLSearchParams({ ...params, access_token: env.META_PAGE_TOKEN });
  const url = `${base(env)}/${path}`;
  const res = method === "GET" ? await fetch(`${url}?${p}`) : await fetch(url, { method: "POST", body: p });
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } } & T;
  if (!res.ok || data.error) throw new MetaError(`Meta: ${data.error?.message ?? `Fehler ${res.status}`}${data.error?.code ? ` (Code ${data.error.code})` : ""}`);
  return data;
}

export interface MetaAccount { page_id: string; page_name: string; ig_id: string | null; ig_username: string | null }

/** Seite + verknüpftes Instagram-Konto zum Token (das Seiten-Token „ist“ die Seite → /me) */
export async function metaAccount(env: Env): Promise<MetaAccount> {
  let me: { id: string; name: string; instagram_business_account?: { id: string; username?: string } };
  try {
    me = await graph(env, "GET", "me", { fields: "id,name,instagram_business_account{id,username}" });
  } catch (e) {
    // Nutzer-Token statt Seiten-Token: Nutzer haben kein Feld instagram_business_account
    if (/instagram_business_account/.test((e as Error).message)) throw new MetaError("META_PAGE_TOKEN ist ein Nutzer-Token, kein Seiten-Token. Bitte im Graph API Explorer „me/accounts“ abfragen und den access_token der Seite verwenden.");
    throw e;
  }
  return { page_id: me.id, page_name: me.name, ig_id: me.instagram_business_account?.id ?? null, ig_username: me.instagram_business_account?.username ?? null };
}

/** Facebook: ein Bild → Foto-Beitrag; mehrere → Beitrag mit allen Fotos */
export async function publishFacebook(env: Env, pageId: string, imageUrls: string[], caption: string): Promise<string> {
  if (imageUrls.length === 0) return (await graph<{ id: string }>(env, "POST", `${pageId}/feed`, { message: caption })).id;
  if (imageUrls.length === 1) {
    const r = await graph<{ id: string; post_id?: string }>(env, "POST", `${pageId}/photos`, { url: imageUrls[0], message: caption });
    return r.post_id ?? r.id;
  }
  const ids: string[] = [];
  for (const url of imageUrls) ids.push((await graph<{ id: string }>(env, "POST", `${pageId}/photos`, { url, published: "false" })).id);
  const params: Record<string, string> = { message: caption };
  ids.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  return (await graph<{ id: string }>(env, "POST", `${pageId}/feed`, params)).id;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** warten, bis Instagram den Container verarbeitet hat */
async function waitReady(env: Env, id: string) {
  for (let i = 0; i < 10; i++) {
    const s = await graph<{ status_code?: string }>(env, "GET", id, { fields: "status_code" });
    if (!s.status_code || s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new MetaError(`Instagram konnte das Bild nicht verarbeiten (${s.status_code}).`);
    await sleep(1500);
  }
  throw new MetaError("Instagram braucht zu lange für die Verarbeitung – bitte später erneut „Jetzt posten“.");
}

/** Instagram: ein Bild → Bildbeitrag; 2–10 → Karussell. Bilder müssen JPEG und öffentlich erreichbar sein. */
export async function publishInstagram(env: Env, igId: string, imageUrls: string[], caption: string): Promise<string> {
  if (imageUrls.length === 0) throw new MetaError("Instagram braucht mindestens ein Bild.");
  let creation: string;
  if (imageUrls.length === 1) {
    creation = (await graph<{ id: string }>(env, "POST", `${igId}/media`, { image_url: imageUrls[0], caption })).id;
  } else {
    const children: string[] = [];
    for (const url of imageUrls.slice(0, 10)) children.push((await graph<{ id: string }>(env, "POST", `${igId}/media`, { image_url: url, is_carousel_item: "true" })).id);
    for (const c of children) await waitReady(env, c);
    creation = (await graph<{ id: string }>(env, "POST", `${igId}/media`, { media_type: "CAROUSEL", children: children.join(","), caption })).id;
  }
  await waitReady(env, creation);
  return (await graph<{ id: string }>(env, "POST", `${igId}/media_publish`, { creation_id: creation })).id;
}

/** Link zum Beitrag (für die Admin-Ansicht) */
export async function instagramPermalink(env: Env, mediaId: string): Promise<string | null> {
  try { return (await graph<{ permalink?: string }>(env, "GET", mediaId, { fields: "permalink" })).permalink ?? null; } catch { return null; }
}
