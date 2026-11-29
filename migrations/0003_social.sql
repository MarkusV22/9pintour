-- Social-Media-Agent (wie bei 9pinfantasy): Beiträge zu neuen, laufenden und beendeten Turnieren (9-Pin Tour + 9PinFuture)
-- für Facebook, Instagram und Discord. Vollautomatisch: Cloudflare-Browser zeichnet die Bilder, danach wird sofort gepostet.
-- kind:   new (neues Turnier) | live (Turnier startet) | standings (Zwischenstand nach einem Spieltag) | results (Endergebnis) | service (von Hand)
-- status: draft → approved → published | failed ; discarded
CREATE TABLE social_posts (
  id               TEXT PRIMARY KEY,
  kind             TEXT NOT NULL,
  ref_key          TEXT NOT NULL UNIQUE,                 -- z. B. 'results:<turnier>' bzw. 'standings:<turnier>:<datum>' – verhindert Doppelte
  tournament_id    TEXT REFERENCES tournaments(id) ON DELETE SET NULL,
  title            TEXT NOT NULL,
  scheduled_at     TEXT NOT NULL,                        -- UTC ISO
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','published','failed','discarded')),
  caption          TEXT NOT NULL,
  payload          TEXT NOT NULL,                        -- JSON: Daten für die Bilder (im Browser gezeichnet)
  platforms        TEXT NOT NULL DEFAULT 'facebook,instagram',
  image_count      INTEGER NOT NULL DEFAULT 0,
  fb_post_id       TEXT,
  ig_media_id      TEXT,
  discord_message_id TEXT,
  error            TEXT,
  auto             INTEGER NOT NULL DEFAULT 0,            -- 1 = ohne Freigabe automatisch posten
  render_token     TEXT,                                 -- Einmal-Schlüssel für die Zeichen-Seite (/social-render.html)
  render_attempts  INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  approved_at      TEXT,
  approved_by      TEXT,
  published_at     TEXT
);
CREATE INDEX idx_social_status ON social_posts(status, scheduled_at);

-- Bilder je Beitrag (JPEG 1080 × 1350), öffentlich unter /api/social/media/<id>.jpg (Meta lädt sie von dort)
CREATE TABLE social_media (
  id          TEXT PRIMARY KEY,                          -- zufällig, nicht erratbar
  post_id     TEXT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  idx         INTEGER NOT NULL,
  mime        TEXT NOT NULL DEFAULT 'image/jpeg',
  data        BLOB NOT NULL,
  created_at  TEXT NOT NULL,
  UNIQUE (post_id, idx)
);

-- Start ausgeschaltet: beim Einschalten im Admin wird social_since gesetzt → nur was danach passiert, wird gepostet
INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES
  ('social_enabled', 'false', '2026-11-29T00:00:00.000Z'),
  ('social_auto', 'true', '2026-11-29T00:00:00.000Z'),
  ('social_kinds', 'new,live,standings,results', '2026-11-29T00:00:00.000Z'),
  ('social_future', 'true', '2026-11-29T00:00:00.000Z');
