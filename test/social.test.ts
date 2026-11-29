import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { duePosts, tournamentDays, fmtDays, captionResults, captionNew, captionReminder, slotsLine, type PlanTournament } from "../src/rules/social";
import { computeSlotStats } from "../src/rules/slots";

// Cloudflare-Browser nachgebaut: „zeichnet“ zwei Bilder und lädt sie über die Zeichen-Schnittstelle hoch
const render = vi.hoisted(() => ({ mode: "ok" as "ok" | "fail", urls: [] as string[], env: null as any, app: null as any }));
vi.mock("../src/worker/services/socialRender", () => ({
  renderInBrowser: async (_b: unknown, url: string) => {
    render.urls.push(url);
    if (render.mode === "fail") return { ok: false, error: "Zeitüberschreitung" };
    const u = new URL(url);
    const id = u.searchParams.get("id"), token = u.searchParams.get("token");
    const post = await render.app.request(`${u.origin}/api/social/render/${id}?token=${token}`, {}, render.env);
    if (post.status !== 200) return { ok: false, error: `GET ${post.status}` };
    for (const i of [0, 1]) {
      const put = await render.app.request(`${u.origin}/api/social/render/${id}/images/${i}?token=${token}`, { method: "PUT", headers: { "Content-Type": "image/jpeg", Origin: u.origin }, body: new Uint8Array(5000).fill(3) }, render.env);
      if (put.status !== 200) return { ok: false, error: `PUT ${put.status}` };
    }
    return { ok: true, count: 2 };
  },
}));

const { default: app } = await import("../src/worker/index");
const { createD1 } = await import("./d1shim");
const { runSocialStep } = await import("../src/worker/services/social");

const base: PlanTournament = { id: "t", series: "standard", mode: "normal", status: "geplant", created_wall: "2026-11-20T10:00:00", updated_wall: "2026-11-20T10:00:00", days: ["2026-12-05", "2026-12-06"], score_days: [], has_results: false };
const opts = { since: "2026-11-01T00:00:00", kinds: ["new", "reminder", "live", "standings", "results"], future: true };

