-- Social-Media-Agent: Erinnerung 1–2 Wochen vor Turnierstart (mit freien Startplätzen) standardmäßig aktiv
UPDATE app_settings SET value = value || ',reminder', updated_at = '2026-11-29T15:00:00.000Z'
 WHERE key = 'social_kinds' AND (',' || value || ',') NOT LIKE '%,reminder,%';
