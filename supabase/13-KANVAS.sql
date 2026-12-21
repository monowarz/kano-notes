-- Additive Kanvas metadata guard. Run after 12-PREVIEW-ORIGINS.sql.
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
  if v<>trunc(v) or (k in ('x','y') and abs(v)>1000000) or (k='w' and (v<180 or v>1600)) or (k='h' and (v<120 or v>1400)) then raise exception 'Invalid Kanvas bounds' using errcode='22023'; end if;
 end loop;
 if jsonb_array_length(p->'links')>1000 or (select count(distinct value) from jsonb_array_elements(p->'links'))<>jsonb_array_length(p->'links') then raise exception 'Invalid Kanvas edge count' using errcode='22023'; end if;
 for edge in select value from jsonb_array_elements(p->'links') loop
  if jsonb_typeof(edge)<>'string' or (edge#>>'{}') !~ '^[a-zA-Z0-9_-]{1,128}$' or edge#>>'{}'=new.payload->>'id' then raise exception 'Invalid Kanvas edge' using errcode='22023'; end if;
 end loop;
 if octet_length(new.payload::text)+128>4194304 then raise exception 'Kanvas record too large' using errcode='22023'; end if;
 return new;
end $$;
revoke all on function public.kano_preserve_zz_kanvas() from public, anon, authenticated;
drop trigger if exists kano_preserve_zz_kanvas on public.kano_sync_records;
create trigger kano_preserve_zz_kanvas before insert or update on public.kano_sync_records for each row execute function public.kano_preserve_zz_kanvas();
create temporary table kano_kanvas_probe(kind text,payload jsonb) on commit drop;
create trigger kano_preserve_zz_kanvas before insert or update on kano_kanvas_probe for each row execute function public.kano_preserve_zz_kanvas();
do $$ begin
 insert into kano_kanvas_probe values('note','{"id":"a","museumCanvas":{"version":1,"x":0,"y":0,"w":300,"h":220,"links":["b"]}}');
 update kano_kanvas_probe set payload='{"id":"a","title":"Older client"}';
 if not (select payload ? 'museumCanvas' from kano_kanvas_probe) then raise exception 'Missing placement'; end if;
 begin
 update kano_kanvas_probe set payload='{"id":"a","museumCanvas":{"version":1,"x":0,"y":0,"w":300,"h":220,"links":["a"]}}';
 raise exception 'Invalid edge accepted';
 exception when invalid_parameter_value then null;
 end;
 update kano_kanvas_probe set payload='{"id":"a","museumCanvas":null}';
 if (select payload->'museumCanvas' from kano_kanvas_probe) is distinct from 'null'::jsonb then raise exception 'Removal failed'; end if;
 update kano_kanvas_probe set payload='{"id":"a","deleted":true}';
 if (select payload ? 'museumCanvas' from kano_kanvas_probe) then raise exception 'Tombstone not scrubbed'; end if;
end $$;
commit;
select 'Kanvas protection ready' as result;
