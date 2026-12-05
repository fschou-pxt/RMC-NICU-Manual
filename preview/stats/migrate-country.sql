-- One-time change (2026-12-04): add country to section_views. Earlier rows keep their counts with country
-- "unknown". Run once per database:
--   npx wrangler d1 execute <database> --remote --file stats/migrate-country.sql
CREATE TABLE section_views_new (
  day TEXT NOT NULL, hour INTEGER NOT NULL, page TEXT NOT NULL, section TEXT NOT NULL, source TEXT NOT NULL,
  ask INTEGER NOT NULL, device TEXT NOT NULL, country TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, hour, page, section, source, ask, device, country)
);
INSERT INTO section_views_new (day, hour, page, section, source, ask, device, country, n)
  SELECT day, hour, page, section, source, ask, device, 'unknown', n FROM section_views;
DROP TABLE section_views;
ALTER TABLE section_views_new RENAME TO section_views;
