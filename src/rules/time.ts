// Alle fachlichen Zeiten sind Wiener Ortszeit. Vergleiche laufen über
// "Wanduhr-Strings" 'YYYY-MM-DDTHH:MM:SS' (lexikografisch sortierbar),
// unabhängig von Server- oder Geräte-Zeitzone.

export const TZ = "Europe/Vienna";

const fmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TZ,
  hour12: false,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** UTC-Zeitpunkt → Wiener Wanduhr 'YYYY-MM-DDTHH:MM:SS' */
export function toViennaWall(instant: Date | string | number): string {
  return fmt.format(new Date(instant)).replace(" ", "T");
}

/** Jetzt als Wiener Wanduhr */
export function viennaNow(now: Date = new Date()): string {
  return toViennaWall(now);
}

/** Wanduhr-String auf Sekunden normalisieren ('2026-01-16T18:00' → '...:00') */
export function normalizeWall(wall: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(wall)) return `${wall}T00:00:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wall)) return `${wall}:00`;
  return wall.slice(0, 19);
}

/** Deadline für Team-Abgabe: 09:00 Wiener Zeit am Spieltagsdatum */
export function teamDeadline(matchdayDate: string): string {
  return `${matchdayDate}T09:00:00`;
}

/** Spielbeginn: eigene start_time, sonst 09:00 am Spieltags-/Rundendatum */
export function gameStart(startTime: string | null | undefined, date: string | null | undefined): string | null {
  if (startTime) return normalizeWall(startTime);
  if (date) return `${date}T09:00:00`;
  return null;
}

/** Wiener Wanduhr → UTC-Date (für Countdown im Client); berücksichtigt Sommerzeit */
export function viennaWallToUtc(wall: string): Date {
  const w = normalizeWall(wall);
  const asUtc = new Date(`${w}Z`);
  // Offset iterativ bestimmen (2 Durchläufe reichen auch an Umstellungstagen)
  let guess = asUtc.getTime();
  for (let i = 0; i < 2; i++) {
    const shown = new Date(`${toViennaWall(guess)}Z`).getTime();
    guess += asUtc.getTime() - shown;
  }
  return new Date(guess);
}