describe("Zeitplan", () => {
  it("neues Turnier: 30 Min. nach Anlage, nicht vor dem Einschalten, nicht nachts", () => {
    expect(duePosts("2026-11-20T10:20:00", [base], opts)).toEqual([]);
    expect(duePosts("2026-11-20T10:31:00", [base], opts).map((d) => d.ref_key)).toEqual(["new:t"]);
    expect(duePosts("2026-11-20T23:30:00", [base], opts)).toEqual([]);
    expect(duePosts("2026-11-20T10:31:00", [base], { ...opts, since: "2026-11-21T00:00:00" })).toEqual([]);
  });

  it("Start am ersten Spieltag ab 08:00, Zwischenstand nach Tag 1 ab 21:30 (nur mit Ergebnissen)", () => {
    const t = { ...base, status: "laufend" };
    expect(duePosts("2026-12-05T08:05:00", [t], opts).map((d) => d.kind)).toEqual(["live"]);
    expect(duePosts("2026-12-05T21:40:00", [t], opts).map((d) => d.kind)).toEqual(["live"]);
    const withScores = { ...t, score_days: ["2026-12-05"] };
    expect(duePosts("2026-12-05T21:40:00", [withScores], opts).map((d) => d.ref_key)).toEqual(["standings:t:2026-12-05", "live:t"]);
    expect(duePosts("2026-12-06T13:00:00", [withScores], opts).map((d) => d.kind)).toEqual(["live"]);
  });

  it("Endergebnis 15 Min. nach dem Abschluss, Finalturnier nur Neu/Start", () => {
    const t = { ...base, status: "abgeschlossen", has_results: true, updated_wall: "2026-12-06T18:00:00" };
    expect(duePosts("2026-12-06T18:10:00", [t], opts)).toEqual([]);
    expect(duePosts("2026-12-06T18:16:00", [t], opts).map((d) => d.ref_key)).toEqual(["results:t"]);
    expect(duePosts("2026-12-20T18:16:00", [t], opts)).toEqual([]); // zu lange her
    expect(duePosts("2026-12-06T18:16:00", [{ ...t, mode: "final" }], opts)).toEqual([]);
  });

  it("Erinnerung: 14 bis 7 Tage vorher ab 10:00, nicht direkt nach dem Anlegen, nicht wenn schon laufend", () => {
    const t = { ...base, created_wall: "2026-10-01T10:00:00" }; // Start 05.12.
    expect(duePosts("2026-11-20T09:00:00", [t], opts)).toEqual([]);
    expect(duePosts("2026-11-21T10:05:00", [t], opts).map((d) => d.ref_key)).toEqual(["reminder:t"]);
    expect(duePosts("2026-11-28T10:05:00", [t], opts).map((d) => d.kind)).toEqual(["reminder"]);
    expect(duePosts("2026-11-29T10:05:00", [t], opts)).toEqual([]); // nur noch 6 Tage
    expect(duePosts("2026-11-25T10:05:00", [{ ...t, created_wall: "2026-11-24T10:00:00" }], opts).map((d) => d.kind)).toEqual(["new"]);
    expect(duePosts("2026-11-25T10:05:00", [{ ...t, status: "laufend" }], opts)).toEqual([]);
    // vor dem Einschalten angelegt → trotzdem Erinnerung (läuft ja noch)
    expect(duePosts("2026-11-25T10:05:00", [t], { ...opts, since: "2026-11-25T00:00:00" }).map((d) => d.kind)).toEqual(["reminder"]);
  });

  it("Startplätze wie in der App: Tage × Zeiten × Bahnen, belegt und Vergangenes abgezogen", () => {
    const t = { id: "t", mode: "normal", date: "2026-12-05", location: null, lane_count: 4, slot_duration: 60, venues: null,
      day_configs: JSON.stringify([{ name: "Tag 1", date: "2026-12-05", startHour: 9, startMinute: 0, endHour: 12, endMinute: 0 }]) };
    const sched = [
      { day: "Tag 1", start_time: "09:00", lane: 1, venue: null, player_id: "p1", team_id: null, is_placeholder: 0 },
      { day: "Tag 1", start_time: "10:00", lane: 2, venue: "0", player_id: null, team_id: null, is_placeholder: 1 },
      { day: "Tag 1", start_time: "11:00", lane: 3, venue: null, player_id: null, team_id: null, is_placeholder: 0 }, // leer → frei
    ];
    expect(computeSlotStats(t, sched, "2026-11-29T12:00:00")).toEqual({ total: 12, occupied: 2, free: 10 });
    // am Spieltag um 10:30: 09:00-Slots sind vorbei (Start + 60 Min.), 3 davon frei → nicht mehr buchbar
    expect(computeSlotStats(t, sched, "2026-12-05T10:30:00")).toEqual({ total: 12, occupied: 2, free: 7 });
    expect(computeSlotStats({ ...t, mode: "final" }, sched, "2026-11-29T12:00:00")).toBeNull();
  });

  it("Future lässt sich abschalten, einzelne Arten auch", () => {
    const f = { ...base, series: "future" as const };
    expect(duePosts("2026-11-20T10:31:00", [f], { ...opts, future: false })).toEqual([]);
    expect(duePosts("2026-11-20T10:31:00", [base], { ...opts, kinds: ["results"] })).toEqual([]);
  });

  it("Spieltage aus day_configs, sonst Beginn/Ende; Datumstext", () => {
    expect(tournamentDays({ date: "2026-12-05", end_date: null, day_configs: '[{"name":"Tag 2","date":"2026-12-12"},{"name":"Tag 1","date":"2026-12-05"}]' })).toEqual(["2026-12-05", "2026-12-12"]);
    expect(tournamentDays({ date: "2026-12-05", end_date: "2026-12-06", day_configs: null })).toEqual(["2026-12-05", "2026-12-06"]);
    expect(fmtDays(["2026-12-05"])).toBe("Sa 05.12.2026");
    expect(fmtDays(["2026-12-05", "2026-12-06"])).toBe("Sa 05.12. – So 06.12.2026");
    expect(fmtDays(["2026-12-05", "2026-12-12", "2027-01-09"])).toBe("05.12.2026 – 09.01.2027 (3 Spieltage)");
  });

  it("Texte", () => {
    const t = { id: "t", name: "Wintercup", series: "future" as const, tier: "9PinFuture Turnier", category: null, location: "Wien", logo: null, days: ["2026-12-05"], link: "9pintour.at/tournaments/t" };
    const n = captionNew({ t, format: "Einzelwertung", registration: "offen", lanes: 4, description: null });
    expect(n).toContain("Neues 9PinFuture-Turnier");
    expect(n).toContain("#9PinFuture");
    const r = captionResults({ t, participants: 12, ranking: null, groups: [{ name: "U-15 Damen", rows: [{ rank: 1, name: "Anna A", club: "KSV", value: "412 Kegel" }] }] });
    expect(r).toContain("🥇 Anna A (KSV) – 412 Kegel");
    expect(captionNew({ t, format: "Einzelwertung", registration: "offen", lanes: 4, description: null, slots: { total: 48, free: 17 } })).toContain("Noch 17 von 48 Startplätzen frei – jetzt anmelden!");
    const m = captionReminder({ t, format: "Einzelwertung", registration: "offen", days_left: 10, slots: { total: 48, free: 0 } });
    expect(m).toContain("In 10 Tagen geht's los: Wintercup!");
    expect(m).toContain("Alle Startplätze sind vergeben");
    expect(slotsLine("einladung", { total: 10, free: 5 })).toContain("auf Einladung");
  });
});

