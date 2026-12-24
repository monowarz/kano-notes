-- Run after 15-KANVAS-DECOR.sql. Updates existing guards only; no record rewrites.
begin;
create or replace function public.kano_preserve_zz_kanvas()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare p jsonb; k text; v numeric; edge jsonb;
begin
 if new.kind <> 'note' then return new; end if;
 if new.payload->'deleted'='true'::jsonb then new.payload:=new.payload-'museumCanvas'; return new; end if;
 if tg_op='UPDATE' and not(new.payload ? 'museumCanvas') and old.payload ? 'museumCanvas' then
  new.payload:=new.payload||jsonb_build_object('museumCanvas',old.payload->'museumCanvas');
 end if;
 p:=new.payload->'museumCanvas';
 if p is null or p='null'::jsonb then return new; end if;
 if jsonb_typeof(p) is distinct from 'object' then raise exception 'Invalid Kanvas object' using errcode='22023'; end if;
 if (select count(*) from jsonb_object_keys(p))<>6 or p->'version' is distinct from '1'::jsonb or jsonb_typeof(p->'links') is distinct from 'array' then raise exception 'Invalid Kanvas fields' using errcode='22023'; end if;
 foreach k in array array['x','y','w','h'] loop
  if jsonb_typeof(p->k) is distinct from 'number' then raise exception 'Invalid Kanvas geometry' using errcode='22023'; end if;
  v:=(p->>k)::numeric;
  if v<>trunc(v) or (k in ('x','y') and abs(v)>1000000) or (k='w' and (v<16 or v>1600)) or (k='h' and (v<16 or v>1400)) then raise exception 'Invalid Kanvas bounds' using errcode='22023'; end if;
 end loop;
 if jsonb_array_length(p->'links')>1000 or (select count(distinct value) from jsonb_array_elements(p->'links'))<>jsonb_array_length(p->'links') then raise exception 'Invalid Kanvas edge count' using errcode='22023'; end if;
 for edge in select value from jsonb_array_elements(p->'links') loop
  if jsonb_typeof(edge)<>'string' or (edge#>>'{}') !~ '^[a-zA-Z0-9_-]{1,128}$' or edge#>>'{}'=new.payload->>'id' then raise exception 'Invalid Kanvas edge' using errcode='22023'; end if;
 end loop;
 if octet_length(new.payload::text)+128>4194304 then raise exception 'Kanvas record too large' using errcode='22023'; end if;
 return new;
end $$;
revoke all on function public.kano_preserve_zz_kanvas() from public, anon, authenticated;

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
     if abs((p->>'x')::numeric)>1000000 or abs((p->>'y')::numeric)>1000000 or (p->>'w')::numeric not between 16 and 1600 or (p->>'h')::numeric not between 16 and 1400 or jsonb_array_length(p->'links')>1000 then raise exception 'Session placement exceeds bounds' using errcode='22023'; end if;
     foreach k in array array['x','y','w','h'] loop v:=(p->>k)::numeric; if v<>trunc(v) then raise exception 'Noninteger session geometry' using errcode='22023'; end if; end loop;
     if (select count(distinct value) from jsonb_array_elements(p->'links'))<>jsonb_array_length(p->'links') then raise exception 'Duplicate session edge' using errcode='22023';end if;
     for edge in select value from jsonb_array_elements(p->'links') loop if jsonb_typeof(edge) is distinct from 'string' or (edge#>>'{}') !~ '^[a-zA-Z0-9_-]{1,128}$' or edge#>>'{}'=item->>'id' then raise exception 'Invalid session edge' using errcode='22023'; end if;end loop;
   end loop;
 end if;
 if octet_length(new.payload::text)+128>4194304 then raise exception 'Record too large' using errcode='22023'; end if;
 return new;
end $$;
revoke all on function public.kano_preserve_zzz_kanvas_collection() from public, anon, authenticated;

create or replace function public.kano_preserve_zzzz_kanvas_decor()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare d jsonb; k text; v numeric;
begin
 if new.kind <> 'note' then return new; end if;
 if new.payload->'deleted'='true'::jsonb then new.payload:=new.payload-'museumCanvasDecor'; return new; end if;
 if tg_op='UPDATE' and not(new.payload ? 'museumCanvasDecor') and old.payload ? 'museumCanvasDecor' then
  new.payload:=new.payload||jsonb_build_object('museumCanvasDecor',old.payload->'museumCanvasDecor');
 end if;
 if not(new.payload ? 'museumCanvasDecor') then return new; end if;
 d:=new.payload->'museumCanvasDecor';
 if new.payload->>'museumCollection' is distinct from 'kanvas' or jsonb_typeof(d) is distinct from 'object' then raise exception 'Invalid Kanvas element' using errcode='22023'; end if;
 if not(d ?& array['version','kind','fontSize','align','bold','italic','color','fill','stroke','dash','arrow','direction']) or (select count(*) from jsonb_object_keys(d))<>12 or d->'version' is distinct from '1'::jsonb or d->>'kind' not in ('text','line','rect','ellipse','legends') or d->>'align' not in ('left','center','right') or d->>'arrow' not in ('none','start','end','both') or d->>'direction' not in ('horizontal','vertical','diagonal','ascending') then raise exception 'Invalid Kanvas element metadata' using errcode='22023'; end if;
 foreach k in array array['kind','align','arrow','direction'] loop if jsonb_typeof(d->k) is distinct from 'string' then raise exception 'Invalid Kanvas option' using errcode='22023';end if; end loop;
 foreach k in array array['bold','italic','dash'] loop if jsonb_typeof(d->k) is distinct from 'boolean' then raise exception 'Invalid Kanvas flag' using errcode='22023';end if;end loop;
 foreach k in array array['color','fill'] loop if d->k<>'null'::jsonb and (jsonb_typeof(d->k) is distinct from 'string' or d->>k !~ '^#[0-9a-fA-F]{6}$') then raise exception 'Invalid Kanvas color' using errcode='22023';end if;end loop;
 foreach k in array array['fontSize','stroke'] loop
  if jsonb_typeof(d->k) is distinct from 'number' then raise exception 'Invalid Kanvas size' using errcode='22023';end if;
  v:=(d->>k)::numeric;if v<>trunc(v) or (k='fontSize' and v not between 12 and 96) or (k='stroke' and v not between 1 and 12) then raise exception 'Kanvas size outside bounds' using errcode='22023';end if;
 end loop;
 if octet_length(new.payload::text)+128>4194304 then raise exception 'Record too large' using errcode='22023';end if;
 return new;
end $$;
revoke all on function public.kano_preserve_zzzz_kanvas_decor() from public, anon, authenticated;
create temporary table kano_drawing_probe(kind text,payload jsonb) on commit drop;
create trigger kano_preserve_zz_kanvas before insert or update on kano_drawing_probe for each row execute function public.kano_preserve_zz_kanvas();
create trigger kano_preserve_z_collection before insert or update on kano_drawing_probe for each row execute function public.kano_preserve_z_collection();
create trigger kano_preserve_zzz_kanvas_collection before insert or update on kano_drawing_probe for each row execute function public.kano_preserve_zzz_kanvas_collection();
create trigger kano_preserve_zzzz_kanvas_decor before insert or update on kano_drawing_probe for each row execute function public.kano_preserve_zzzz_kanvas_decor();
do $$ begin
 insert into kano_drawing_probe values('note','{"id":"line","museumCollection":"kanvas","museumCanvas":{"version":1,"x":-8,"y":12,"w":45,"h":16,"links":[]},"museumCanvasDecor":{"version":1,"kind":"line","fontSize":24,"align":"left","bold":false,"italic":false,"color":null,"fill":null,"stroke":2,"dash":false,"arrow":"start","direction":"horizontal"}}');
 insert into kano_drawing_probe values('note','{"id":"session","museumCollection":"kanvas","museumSession":{"version":1,"emoji":"🧩","items":[{"id":"line","placement":{"version":1,"x":-8,"y":12,"w":45,"h":16,"links":[]}}]}}');
 begin
 update kano_drawing_probe set payload=jsonb_set(payload,'{museumCanvas,w}','15') where payload->>'id'='line';
 raise exception 'Invalid tiny placement accepted'; exception when invalid_parameter_value then null; end;
 update kano_drawing_probe set payload='{"id":"line","title":"Older client"}' where payload->>'id'='line';
 if (select payload->'museumCanvas'->>'w' from kano_drawing_probe where payload->>'id'='line') is distinct from '45' then raise exception 'Placement preservation failed';end if;
end $$;
commit;
select 'Kanvas direct drawing protection ready' as result;
