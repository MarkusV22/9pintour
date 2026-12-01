import { describe, expect, it, beforeEach } from "vitest";
import app from "../src/worker/index";
import { createD1 } from "./d1shim";
import { injectMeta } from "../src/worker/og";

const INDEX = `<!doctype html><html><head><title>9-Pin Tour</title></head><body><div id="root"></div></body></html>`;
const T0 = "2026-11-01T00:00:00.000Z";

describe("Link-Vorschau (Open Graph)", () => {
  let env: any;
  const sql = (q: string, ...p: unknown[]) => env.DB.raw.prepare(q).run(...(p as never[]));
  const page = async (path: string) => (await app.fetch(new Request(`https://9pintour.at${path}`), env, {} as ExecutionContext)).text();

  beforeEach(() => {
    env = { DB: createD1(), APP_URL: "https://9pintour.at", EMAILS_ENABLED: "false", PASSWORD_PEPPER: "p",
      ASSETS: { fetch: async () => new Response(INDEX, { headers: { "content-type": "text/html" } }) } };
    sql("INSERT INTO app_settings (key, value, updated_at) VALUES ('dashboard_banner_url', '/api/media/banner.png', ?), ('pdf_logo_masters_500', '/api/media/m500.png', ?)", T0, T0);
    sql(`INSERT INTO tournaments (id, name, date, status, tier, series_type, registration_type, lane_count, slot_duration, day_configs, created_at, updated_at)
         VALUES ('t1', 'Wintercup <2026>', '2099-12-05', 'geplant', 'Masters 500', 'standard', 'offen', 4, 60, '[{"name":"Tag 1","date":"2099-12-05","startHour":9,"endHour":11}]', ?, ?)`, T0, T0);
    sql("INSERT INTO schedules (id, tournament_id, player_id, start_time, lane, day, created_at, updated_at) VALUES ('s1', 't1', 'p1', '09:00', 1, 'Tag 1', ?, ?)", T0, T0);
    sql("INSERT INTO players (id, name, club, category, created_at, updated_at) VALUES ('p1', 'Anna A', 'KSV', 'Damen', ?, ?)", T0, T0);
  });

  it("Turnier: Name, Kategorie, freie Startplätze, Abzeichen als Bild (HTML-sicher)", async () => {
    const html = await page("/tournaments/t1");
    expect(html).toContain("<title>Wintercup &lt;2026&gt; | 9-Pin Tour</title>");
    expect(html).toContain('property="og:image" content="https://9pintour.at/api/media/m500.png"');
    expect(html).toMatch(/og:description" content="NPT 500 · Sa 05\.12\.2099 – 🎟️ Noch 7 von 8 Startplätzen frei/);
    expect(html).toContain('<div id="root"></div>');
  });

  it("Spielerprofil und Startseite", async () => {
    expect(await page("/stats?id=p1")).toContain("<title>Anna A – Spielerprofil | 9-Pin Tour</title>");
    const home = await page("/");
    expect(home).toContain('og:image" content="https://9pintour.at/api/media/banner.png"');
    expect(home).toContain('twitter:card" content="summary_large_image"');
  });

  it("API bleibt unberührt", async () => {
    const r = await app.fetch(new Request("https://9pintour.at/api/health"), env, {} as ExecutionContext);
    expect(await r.json()).toEqual({ ok: true });
  });

  it("injectMeta ersetzt den Titel", () => {
    expect(injectMeta(INDEX, { title: "A", description: "B", image: null, url: "u" })).toContain("<title>A</title>");
  });
});