describe("Agent vollautomatisch", () => {
  const T0 = "2026-11-01T00:00:00.000Z";
  let env: any;
  const sql = (q: string, ...p: unknown[]) => env.DB.raw.prepare(q).run(...(p as never[]));
  const one = <T>(q: string, ...p: unknown[]) => env.DB.raw.prepare(q).get(...(p as never[])) as T;
  const discord: string[] = [];
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    env = { DB: createD1(), BROWSER: {}, APP_URL: "https://9pintour.test", EMAILS_ENABLED: "false", PASSWORD_PEPPER: "p", PASSWORD_ITERATIONS: "1000", DISCORD_WEBHOOK_URL: "https://discord.test/hook" };
    Object.assign(render, { mode: "ok", urls: [], env, app });
    discord.length = 0;
    globalThis.fetch = vi.fn(async (url: any, init: any) => {
      if (String(url).startsWith("https://discord.test/hook")) {
        discord.push(JSON.parse(init.body.get("payload_json")).content);
        return new Response(JSON.stringify({ id: "msg1" }), { status: 200 });
      }
      return realFetch(url, init);
    }) as any;
    vi.spyOn(console, "log").mockImplementation(() => {});
    sql("INSERT INTO seasons (id, name, start_date, end_date, is_active, created_at) VALUES ('s1', '2026/2027', '2026-05-01', '2027-04-30', 1, ?)", T0);
    for (const [id, name, cat, club] of [["p1", "Anna A", "Damen", "KSV"], ["p2", "Bert B", "Herren", "SKC"], ["p3", "Carl C", "Herren", "SKC"]]) {
      sql("INSERT INTO players (id, name, category, club, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", id, name, cat, club, T0, T0);
    }
    sql(`INSERT INTO tournaments (id, name, date, status, tier, series_type, team_size, registration_type, created_at, updated_at)
         VALUES ('t1', 'Herbstcup', '2026-11-28', 'abgeschlossen', 'Masters 500', 'standard', 1, 'offen', ?, '2026-11-28T17:00:00.000Z')`, T0);
    for (const [id, p, s] of [["s1", "p1", 420], ["s2", "p2", 480], ["s3", "p3", 510]]) {
      sql("INSERT INTO scores (id, tournament_id, player_id, score, created_at, updated_at) VALUES (?, 't1', ?, ?, ?, ?)", id, p, s, T0, T0);
    }
    for (const [id, p, pos, pts, n] of [["r1", "p1", 1, 500, "Damen"], ["r2", "p3", 1, 500, "Herren"], ["r3", "p2", 2, 300, "Herren"]]) {
      sql("INSERT INTO results (id, tournament_id, player_id, position, points, notes, created_at) VALUES (?, 't1', ?, ?, ?, ?, ?)", id, p, pos, pts, n, T0);
    }
  });
  afterEach(() => { globalThis.fetch = realFetch; vi.restoreAllMocks(); });

  it("ausgeschaltet: nichts passiert", async () => {
    expect((await runSocialStep(env, { now: new Date("2026-11-28T18:00:00Z") })).action).toBe("disabled");
  });

  it("Endergebnis: anlegen → zeichnen → auf Discord posten", async () => {
    sql("UPDATE app_settings SET value = 'true' WHERE key = 'social_enabled'");
    sql("INSERT INTO app_settings (key, value, updated_at) VALUES ('social_since', '2026-11-20T00:00:00', ?)", T0);
    const r1 = await runSocialStep(env, { now: new Date("2026-11-28T17:30:00Z") });
    expect(r1.action).toBe("draft");
    const p = one<{ id: string; auto: number; caption: string; payload: string }>("SELECT * FROM social_posts WHERE ref_key = 'results:t1'");
    expect(p.auto).toBe(1);
    expect(p.caption).toContain("🥇 Carl C (SKC) – 510 Kegel");
    expect(p.caption).toContain("Tour-Rangliste 2026/2027");
    expect(JSON.parse(p.payload).groups.map((g: any) => g.name)).toEqual(["Herren", "Damen"]);

    const r2 = await runSocialStep(env, { now: new Date("2026-11-28T17:40:00Z") });
    expect(r2.action).toBe("published");
    expect(render.urls[0]).toMatch(/^https:\/\/9pintour\.test\/social-render\.html\?id=/);
    expect(discord[0]).toContain("Herbstcup ist entschieden");
    expect(discord[0]).not.toContain("#9PinTour"); // Hashtags nicht auf Discord
    const done = one<{ status: string; image_count: number }>("SELECT status, image_count FROM social_posts WHERE id = ?", p.id);
    expect(done).toEqual({ status: "published", image_count: 2 });
    // kein zweites Mal
    expect((await runSocialStep(env, { now: new Date("2026-11-28T17:50:00Z") })).action).toBe("nothing");
  });

  it("Zeichnen schlägt 3× fehl → bleibt als Entwurf", async () => {
    render.mode = "fail";
    sql("UPDATE app_settings SET value = 'true' WHERE key = 'social_enabled'");
    sql("INSERT INTO app_settings (key, value, updated_at) VALUES ('social_since', '2026-11-20T00:00:00', ?)", T0);
    await runSocialStep(env, { now: new Date("2026-11-28T17:30:00Z") });
    for (let i = 0; i < 3; i++) await runSocialStep(env, { now: new Date(`2026-11-28T17:4${i}:00Z`) });
    const p = one<{ status: string; auto: number; error: string }>("SELECT status, auto, error FROM social_posts WHERE ref_key = 'results:t1'");
    expect(p.status).toBe("draft");
    expect(p.auto).toBe(0);
    expect(p.error).toContain("Automatisch posten fehlgeschlagen");
    expect(discord).toEqual([]);
  });

  it("Admin: Einschalten setzt den Startzeitpunkt, Liste nur für Admins", async () => {
    const reg = await app.request("http://localhost/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: JSON.stringify({ email: "a@x.at", password: "geheim1234", full_name: "A" }) }, { ...env, APP_URL: "http://localhost" });
    const cookie = (reg.headers.get("Set-Cookie") ?? "").split(";")[0];
    const call = (path: string, method = "GET", body?: unknown) => app.request(`http://localhost/api${path}`, { method, headers: { "Content-Type": "application/json", Origin: "http://localhost", Cookie: cookie }, body: body ? JSON.stringify(body) : undefined }, env);
    expect((await call("/admin/social")).status).toBe(403);
    sql("UPDATE users SET role = 'admin' WHERE email = 'a@x.at'");
    const s = await (await call("/admin/social/settings", "PUT", { enabled: true })).json() as any;
    expect(s.settings.enabled).toBe(true);
    expect(s.settings.since).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const list = await (await call("/admin/social")).json() as any;
    expect(list.discord).toBe(true);
    expect(list.tournaments.map((t: any) => t.id)).toEqual(["t1"]);
    // Entwurf von Hand
    const c = await call("/admin/social/posts", "POST", { kind: "new", tournament_id: "t1" });
    expect(c.status).toBe(201);
    const post = one<{ caption: string; auto: number }>("SELECT caption, auto FROM social_posts WHERE ref_key = 'new:t1'");
    expect(post.auto).toBe(0);
    expect(post.caption).toMatch(/Startpl|Anmeldung/);
  });
});
