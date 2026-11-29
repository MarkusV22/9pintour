// Läuft im Cloudflare-Browser: Beitrag laden, Bilder zeichnen (gleicher Code wie im Admin), hochladen, fertig melden.
import { renderSocialImages } from "@/lib/socialImages";

const q = new URLSearchParams(location.search);
const id = encodeURIComponent(q.get("id") ?? "");
const token = encodeURIComponent(q.get("token") ?? "");

(async () => {
  try {
    const res = await fetch(`/api/social/render/${id}?token=${token}`);
    if (!res.ok) throw new Error(`Beitrag nicht ladbar (${res.status})`);
    const post = await res.json();
    const blobs = await renderSocialImages(post);
    for (let i = 0; i < blobs.length; i++) {
      const r = await fetch(`/api/social/render/${id}/images/${i}?token=${token}`, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: blobs[i] });
      if (!r.ok) throw new Error(`Bild ${i + 1}: Fehler ${r.status}`);
    }
    window.__socialDone = { ok: true, count: blobs.length };
  } catch (e) {
    window.__socialDone = { ok: false, error: String(e?.message ?? e).slice(0, 200) };
  }
})();
