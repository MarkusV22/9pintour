// Social-Media-Agent der 9-Pin Tour: wann welcher Beitrag fällig ist und wie sein Text lautet (reine Funktionen, testbar).
// Alle Zeiten als Wiener Wanduhr 'YYYY-MM-DDTHH:MM:SS' (siehe rules/time.ts).

export type SocialKind = "new" | "reminder" | "live" | "standings" | "results" | "service";
export const AUTO_KINDS: Exclude<SocialKind, "service">[] = ["new", "reminder", "live", "standings", "results"];
export const SOCIAL_KINDS: SocialKind[] = [...AUTO_KINDS, "service"];
export const KIND_LABEL: Record<SocialKind, string> = {
  new: "Neues Turnier", reminder: "Erinnerung", live: "Turnierstart", standings: "Zwischenstand", results: "Endergebnis", service: "Service",
};

// ------------------------------------------------------------------ Zeitplan
/** Turnier in der Form, die der Zeitplan braucht */
export interface PlanTournament {
  id: string;
  series: "standard" | "future";
  mode: string;                    // 'normal' | 'final'
  status: string;                  // geplant | laufend | abgeschlossen
  created_wall: string;            // Anlage (Wiener Zeit)
  updated_wall: string;            // letzte Änderung – beim Abschluss = Zeitpunkt des Abschlusses
  days: string[];                  // Spieltage (YYYY-MM-DD), sortiert
  score_days: string[];            // Tage (Wiener Zeit), an denen Ergebnisse eingetragen wurden
  has_results: boolean;            // Platzierungen vergeben (abgeschlossen)
}
export interface PlanOptions { since: string; kinds: string[]; future: boolean }
export interface DuePost { kind: Exclude<SocialKind, "service">; tournament_id: string; ref_key: string; day?: string }

export const refKey = (kind: SocialKind, tournamentId: string, day?: string) => `${kind}:${tournamentId}${day ? `:${day}` : ""}`;

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const addMinutes = (wall: string, n: number) => new Date(new Date(`${wall.slice(0, 19)}Z`).getTime() + n * 60_000).toISOString().slice(0, 19);

/** Nachtruhe: zwischen 23:00 und 07:30 wird nichts gepostet */
export const isQuietTime = (wall: string) => wall.slice(11, 16) >= "23:00" || wall.slice(11, 16) < "07:30";

/**
 * Welche Beiträge sind jetzt fällig? (in Reihenfolge: Ergebnisse, Zwischenstände, Start, Neu)
 * - new:       Turnier angelegt nach dem Einschalten (since), frühestens 30 Min. nach Anlage (Logo/Text nachtragen), noch nicht vorbei
 * - reminder:  1–2 Wochen vor dem ersten Spieltag (ab 14 Tage vorher, 10:00), mit freien Startplätzen – nicht, wenn das Turnier
 *              erst vor weniger als 2 Tagen angelegt wurde (dann war gerade „Neues Turnier“)
 * - live:      am ersten Spieltag ab 08:00 (oder sobald „laufend“ gesetzt ist, wenn der erste Tag erreicht ist)
 * - standings: nach jedem Spieltag außer dem letzten, ab 21:30 bis zum nächsten Mittag – nur wenn an dem Tag Ergebnisse eingetragen wurden
 * - results:   15 Min. nach dem Abschluss (Platzierungen vergeben), höchstens 7 Tage nach dem letzten Spieltag
 * Finalturniere (Gruppenphase + K.-o.) bekommen nur „new“ und „live“ – die Sieger stehen erst nach den Duellen fest.
 */
