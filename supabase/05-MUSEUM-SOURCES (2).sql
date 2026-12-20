-- Kano 1.4.0 additive, repeatable migration. Run AFTER 04-MUSEUM-ITEMS.sql.
-- Existing records, auth, RLS, storage and access grants remain unchanged.
begin;
create or replace function public.kano_preserve_museum_source()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare s jsonb; m jsonb; ids text[] := array[]::text[]; bytes bytea;
begin
 if new.kind <> 'note' then return new; end if;
 if new.payload->'deleted' = 'true'::jsonb then
  new.payload := new.payload - 'museumSource';
  return new;
 end if;
 if tg_op = 'UPDATE' then
  if old.kind='note' and old.payload ? 'museumSource' and not(new.payload ? 'museumSource') then
   new.payload := new.payload || jsonb_build_object('museumSource',old.payload->'museumSource');
  end if;
 end if;
 if not(new.payload ? 'museumSource') then return new; end if;
 s := new.payload->'museumSource';
 if jsonb_typeof(s) is distinct from 'object' or s->'version' is distinct from '1'::jsonb
    or new.payload->'daily' is distinct from 'null'::jsonb or new.payload->>'itemType'='card' then
  raise exception 'Invalid museum source' using errcode='22023';
 end if;
 if s->>'type'='link' then
  if (s-array['version','type','url','preview','author','moments']) <> '{}'::jsonb
    or jsonb_typeof(s->'url') is distinct from 'string' or length(s->>'url')>2048
    or (s->>'url') !~ '^https?://[^/?#@[:space:]]+'
    or (s->>'url') ~ '^https?://[^/?#]*@'
    or (s->>'url') ~ '[[:space:][:cntrl:]]'
    or jsonb_typeof(s->'preview') is distinct from 'string'
    or (s->>'preview') not in ('pending','ready','manual')
    or ((s->>'preview') <> 'manual' and (s->>'url') !~ '^https?://(www\.youtube\.com|m\.youtube\.com|youtube\.com|youtu\.be|www\.youtube-nocookie\.com)(/|$)')
    or (s ? 'author' and (jsonb_typeof(s->'author') is distinct from 'string' or length(s->>'author') not between 1 and 200))
    or jsonb_typeof(s->'moments') is distinct from 'array' then
   raise exception 'Invalid museum link' using errcode='22023';
  end if;
  if jsonb_array_length(s->'moments')>100 then raise exception 'Too many moments' using errcode='22023'; end if;
  for m in select value from jsonb_array_elements(s->'moments') loop
   if jsonb_typeof(m) is distinct from 'object' or (m-array['id','seconds','text']) <> '{}'::jsonb
    or jsonb_typeof(m->'id') is distinct from 'string' or (m->>'id') !~ '^[A-Za-z0-9_-]{1,128}$'
    or (m->>'id')=any(ids)
    or jsonb_typeof(m->'seconds') is distinct from 'number' or (m->>'seconds') !~ '^[0-9]{1,6}$'
    or jsonb_typeof(m->'text') is distinct from 'string' or length(m->>'text') not between 1 and 1000 then
     raise exception 'Invalid museum moment' using errcode='22023';
   end if;
   if (m->>'seconds')::int>359999 then raise exception 'Invalid museum moment time' using errcode='22023'; end if;
   ids := array_append(ids,m->>'id');
  end loop;
 elsif s->>'type' in ('image','pdf') then
  if jsonb_typeof(s->'filename') is distinct from 'string' or length(s->>'filename') not between 1 and 150
   or (s->>'filename') ~ '[/\\[:cntrl:]]' then raise exception 'Invalid source filename' using errcode='22023'; end if;
  if s->>'type'='image' then
   if (s-array['version','type','filename']) <> '{}'::jsonb then raise exception 'Invalid image source' using errcode='22023'; end if;
  else
   if (s-array['version','type','filename','data']) <> '{}'::jsonb
      or jsonb_typeof(s->'data') is distinct from 'string' or length(s->>'data')>1398104
      or length(s->>'data')%4<>0 or (s->>'data') !~ '^JVBERi0[A-Za-z0-9+/]*={0,2}$' then
    raise exception 'Invalid or oversized PDF source' using errcode='22023';
   end if;
   bytes := decode(s->>'data','base64');
   if octet_length(bytes)>1048576 or substring(bytes from 1 for 5)<>convert_to('%PDF-','UTF8')
     or position(convert_to('%%EOF','UTF8') in substring(bytes from greatest(1,octet_length(bytes)-2047)))=0 then
    raise exception 'Invalid or oversized PDF source' using errcode='22023';
   end if;
  end if;
 else raise exception 'Unknown museum source type' using errcode='22023';
 end if;
 -- Old clients may have omitted a sizable PDF; recheck the FULL persisted row.
 if octet_length(new.payload::text)+128>4194304 then raise exception 'Museum source record too large' using errcode='22023'; end if;
 return new;
end;
$$;
revoke all on function public.kano_preserve_museum_source() from public, anon, authenticated;
drop trigger if exists kano_preserve_museum_source on public.kano_sync_records;
create trigger kano_preserve_museum_source before insert or update on public.kano_sync_records
for each row execute function public.kano_preserve_museum_source();
-- Transactional smoke test, isolated from every actual user's records.
create temporary table kano_source_probe (kind text,payload jsonb) on commit drop;
create trigger kano_source_probe_trigger before insert or update on kano_source_probe
for each row execute function public.kano_preserve_museum_source();
do $$
begin
 insert into kano_source_probe values ('note','{"daily":null,"itemType":"document","museumSource":{"version":1,"type":"link","url":"https://example.com/","preview":"manual","moments":[]}}');
 update kano_source_probe set payload='{"daily":null,"title":"Older client edit"}';
 if (select payload->'museumSource'->>'type' from kano_source_probe) is distinct from 'link' then raise exception 'Source preservation test failed'; end if;
 begin
  update kano_source_probe set payload='{"daily":null,"museumSource":{"version":1,"type":"link","url":"javascript:alert(1)","preview":"manual","moments":[]}}';
  raise exception 'Invalid URL accepted';
 exception when invalid_parameter_value then null;
 end;
 update kano_source_probe set payload='{"daily":null,"museumSource":{"version":1,"type":"pdf","filename":"test.pdf","data":"JVBERi0xLjQKJSVFT0YK"}}';
 if (select payload->'museumSource'->>'type' from kano_source_probe) is distinct from 'pdf' then raise exception 'PDF source test failed'; end if;
 update kano_source_probe set payload='{"daily":null,"deleted":true}';
 if (select payload ? 'museumSource' from kano_source_probe) then raise exception 'Deleted source not scrubbed'; end if;
end;
$$;
commit;
select 'Kano 1.4 museum source migration and temporary-table tests passed' as result;
