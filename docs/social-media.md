# Social-Media-Agent (Facebook, Instagram, Discord)

Postet die 9-Pin Tour und 9PinFuture **vollautomatisch** – gleicher Aufbau und **dieselben Kanäle** wie der Agent von 9pinfantasy.

## Was er postet

| Beitrag | wann | Bilder |
|---|---|---|
| **Neues Turnier** | 30 Min. nach dem Anlegen (Zeit für Logo/Text) | Ankündigung: Abzeichen, Name, Kategorie, Datum, Ort, Format, freie Startplätze |
| **Erinnerung** | 14–7 Tage vor dem ersten Spieltag, ab 10:00 (nicht, wenn erst vor < 2 Tagen angelegt) | Countdown „Noch X Tage“ + freie Startplätze, Aufruf zur Anmeldung (ausgebucht/Einladung angepasst) |
| **Turnierstart** | am ersten Spieltag ab 08:00 | „Heute live“: erster Start, Mannschaften/Starter, Livestream |
| **Zwischenstand** | nach jedem Spieltag außer dem letzten, ab 21:30 – nur wenn an dem Tag Ergebnisse eingetragen wurden | Top 5 Herren/Damen (Future: Top 3 je Altersklasse) |
| **Endergebnis** | 15 Min. nach „Turnier abschließen“ | Top 5 Herren/Damen mit Kegel und Tour-Punkten + Tour-Rangliste (Future: Top 3 je Altersklasse/Geschlecht, mehrere Bilder) |

- 9PinFuture-Turniere bekommen grünes Design und eigene Hashtags (`#9PinFuture`). Abschaltbar; ist die Future-Serie in der App ausgeblendet, wird sie auch nicht gepostet.
- **Finalturniere** bekommen nur „Neues Turnier“ und „Turnierstart“ (Sieger stehen erst nach den K.-o.-Duellen fest).
- Nachtruhe 23:00–07:30, höchstens ein Beitrag je 10-Minuten-Lauf.
- Beim **Einschalten** startet der Agent „ab jetzt“: ältere Turniere werden nicht nachgepostet. Einzelne Beiträge lassen sich unter **Admin-Werkzeuge → Social Media → „Beitrag von Hand“** erstellen.
- Jede Beitragsart einzeln ein-/ausschaltbar. „Vollautomatisch“ aus → Entwürfe, die im Admin geprüft und mit „Jetzt posten“ freigegeben werden.

## Technik
- Zeitplan: Cron alle 10 Minuten (`wrangler.jsonc`), `runSocialStep` in `src/worker/services/social.ts`, Regeln in `src/rules/social.ts` (Tests: `test/social.test.ts`).
- Bilder (JPEG 1080 × 1350) zeichnet der **Cloudflare-Browser** auf der Seite `/social-render.html` mit demselben Code wie die Admin-Vorschau (`web/src/lib/socialImages.js`), gespeichert in D1, öffentlich unter `/api/social/media/<zufällige-id>.jpg` (von dort holt Meta sie; nach 30 Tagen gelöscht).
- Browser-Zeit: Gratis-Plan 10 Min./Tag **je Cloudflare-Konto** – geteilt mit 9pinfantasy. Die Tour nimmt sich höchstens 2 Min./Tag (ein Beitrag ≈ 10–20 s).
- Nach 3 Fehlversuchen beim Zeichnen bleibt der Beitrag als Entwurf liegen. Fehlgeschlagenes Posten: „Erneut senden“ schickt nur an die Plattform, die gefehlt hat.

## Einrichtung (einmalig, ca. 10 Minuten)
Die Zugänge von 9pinfantasy werden wiederverwendet. GitHub zeigt gespeicherte Secrets nicht mehr an – deshalb die Werte einmal neu holen:

1. **Meta-Seiten-Token:** developers.facebook.com → Tools → **Graph API Explorer** → oben die App „9pinfantasy Poster“ wählen → User-Token mit denselben Berechtigungen generieren (`pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management`) → im **Access Token Debugger** verlängern → im Explorer `me/accounts` abfragen → `access_token` der Seite kopieren (Debugger: „Läuft ab: Nie“). Der Token von 9pinfantasy bleibt dabei gültig.
2. **Discord:** Server → Kanal → Kanal bearbeiten → Integrationen → Webhooks → **Neuer Webhook** → Name „9-Pin Tour“ (eigenes Logo möglich) → Webhook-URL kopieren. (Anderer Kanal? Einfach dort den Webhook anlegen.)
3. **GitHub** → Repo `9pintour` → Settings → Secrets and variables → Actions → New repository secret:
   `META_PAGE_TOKEN` = Seiten-Token, `DISCORD_WEBHOOK_URL` = Webhook-URL (beides nie in einen Chat kopieren).
4. Actions → „Testen & Veröffentlichen“ → **Run workflow**.
5. 9pintour.at → Admin-Werkzeuge → **Social Media** → „Verbindung prüfen“ (zeigt Seite + @Instagram) → **Agent einschalten**.

Token ungültig (z. B. Facebook-Passwort geändert)? Schritt 1 wiederholen – bei 9pinfantasy und hier.
