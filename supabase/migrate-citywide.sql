-- Existing V1 databases: apply before updating the RPC definitions below.
-- Fresh databases should use schema.sql instead.
alter table collection_areas alter column chome drop not null;
alter table collection_areas add column if not exists sector text check(sector in ('west','east'));
alter table collection_areas drop constraint if exists collection_areas_municipality_id_neighbourhood_ja_chome_key;
alter table collection_areas add constraint collection_areas_location_key
 unique nulls not distinct(municipality_id,neighbourhood_ja,chome,sector);
alter table collection_rules add constraint collection_rules_version_category_key unique(version_id,category_id);
-- Then run the CREATE OR REPLACE FUNCTION statements from citywide-functions.sql.
