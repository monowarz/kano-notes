-- Kano 2.4.0: Kanvas collection, session metadata, colors and expanded Space icons.
-- Run after 13-KANVAS.sql, before deploying 2.4.0. No existing data rewrite.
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
  if new.payload->>k not in ('library','knotes','kanvas') or
     (new.payload->>k='knotes' and (new.payload->>'itemType'='card' or new.payload ?| array['museumSource','museumTable'])) then
   raise exception 'Invalid canonical collection' using errcode='22023';
  end if;
 elsif new.payload->>k not in ('📁','🌱','💡','📚','🎬','🎨','💻','🎓','🏠','❤️','🌍','✈️','🎵','🧠','💼','📷','✨','🪴','🧩','🏆','🌙','☕','🎯','🗂️','🌻','🦋','🌊','🌿','🔥','⚡','🪐','⭐','🎮','🧘','🏋️','🍜','📝','🎭','🎧','🎸','🧪','🔬','🗺️','💰','🛠️','🚀','🏡','🧳','🎁','🖼️','📌','🧶','🧭','🔖','📐','🍃') then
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

create or replace function public.kano_preserve_zzz_kanvas_collection()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare k text; sess jsonb; item jsonb; p jsonb; edge jsonb; v numeric;
begin
 if new.kind <> 'note' then return new; end if;
 foreach k in array array['museumColor','museumCanvasText','museumSession'] loop
   if new.payload->'deleted'='true'::jsonb then new.payload:=new.payload-k;
   elsif tg_op='UPDATE' and not(new.payload ? k) and old.payload ? k then
      new.payload:=new.payload||jsonb_build_object(k,old.payload->k);
   end if;
 end loop;
 if new.payload ? 'museumColor' and new.payload->'museumColor'<>'null'::jsonb and (jsonb_typeof(new.payload->'museumColor')<>'string' or new.payload->>'museumColor' !~ '^#[0-9a-fA-F]{6}$') then raise exception 'Invalid canvas color' using errcode='22023'; end if;
 if new.payload ? 'museumCanvasText' and new.payload->'museumCanvasText'<>'true'::jsonb then raise exception 'Invalid canvas text' using errcode='22023'; end if;
 if new.payload ? 'museumSession' then
   sess:=new.payload->'museumSession';
   if new.payload->>'museumCollection' is distinct from 'kanvas' or sess->'version' is distinct from '1'::jsonb or jsonb_typeof(sess->'emoji') is distinct from 'string' or sess->>'emoji' not in ('📁','🌱','💡','📚','🎬','🎨','💻','🎓','🏠','❤️','🌍','✈️','🎵','🧠','💼','📷','✨','🪴','🧩','🏆','🌙','☕','🎯','🗂️','🌻','🦋','🌊','🌿','🔥','⚡','🪐','⭐','🎮','🧘','🏋️','🍜','📝','🎭','🎧','🎸','🧪','🔬','🗺️','💰','🛠️','🚀','🏡','🧳','🎁','🖼️','📌','🧶','🧭','🔖','📐','🍃') or jsonb_typeof(sess->'items') is distinct from 'array' or octet_length(sess::text)>750000 then raise exception 'Invalid canvas session' using errcode='22023'; end if;
   if jsonb_array_length(sess->'items')>1000 or (select count(distinct value->>'id') from jsonb_array_elements(sess->'items'))<>jsonb_array_length(sess->'items') then raise exception 'Too many canvas session items' using errcode='22023'; end if;
   for item in select value from jsonb_array_elements(sess->'items') loop
     p:=item->'placement';
     if jsonb_typeof(item->'id') is distinct from 'string' or (item->>'id') !~ '^[a-zA-Z0-9_-]{1,128}$' or p->'version' is distinct from '1'::jsonb or jsonb_typeof(p->'links') is distinct from 'array' or jsonb_typeof(p->'x') is distinct from 'number' or jsonb_typeof(p->'y') is distinct from 'number' or jsonb_typeof(p->'w') is distinct from 'number' or jsonb_typeof(p->'h') is distinct from 'number' then raise exception 'Invalid session placement' using errcode='22023'; end if;
     if abs((p->>'x')::numeric)>1000000 or abs((p->>'y')::numeric)>1000000 or (p->>'w')::numeric not between 180 and 1600 or (p->>'h')::numeric not between 120 and 1400 or jsonb_array_length(p->'links')>1000 then raise exception 'Session placement exceeds bounds' using errcode='22023'; end if;
     foreach k in array array['x','y','w','h'] loop v:=(p->>k)::numeric; if v<>trunc(v) then raise exception 'Noninteger session geometry' using errcode='22023'; end if; end loop;
     if (select count(distinct value) from jsonb_array_elements(p->'links'))<>jsonb_array_length(p->'links') then raise exception 'Duplicate session edge' using errcode='22023';end if;
     for edge in select value from jsonb_array_elements(p->'links') loop if jsonb_typeof(edge) is distinct from 'string' or (edge#>>'{}') !~ '^[a-zA-Z0-9_-]{1,128}$' or edge#>>'{}'=item->>'id' then raise exception 'Invalid session edge' using errcode='22023'; end if;end loop;
   end loop;
 end if;
 if octet_length(new.payload::text)+128>4194304 then raise exception 'Record too large' using errcode='22023'; end if;
 return new;
end $$;
revoke all on function public.kano_preserve_zzz_kanvas_collection() from public, anon, authenticated;
drop trigger if exists kano_preserve_zzz_kanvas_collection on public.kano_sync_records;
create trigger kano_preserve_zzz_kanvas_collection before insert or update on public.kano_sync_records for each row execute function public.kano_preserve_zzz_kanvas_collection();
create temporary table kano_kanvas_collection_probe(kind text,payload jsonb) on commit drop;
create trigger kano_preserve_z_collection before insert or update on kano_kanvas_collection_probe for each row execute function public.kano_preserve_z_collection();
create trigger kano_preserve_zzz_kanvas_collection before insert or update on kano_kanvas_collection_probe for each row execute function public.kano_preserve_zzz_kanvas_collection();
do $$ begin
 insert into kano_kanvas_collection_probe values('note','{"museumCollection":"kanvas","museumColor":"#f4dfa1","museumSession":{"version":1,"emoji":"🧩","items":[{"id":"a","placement":{"version":1,"x":0,"y":0,"w":300,"h":220,"links":[]}}]}}');
 update kano_kanvas_collection_probe set payload='{"title":"Older client"}';
 if (select payload->>'museumCollection' from kano_kanvas_collection_probe) is distinct from 'kanvas' or not (select payload ? 'museumSession' from kano_kanvas_collection_probe) then raise exception 'Session preservation failed';end if;
 begin
 update kano_kanvas_collection_probe set payload=payload||'{"museumColor":"bad"}';
 raise exception 'Invalid color accepted';
 exception when invalid_parameter_value then null;
 end;
 update kano_kanvas_collection_probe set payload='{"deleted":true}';
 if (select payload ?| array['museumCollection','museumCanvasText','museumColor','museumSession'] from kano_kanvas_collection_probe) then raise exception 'Tombstone metadata not scrubbed';end if;
end $$;
commit;
select 'Kano 2.4 Kanvas collection ready' as result;
