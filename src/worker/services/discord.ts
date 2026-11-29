// Discord: Beitrag über einen Kanal-Webhook (Secret DISCORD_WEBHOOK_URL). Bilder werden als Anhänge mitgeschickt.
import type { Env } from "../env";

export class DiscordError extends Error {}

/** Discord kann mit Hashtags nichts anfangen → Hashtag-Zeilen weg; max. 2000 Zeichen */
export function discordText(caption: string): string {
  const lines = caption.split("\n").filter((l) => !/^(\s*#\S+\s*)+$/.test(l));
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const t = lines.join("\n");
  return t.length > 2000 ? `${t.slice(0, 1997)}…` : t;
}

export async function publishDiscord(env: Env, images: { bytes: Uint8Array; name: string }[], caption: string): Promise<string> {
  if (!env.DISCORD_WEBHOOK_URL) throw new DiscordError("Kein Discord-Webhook: Secret DISCORD_WEBHOOK_URL fehlt.");
  const form = new FormData();
  const files = images.slice(0, 10);
  form.append("payload_json", JSON.stringify({
    content: discordText(caption), allowed_mentions: { parse: [] },
    attachments: files.map((f, i) => ({ id: i, filename: f.name })),
  }));
  files.forEach((f, i) => form.append(`files[${i}]`, new Blob([f.bytes], { type: "image/jpeg" }), f.name));
  const url = `${env.DISCORD_WEBHOOK_URL}${env.DISCORD_WEBHOOK_URL.includes("?") ? "&" : "?"}wait=true`;
  const res = await fetch(url, { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !data.id) throw new DiscordError(`Discord: ${data.message ?? `Fehler ${res.status}`}`);
  return data.id;
}