export function duePosts(nowWall: string, list: PlanTournament[], o: PlanOptions): DuePost[] {
  if (isQuietTime(nowWall)) return [];
  const today = nowWall.slice(0, 10);
  const sinceDay = o.since.slice(0, 10);
  const on = (k: string) => o.kinds.includes(k);
  const out: DuePost[] = [];
  for (const t of list) {
    if (t.series === "future" && !o.future) continue;
    const first = t.days[0] ?? null, last = t.days[t.days.length - 1] ?? null;
    const normal = t.mode !== "final";
    if (on("results") && normal && t.status === "abgeschlossen" && t.has_results && t.updated_wall >= o.since
      && addMinutes(t.updated_wall, 15) <= nowWall && (!last || today <= addDays(last, 7))) {
      out.push({ kind: "results", tournament_id: t.id, ref_key: refKey("results", t.id) });
    }
    if (t.status === "abgeschlossen") continue;
    if (on("standings") && normal) {
      for (const d of t.days.slice(0, -1)) {
        if (d < sinceDay || !t.score_days.includes(d)) continue;
        const from = `${d}T21:30:00`, until = `${addDays(d, 1)}T12:00:00`;
        if (nowWall >= from && nowWall < until) out.push({ kind: "standings", tournament_id: t.id, ref_key: refKey("standings", t.id, d), day: d });
      }
    }
    if (on("live") && first && first >= sinceDay && today >= first && (!last || today <= last)
      && (nowWall >= `${first}T08:00:00` || t.status === "laufend")) {
      out.push({ kind: "live", tournament_id: t.id, ref_key: refKey("live", t.id) });
    }
    if (on("reminder") && first && t.status === "geplant" && today >= addDays(first, -14) && today <= addDays(first, -7)
      && nowWall.slice(11, 16) >= "10:00" && addMinutes(t.created_wall, 2 * 1440) <= nowWall) {
      out.push({ kind: "reminder", tournament_id: t.id, ref_key: refKey("reminder", t.id) });
    }
    if (on("new") && t.created_wall >= o.since && addMinutes(t.created_wall, 30) <= nowWall && (!last || today <= last)
      && !(first && today >= first)) { // läuft schon → dann kommt gleich der Start-Beitrag
      out.push({ kind: "new", tournament_id: t.id, ref_key: refKey("new", t.id) });
    }
  }
  const order = { results: 0, standings: 1, live: 2, reminder: 3, new: 4 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** Spieltage eines Turniers: Daten aus day_configs, sonst Beginn/Ende */
export function tournamentDays(t: { date: string | null; end_date: string | null; day_configs: string | null }): string[] {
  let days: string[] = [];
  try {
    const d = JSON.parse(t.day_configs || "[]");
    if (Array.isArray(d)) days = d.map((x) => (typeof x?.date === "string" ? x.date.slice(0, 10) : "")).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x));
  } catch { /* keine Tageskonfiguration */ }
  if (!days.length) days = [t.date, t.end_date].filter((x): x is string => !!x).map((x) => x.slice(0, 10));
  return [...new Set(days)].sort();
}

// ------------------------------------------------------------------ Inhalte
/** Markenbilder (absolute Adressen): Banner, Tour-Logo, Abzeichen der Kategorie bzw. 9PinFuture */
export interface Brand { banner: string | null; tour: string | null; badge: string | null }
export interface TournamentRef {
  brand?: Brand;
  id: string; name: string; series: "standard" | "future"; tier: string; category: string | null; location: string | null;
  logo: string | null; days: string[]; link: string;
}
export interface Row { rank: number; name: string; club: string | null; value: string; extra?: string | null }
export interface Group { name: string; rows: Row[]; total?: number }
/** Startplätze: gesamt und noch frei (null = nicht berechenbar, z. B. Finalturnier) */
export interface Slots { total: number; free: number }
export interface NewPayload { t: TournamentRef; format: string; registration: "offen" | "einladung"; lanes: number | null; description: string | null; slots?: Slots | null }
export interface ReminderPayload { t: TournamentRef; format: string; registration: "offen" | "einladung"; days_left: number; slots: Slots | null }
export interface LivePayload { t: TournamentRef; day: string; first_start: string | null; teams: number; starters: number; livestream: string | null; venues: string[] }
export interface StandingsPayload { t: TournamentRef; day: string; day_no: number; groups: Group[] }
export interface ResultsPayload { t: TournamentRef; groups: Group[]; participants: number; ranking: { season: string; groups: Group[] } | null }
export interface ServicePayload { t: null; brand?: Brand; title: string; subtitle: string; body: string }

