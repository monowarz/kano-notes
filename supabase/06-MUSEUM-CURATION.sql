-- Kano 1.5.0: additive, repeatable migration. Run after 04 and 05.
-- No new tables, RLS policies, storage buckets, accounts, or grants.
begin;
create or replace function public.kano_preserve_museum_curation()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare field text; value_json jsonb; entry jsonb; target text; seen text[]; fields text[];
begin
 if new.kind='note' then fields:=array['museumSpaceIds','museumConnections'];
 elsif new.kind='space' then fields:=array['museumParent'];
 else return new; end if;
 if new.payload->'deleted'='true'::jsonb then
  new.payload:=new.payload-fields;
  return new;
 end if;
 foreach field in array fields loop
  if tg_op='UPDATE' then
   if old.kind=new.kind and old.payload ? field and not(new.payload ? field) then
    new.payload:=new.payload||jsonb_build_object(field,old.payload->field);
   end if;
  end if;
  if not(new.payload ? field) then continue; end if;
  value_json:=new.payload->field;
  if field='museumParent' then
   if value_json='null'::jsonb then continue; end if;
   if jsonb_typeof(value_json) is distinct from 'string' or (new.payload->>field) !~ '^[A-Za-z0-9_-]{1,128}$'
    or (new.payload->>field) in ('inbox',new.payload->>'id') then
     raise exception 'Invalid parent space' using errcode='22023';
   end if;
  else
   if jsonb_typeof(value_json) is distinct from 'array' then raise exception 'Invalid curation array' using errcode='22023'; end if;
   if jsonb_array_length(value_json)> (case when field='museumSpaceIds' then 32 else 100 end) then raise exception 'Too many curation references' using errcode='22023'; end if;
   seen:=array[]::text[];
   for entry in select value from jsonb_array_elements(value_json) loop
    if field='museumSpaceIds' then
     if jsonb_typeof(entry) is distinct from 'string' then raise exception 'Invalid space membership' using errcode='22023'; end if;
     target:=entry #>> '{}';
     if target='inbox' then raise exception 'Invalid extra Inbox membership' using errcode='22023'; end if;
    else
     if jsonb_typeof(entry) is distinct from 'object' or (entry-array['targetId','kind','context'])<>'{}'::jsonb
      or jsonb_typeof(entry->'targetId') is distinct from 'string'
      or jsonb_typeof(entry->'kind') is distinct from 'string' or entry->>'kind' not in ('related','inspired','expands','contrasts','reference')
      or (entry ? 'context' and (jsonb_typeof(entry->'context') is distinct from 'string' or length(entry->>'context')>300))
      or entry->>'targetId'=new.payload->>'id' then raise exception 'Invalid connection' using errcode='22023'; end if;
     target:=entry->>'targetId';
    end if;
    if target !~ '^[A-Za-z0-9_-]{1,128}$' or target=any(seen) then raise exception 'Invalid or duplicate curation reference' using errcode='22023'; end if;
    seen:=array_append(seen,target);
   end loop;
  end if;
 end loop;
 if octet_length(new.payload::text)+128>4194304 then raise exception 'Museum curation record too large' using errcode='22023'; end if;
 return new;
end;
$$;
revoke all on function public.kano_preserve_museum_curation() from public, anon, authenticated;
drop trigger if exists kano_preserve_museum_curation on public.kano_sync_records;
create trigger kano_preserve_museum_curation before insert or update on public.kano_sync_records
for each row execute function public.kano_preserve_museum_curation();
-- Isolated transactional smoke tests; failure rolls back the migration.
create temporary table kano_curation_probe(kind text,payload jsonb) on commit drop;
create trigger kano_curation_probe_trigger before insert or update on kano_curation_probe
for each row execute function public.kano_preserve_museum_curation();
do $$
begin
 insert into kano_curation_probe values ('note','{"id":"a","museumSpaceIds":["s"],"museumConnections":[{"targetId":"b","kind":"related","context":"Theme"}]}');
 update kano_curation_probe set payload='{"id":"a","title":"Older client edit"}';
 if (select payload->'museumSpaceIds' from kano_curation_probe) is distinct from '["s"]'::jsonb then raise exception 'Membership preservation failed'; end if;
 if (select payload->'museumConnections'->0->>'targetId' from kano_curation_probe) is distinct from 'b' then raise exception 'Connection preservation failed'; end if;
 begin
  update kano_curation_probe set payload='{"id":"a","museumConnections":[{"targetId":"a","kind":"related"}]}';
  raise exception 'Self connection accepted';
 exception when invalid_parameter_value then null;
 end;
 update kano_curation_probe set payload='{"id":"a","museumSpaceIds":[],"museumConnections":[]}';
 if (select payload->'museumSpaceIds' from kano_curation_probe) is distinct from '[]'::jsonb then raise exception 'Clear failed'; end if;
 update kano_curation_probe set payload='{"id":"a","deleted":true}';
 if (select payload ? 'museumConnections' or payload ? 'museumSpaceIds' from kano_curation_probe) then raise exception 'Deleted metadata not scrubbed'; end if;
 delete from kano_curation_probe;
 insert into kano_curation_probe values ('space','{"id":"child","museumParent":"parent"}');
 update kano_curation_probe set payload='{"id":"child","name":"Updated name"}';
 if (select payload->>'museumParent' from kano_curation_probe) is distinct from 'parent' then raise exception 'Parent preservation failed'; end if;
 begin
  update kano_curation_probe set payload='{"id":"child","museumParent":"child"}';
  raise exception 'Self parent accepted';
 exception when invalid_parameter_value then null;
 end;
 update kano_curation_probe set payload='{"id":"child","museumParent":null}';
 if (select payload->'museumParent' from kano_curation_probe) is distinct from 'null'::jsonb then raise exception 'Parent clear failed'; end if;
end;
$$;
commit;
select 'Kano 1.5 curation migration and smoke tests passed' as result;
