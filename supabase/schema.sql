-- Apply with Supabase SQL editor. Browser access is read-only through RPC.
create table municipalities (
 id text primary key, prefecture_ja text not null, prefecture_en text not null,
 name_ja text not null, name_en text not null, adapter text not null
);
create table collection_areas (
 id text primary key, municipality_id text not null references municipalities(id),
 neighbourhood_ja text not null, neighbourhood_en text not null, chome integer check(chome>0),
 sector text check(sector in ('west','east')),
 unique nulls not distinct(municipality_id, neighbourhood_ja, chome,sector)
);
create table garbage_categories (id text primary key, name_ja text not null, name_en text not null);
create table official_sources (
 id text primary key, municipality_id text not null references municipalities(id),
 page_url text not null check(page_url like 'https://%'), pdf_url text not null,
 sha256 text not null check(length(sha256)=64), publication_date date, page_updated_at date, checked_at timestamptz not null,
 unique(pdf_url,sha256)
);
create table schedule_versions (
 id text primary key, area_id text not null references collection_areas(id),
 source_id text not null references official_sources(id), status text not null check(status in ('pending_review','validated','published','superseded')),
 start_date date not null, end_date date not null, verified_at timestamptz,
 note text not null, unique(id,area_id,source_id), check(end_date>=start_date),
 check(status not in ('validated','published') or verified_at is not null)
);
create unique index one_published_version on schedule_versions(area_id) where status='published';
-- Actual dates are separate from non-authoritative recurring rule metadata.
create table collection_rules (
 id bigint generated always as identity primary key, version_id text not null references schedule_versions(id),
 category_id text not null references garbage_categories(id), rule jsonb not null, evidence text not null,
 unique(version_id,category_id)
);
create table collection_dates (
 date date not null, category_id text not null references garbage_categories(id), area_id text not null,
 source_id text not null, version_id text not null,
 verification_status text not null check(verification_status in ('verified','source_derived')),
 evidence text not null check(length(evidence)>0), source_page integer not null check(source_page>0),
 primary key(version_id,date,category_id),
 foreign key(version_id,area_id,source_id) references schedule_versions(id,area_id,source_id)
);
create table update_history (
 id bigint generated always as identity primary key, area_id text references collection_areas(id),
 version_id text references schedule_versions(id), checked_at timestamptz not null default now(),
 status text not null, source_url text not null, changes jsonb not null, issues jsonb not null
);
-- A snapshot is written in the same transaction as normalized dates.
create table published_schedules (
 area_id text primary key references collection_areas(id),
 version_id text not null references schedule_versions(id), payload jsonb not null
);

insert into municipalities values ('osaka-daito','大阪府','Osaka','大東市','Daito City','daito_v1');
insert into collection_areas(id,municipality_id,neighbourhood_ja,neighbourhood_en,chome) values ('osaka-daito-morofuku-3','osaka-daito','諸福','Morofuku',3);
insert into garbage_categories values
 ('general','一般ごみ','General garbage'), ('plastic','プラスチック製容器包装','Plastic packaging'),
 ('pet','ペットボトル','PET bottles'), ('cans','空き缶・空きびん','Cans and glass bottles'),
 ('small','燃えない小物','Small non-burnable items');

alter table municipalities enable row level security;
alter table collection_areas enable row level security;
alter table garbage_categories enable row level security;
alter table official_sources enable row level security;
alter table schedule_versions enable row level security;
alter table collection_rules enable row level security;
alter table collection_dates enable row level security;
alter table update_history enable row level security;
alter table published_schedules enable row level security;

create function get_published_schedule(requested_area text) returns jsonb
language sql stable security definer set search_path=public
as $$ select payload from published_schedules where area_id=requested_area $$;
revoke all on function get_published_schedule(text) from public;
grant execute on function get_published_schedule(text) to anon,authenticated;

create function publish_schedule(payload jsonb, source_hash text, audit jsonb) returns void
language plpgsql security definer set search_path=public
as $$
declare
 area text := payload->>'area_id';
 version text := payload->>'version_id';
 source text := payload->'records'->0->>'source_id';
 municipality text;
