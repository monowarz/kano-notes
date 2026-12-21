-- Kano 2.1.0. Additive protection for canonical collection and Space emoji.
-- Run after 10-SOURCE-PREVIEWS.sql, before deploying the app. No data rewrite.
begin;
create or replace function public.kano_preserve_z_collection()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare k text;
begin
 if new.kind not in ('note','space') then return new; end if;
 k:=case when new.kind='note' then 'museumCollection' else 'museumEmoji' end;
 if new.payload->'deleted'='true'::jsonb then
  new.payload:=new.payload-k; return new;
 end if;
 if tg_op='UPDATE' then
  if not(new.payload ? k) and old.payload ? k then
   new.payload:=new.payload||jsonb_build_object(k,old.payload->k);
  end if;
 end if;
 if not(new.payload ? k) then return new; end if;
 if jsonb_typeof(new.payload->k) is distinct from 'string' then
  raise exception 'Invalid Kano collection metadata' using errcode='22023';
 end if;
 if new.kind='note' then
  if new.payload->>k not in ('library','knotes') or
     (new.payload->>k='knotes' and (new.payload->>'itemType'='card' or new.payload ?| array['museumSource','museumTable'])) then
   raise exception 'Invalid canonical collection' using errcode='22023';
  end if;
 elsif new.payload->>k not in ('📁','🌱','💡','📚','🎬','🎨','💻','🎓','🏠','❤️','🌍','✈️','🎵','🧠','💼','📷','✨','🪴','🧩','🏆','🌙','☕','🎯','🗂️') then
  raise exception 'Invalid Space emoji' using errcode='22023';
 end if;
 if octet_length(new.payload::text)+128>4194304 then
  raise exception 'Collection record too large' using errcode='22023';
 end if;
 return new;
end;
$$;
revoke all on function public.kano_preserve_z_collection() from public, anon, authenticated;
drop trigger if exists kano_preserve_z_collection on public.kano_sync_records;
create trigger kano_preserve_z_collection before insert or update on public.kano_sync_records
for each row execute function public.kano_preserve_z_collection();
create temporary table kano_collection_probe(kind text,payload jsonb) on commit drop;
create trigger kano_preserve_z_collection before insert or update on kano_collection_probe
for each row execute function public.kano_preserve_z_collection();
do $$
begin
 insert into kano_collection_probe values('note','{"museumCollection":"knotes","title":"Private note"}'),('space','{"museumEmoji":"🌱"}');
 update kano_collection_probe set payload='{"title":"Older client"}' where kind='note';
 update kano_collection_probe set payload='{"name":"Renamed"}' where kind='space';
 if (select payload->>'museumCollection' from kano_collection_probe where kind='note') is distinct from 'knotes' or
 (select payload->>'museumEmoji' from kano_collection_probe where kind='space') is distinct from '🌱' then
 raise exception 'Metadata preservation failed'; end if;
 begin
 update kano_collection_probe set payload='{"museumCollection":"knotes","itemType":"card"}' where kind='note';
 raise exception 'Invalid collection accepted';
 exception when invalid_parameter_value then null;
 end;
 update kano_collection_probe set payload='{"deleted":true}' where kind='note';
 if (select payload ? 'museumCollection' from kano_collection_probe where kind='note') then raise exception 'Tombstone not scrubbed';end if;
end $$;
commit;
select 'Kano 2.1 collection protection ready' as result;