export const HASHTAGS_TOUR = "#9PinTour #Sportkegeln #Kegeln #Kegelsport #Kegelturnier";
export const HASHTAGS_FUTURE = "#9PinFuture #9PinTour #Nachwuchs #Sportkegeln #Kegeln #Kegelsport";
const tags = (t: TournamentRef) => (t.series === "future" ? HASHTAGS_FUTURE : HASHTAGS_TOUR);

const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export const fmtDay = (d: string) => `${WD[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const fmtShort = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;

/** „Sa 05.12.2026“, „Sa 05.12. – So 06.12.2026“ oder bei vielen Tagen „05.12.2026 – 31.01.2027 (8 Spieltage)“ */
export function fmtDays(days: string[]): string {
  if (!days.length) return "Termin folgt";
  if (days.length === 1) return fmtDay(days[0]);
  const a = days[0], b = days[days.length - 1];
  if (days.length === 2) return `${fmtDay(a).slice(0, -4)} – ${fmtDay(b)}`;
  return `${fmtShort(a)}${a.slice(0, 4) !== b.slice(0, 4) ? a.slice(0, 4) : ""} – ${fmtShort(b)}${b.slice(0, 4)} (${days.length} Spieltage)`;
}

export const teamFormat = (teamSize: number | null, category: string | null) => {
  const n = teamSize ?? 1;
  const kind = n <= 1 ? "Einzelwertung" : `${n}er-Mannschaften`;
  return category ? `${kind} · ${category}` : kind;
};

const MEDAL = ["🥇", "🥈", "🥉"];
const rowLine = (r: Row) => `${MEDAL[r.rank - 1] ?? `${r.rank}.`} ${r.name}${r.club ? ` (${r.club})` : ""} – ${r.value}`;

/** Zeile zu den Startplätzen bzw. zur Anmeldung */
export function slotsLine(registration: string, slots: Slots | null | undefined): string {
  if (registration !== "offen") return "✉️ Teilnahme auf Einladung des Veranstalters.";
  if (!slots || !slots.total) return "✍️ Anmeldung ist offen – jetzt Startplatz sichern!";
  if (slots.free <= 0) return "✅ Alle Startplätze sind vergeben – danke für die vielen Anmeldungen!";
  return `🎟️ Noch ${slots.free} von ${slots.total} Startplätzen frei – jetzt anmelden!`;
}

export function captionNew(p: NewPayload): string {
  const t = p.t;
  const lines = [
    t.series === "future" ? "🌱 Neues 9PinFuture-Turnier für unseren Nachwuchs!" : "🎳 Neues Turnier auf der 9-Pin Tour!", "",
    `🏆 ${t.name}`, `🏷️ ${t.tier}`, `📅 ${fmtDays(t.days)}`,
  ];
  if (t.location) lines.push(`📍 ${t.location}`);
  lines.push(`👥 ${p.format}`);
  lines.push("", slotsLine(p.registration, p.slots));
  lines.push(`Alle Infos & Startplan 👉 ${t.link}`, "", tags(t));
  return lines.join("\n");
}

export function captionReminder(p: ReminderPayload): string {
  const t = p.t;
  const lines = [
    `⏰ ${p.days_left === 1 ? "Morgen" : `In ${p.days_left} Tagen`} geht's los: ${t.name}!`, "",
    `🏷️ ${t.tier}`, `📅 ${fmtDays(t.days)}`,
  ];
  if (t.location) lines.push(`📍 ${t.location}`);
  lines.push(`👥 ${p.format}`, "", slotsLine(p.registration, p.slots));
  lines.push(`${p.registration === "offen" ? "Anmeldung" : "Infos"} & Startplan 👉 ${t.link}`, "", tags(t));
  return lines.join("\n");
}