begin
 if payload->>'status' <> 'verified' or audit->>'status' <> 'validated'
    or payload->>'verified_at' is null or jsonb_array_length(payload->'records')=0 then
   raise exception 'Only validated schedules can be published';
 end if;
 select municipality_id into strict municipality from collection_areas where id=area;
 perform pg_advisory_xact_lock(hashtext(area));
 if exists(select 1 from jsonb_array_elements(payload->'records') r where
     r->>'area_id' is distinct from area or r->>'version_id' is distinct from version or
     r->>'source_id' is distinct from source or (r->>'date')::date not between
       (payload->'coverage'->>'start')::date and (payload->'coverage'->>'end')::date) then
   raise exception 'Inconsistent date provenance or coverage';
 end if;
 insert into official_sources values(source,municipality,payload->>'source_url',payload->>'pdf_url',source_hash,
   (payload->>'publication_date')::date,(payload->>'page_updated_at')::date,(payload->>'checked_at')::timestamptz)
 on conflict(id) do update set checked_at=excluded.checked_at,publication_date=excluded.publication_date,page_updated_at=excluded.page_updated_at
   where official_sources.sha256=excluded.sha256;
 if not found then raise exception 'Source id already bound to different bytes'; end if;
 update schedule_versions set status='superseded' where area_id=area and status='published' and id<>version;
 insert into schedule_versions values(version,area,source,'published',
    (payload->'coverage'->>'start')::date,(payload->'coverage'->>'end')::date,
    (payload->>'verified_at')::timestamptz,payload->>'note')
 on conflict(id) do update set status='published',verified_at=excluded.verified_at,note=excluded.note;
 delete from collection_dates where version_id=version;
 insert into collection_dates(date,category_id,area_id,source_id,version_id,verification_status,evidence,source_page)
 select (r->>'date')::date,r->>'category_id',area,source,version,r->>'status',r->>'evidence',(r->>'source_page')::int
 from jsonb_array_elements(payload->'records') r;
 insert into collection_rules(version_id,category_id,rule,evidence)
 select version,key,value,value->>'evidence' from jsonb_each(payload->'rules')
 on conflict(version_id,category_id) do update set rule=excluded.rule,evidence=excluded.evidence;
 insert into published_schedules values(area,version,payload)
 on conflict(area_id) do update set version_id=excluded.version_id,payload=excluded.payload;
 insert into update_history(area_id,version_id,checked_at,status,source_url,changes,issues)
 values(area,version,(audit->>'checked_at')::timestamptz,audit->>'status',audit->>'source_url',audit->'changes',audit->'issues');
end $$;
revoke all on function publish_schedule(jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function publish_schedule(jsonb,text,jsonb) to service_role;


-- Publish all supported Daito addresses in one transaction. Unknown addresses
-- receive no dates. Only the backend service role can register/publish areas.
create function publish_daito_schedules(payloads jsonb, source_hash text, audit jsonb) returns void
language plpgsql security definer set search_path=public
as $$
declare item jsonb; addr jsonb;
begin
 if jsonb_typeof(payloads) is distinct from 'array' or jsonb_array_length(payloads)=0
    or audit->>'status' is distinct from 'validated' then
   raise exception 'A complete validated batch is required';
 end if;
 perform pg_advisory_xact_lock(hashtext('osaka-daito-citywide'));
 for item in select value from jsonb_array_elements(payloads) loop
   addr:=item->'address';
   if addr->>'id' is distinct from item->>'area_id' or addr->>'profile_id' is null
      or addr->>'status' is distinct from 'supported' then
     raise exception 'Invalid Daito address mapping';
   end if;
   insert into collection_areas(id,municipality_id,neighbourhood_ja,neighbourhood_en,chome,sector)
   values(addr->>'id','osaka-daito',addr->>'neighbourhood_ja',addr->>'neighbourhood_en',
          (addr->>'chome')::int,addr->>'sector')
   on conflict(id) do nothing;
   perform publish_schedule(item,source_hash,audit);
 end loop;
end $$;
revoke all on function publish_daito_schedules(jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function publish_daito_schedules(jsonb,text,jsonb) to service_role;
