create or replace function publish_schedule(payload jsonb, source_hash text, audit jsonb) returns void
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
create or replace function publish_daito_schedules(payloads jsonb, source_hash text, audit jsonb) returns void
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
