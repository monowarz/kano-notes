-- Additive migration; run after 14-KANVAS-COLLECTION.sql before deploying this patch.
begin;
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
 if not(d ?& array['version','kind','fontSize','align','bold','italic','color','fill','stroke','dash','arrow','direction']) or (select count(*) from jsonb_object_keys(d))<>12 or d->'version' is distinct from '1'::jsonb or d->>'kind' not in ('text','line','rect','ellipse','legends') or d->>'align' not in ('left','center','right') or d->>'arrow' not in ('none','end','both') or d->>'direction' not in ('horizontal','vertical','diagonal','ascending') then raise exception 'Invalid Kanvas element metadata' using errcode='22023'; end if;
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
drop trigger if exists kano_preserve_zzzz_kanvas_decor on public.kano_sync_records;
create trigger kano_preserve_zzzz_kanvas_decor before insert or update on public.kano_sync_records for each row execute function public.kano_preserve_zzzz_kanvas_decor();
create temporary table kano_decor_probe(kind text,payload jsonb) on commit drop;
create trigger kano_preserve_z_collection before insert or update on kano_decor_probe for each row execute function public.kano_preserve_z_collection();
create trigger kano_preserve_zzzz_kanvas_decor before insert or update on kano_decor_probe for each row execute function public.kano_preserve_zzzz_kanvas_decor();
do $$ begin
 insert into kano_decor_probe values('note','{"museumCollection":"kanvas","museumCanvasDecor":{"version":1,"kind":"line","fontSize":24,"align":"left","bold":false,"italic":false,"color":null,"fill":null,"stroke":2,"dash":false,"arrow":"end","direction":"diagonal"}}');
 update kano_decor_probe set payload='{"title":"Older client"}';
 if not (select payload ? 'museumCanvasDecor' from kano_decor_probe) then raise exception 'Element preservation failed';end if;
 begin update kano_decor_probe set payload=jsonb_set(payload,'{museumCanvasDecor,stroke}','99');raise exception 'Invalid stroke accepted';exception when invalid_parameter_value then null;end;
 update kano_decor_probe set payload='{"deleted":true}';
 if (select payload ? 'museumCanvasDecor' from kano_decor_probe) then raise exception 'Tombstone not scrubbed';end if;
end $$;
commit;