export function captionLive(p: LivePayload): string {
  const t = p.t;
  const lines = [`🔴 Heute geht's los: ${t.name}!`, ""];
  if (t.location) lines.push(`📍 ${t.location}`);
  if (p.first_start) lines.push(`🕘 Erster Start um ${p.first_start} Uhr`);
  const who = [p.teams > 1 ? `${p.teams} Mannschaften` : "", p.starters ? `${p.starters} Starter${t.series === "future" ? "innen und Starter" : ""}` : ""].filter(Boolean).join(" · ");
  if (who) lines.push(`👥 ${who}`);
  if (t.days.length > 1) lines.push(`📅 ${fmtDays(t.days)}`);
  if (p.livestream) lines.push(`📺 Livestream: ${p.livestream}`);
  lines.push("", t.series === "future" ? "Viel Erfolg unserem Nachwuchs – Gut Holz! 🍀" : "Gut Holz an alle Starter! 🍀", `Live-Ergebnisse 👉 ${t.link}`, "", tags(t));
  return lines.join("\n");
}

export function captionStandings(p: StandingsPayload): string {
  const t = p.t;
  const lines = [`📊 Zwischenstand ${t.name} nach Spieltag ${p.day_no} (${fmtDay(p.day)})`, ""];
  for (const g of p.groups) {
    lines.push(`${g.name}:`);
    g.rows.slice(0, 3).forEach((r) => lines.push(rowLine(r)));
    lines.push("");
  }
  lines.push(`Kompletter Zwischenstand 👉 ${t.link}`, "", tags(t));
  return lines.join("\n");
}

export function captionResults(p: ResultsPayload): string {
  const t = p.t;
  const lines = [`🏆 ${t.name} ist entschieden!`, `${t.tier} · ${fmtDays(t.days)}${t.location ? ` · ${t.location}` : ""}`, ""];
  for (const g of p.groups) {
    lines.push(`${g.name}:`);
    g.rows.slice(0, 3).forEach((r) => lines.push(rowLine(r)));
    lines.push("");
  }
  if (p.participants) lines.push(`${p.participants} Teilnehmer${t.series === "future" ? "innen und Teilnehmer" : ""} – herzliche Gratulation an alle Platzierten! 👏`);
  if (p.ranking?.groups.some((g) => g.rows.length)) {
    const lead = p.ranking.groups.filter((g) => g.rows[0]).map((g) => `${g.name}: ${g.rows[0].name} (${g.rows[0].value})`).join(" · ");
    lines.push(`📈 Tour-Rangliste ${p.ranking.season} – an der Spitze: ${lead}`);
  }
  lines.push(`Alle Ergebnisse 👉 ${t.link}`, "", tags(t));
  return lines.join("\n");
}

export function captionFor(kind: SocialKind, payload: unknown): string {
  switch (kind) {
    case "new": return captionNew(payload as NewPayload);
    case "reminder": return captionReminder(payload as ReminderPayload);
    case "live": return captionLive(payload as LivePayload);
    case "standings": return captionStandings(payload as StandingsPayload);
    case "results": return captionResults(payload as ResultsPayload);
    case "service": return "";
  }
}

export function titleFor(kind: SocialKind, payload: unknown): string {
  if (kind === "service") return `Service: ${(payload as ServicePayload).title}`.slice(0, 120);
  const p = payload as { t: TournamentRef; day?: string; day_no?: number };
  const extra = kind === "standings" && p.day_no ? ` (Spieltag ${p.day_no})` : "";
  return `${KIND_LABEL[kind]}${extra} – ${p.t.name}`.slice(0, 120);
}
