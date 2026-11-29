// Startplätze eines Turniers (1:1 wie web/src/lib/slotCalculator.js → computeSlotStats, für den Server):
// Spieltage × Startzeiten × Bahnen je Spielort. Belegt = Eintrag im Startplan (Spieler, Mannschaft oder Platzhalter).
// Vergangene, nicht belegte Startzeiten (Start + 60 Min.) sind nicht mehr buchbar und zählen nicht als frei.

export interface SlotTournament { id: string; mode: string; date: string | null; day_configs: string | null; venues: string | null; location: string | null; lane_count: number | null; slot_duration: number | null }
export interface SlotSchedule { day: string | null; start_time: string | null; lane: number | null; venue: string | null; player_id: string | null; team_id: string | null; is_placeholder: number | boolean | null }
export interface SlotStats { total: number; occupied: number; free: number }

const DEFAULT_DAYS = [{ name: "Tag 1", date: null as string | null, startHour: 8, startMinute: 0, endHour: 18, endMinute: 0 }];
const GRACE_MINUTES = 60;

function parseDays(s: string | null) {
  try { const d = JSON.parse(s || ""); if (Array.isArray(d) && d.length) return d; } catch { /* Standard */ }
  return null;
}
function venueLanes(t: SlotTournament): number[] {
  try {
    const v = JSON.parse(t.venues || "");
    if (Array.isArray(v) && v.length) return v.map((x) => Number(x?.lane_count) || 4);
  } catch { /* Einzel-Spielort */ }
  return [t.lane_count || 4];
}
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Startzeit + Puffer schon vorbei? (Wiener Wanduhr 'YYYY-MM-DDTHH:MM:SS') */
function inPast(date: string | null, time: string, nowWall: string) {
  if (!date) return false;
  const [h, m] = time.split(":").map(Number);
  const until = h * 60 + m + GRACE_MINUTES;
  return `${date.slice(0, 10)}T${hhmm(Math.min(until, 24 * 60 - 1))}:00` < nowWall;
}

export function computeSlotStats(t: SlotTournament, schedules: SlotSchedule[], nowWall: string): SlotStats | null {
  if (t.mode === "final") return null;
  const days = parseDays(t.day_configs) ?? DEFAULT_DAYS;
  const lanes = venueLanes(t);
  const dur = t.slot_duration || 60;
  const taken = new Set<string>();
  for (const s of schedules) {
    if (!(s.player_id || s.is_placeholder || s.team_id)) continue;
    taken.add(`${s.day || "Tag 1"}|${s.start_time}|${s.lane}|${s.venue != null && s.venue !== "" ? s.venue : "0"}`);
  }
  let total = 0, occupied = 0, past = 0;
  for (const day of days) {
    const name = day.name || "Tag 1";
    const start = (day.startHour ?? 8) * 60 + (day.startMinute ?? 0);
    const end = (day.endHour ?? 18) * 60 + (day.endMinute ?? 0);
    for (let m = start; m < end; m += dur) {
      const time = hhmm(m);
      lanes.forEach((laneCount, vi) => {
        for (let lane = 1; lane <= laneCount; lane++) {
          total++;
          if (taken.has(`${name}|${time}|${lane}|${vi}`)) occupied++;
          else if (inPast(day.date || t.date, time, nowWall)) past++;
        }
      });
    }
  }
  return { total, occupied, free: Math.max(0, total - occupied - past) };
}
