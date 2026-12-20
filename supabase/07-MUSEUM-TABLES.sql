-- Kano 1.6.0. Run after 04, 05, 06. Repeatable and additive; no new grants.
begin;
create or replace function public.kano_preserve_museum_tables()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare t jsonb; f jsonb; r jsonb; o jsonb; v jsonb; el jsonb; vw jsonb; field_id text; field_type text; val_key text; str text; ids text[]; own_ids text[]; option_ids text[]; field_types jsonb:='{}'; options_by_field jsonb:='{}'; valid boolean;
begin
 if new.kind <> 'note' then return new; end if;
 if new.payload->'deleted'='true'::jsonb then new.payload:=new.payload-'museumTable'; return new; end if;
 if tg_op='UPDATE' then
  if old.kind='note' and old.payload ? 'museumTable' and not(new.payload ? 'museumTable') then
   new.payload:=new.payload||jsonb_build_object('museumTable',old.payload->'museumTable');
  end if;
 end if;
 if not(new.payload ? 'museumTable') then return new; end if;
 t:=new.payload->'museumTable';
 if jsonb_typeof(t) is distinct from 'object' or t->'version' is distinct from '1'::jsonb
  or (t-array['version','fields','rows','view'])<>'{}'::jsonb
  or new.payload->>'itemType'='card' or new.payload ? 'museumSource'
  or new.payload->>'daily' is not null
  or octet_length(t::text)>700000 or octet_length(new.payload::text)+128>4194304 then
  raise exception 'Invalid table record' using errcode='22023';
 end if;
 if jsonb_typeof(t->'fields') is distinct from 'array' or jsonb_typeof(t->'rows') is distinct from 'array' or jsonb_typeof(t->'view') is distinct from 'object' then raise exception 'Invalid table arrays' using errcode='22023'; end if;
 if jsonb_array_length(t->'fields')>20 or jsonb_array_length(t->'rows')>300 then raise exception 'Table limits exceeded' using errcode='22023'; end if;
 ids:=array[]::text[];
 for f in select value from jsonb_array_elements(t->'fields') loop
  field_id:=f->>'id';field_type:=f->>'type';
  if jsonb_typeof(f) is distinct from 'object' or (f-array['id','type','label','options'])<>'{}'::jsonb or field_id is null or field_id !~ '^[A-Za-z0-9_-]{1,128}$' or field_id in ('__proto__','prototype','constructor') or field_id=any(ids)
   or jsonb_typeof(f->'id') is distinct from 'string' or jsonb_typeof(f->'label') is distinct from 'string' or length(btrim(f->>'label'))=0 or length(f->>'label')>80
   or field_type is null or field_type not in ('text','number','date','select','multi','checkbox','rating','url','relation','checklist') then raise exception 'Invalid table property' using errcode='22023'; end if;
  ids:=array_append(ids,field_id);field_types:=field_types||jsonb_build_object(field_id,field_type);
  if field_type in ('select','multi') then
   if jsonb_typeof(f->'options') is distinct from 'array' then raise exception 'Invalid options' using errcode='22023'; end if;
   if jsonb_array_length(f->'options')>32 then raise exception 'Too many options' using errcode='22023'; end if;
   option_ids:=array[]::text[];
   for o in select value from jsonb_array_elements(f->'options') loop
    str:=o->>'id';
    if jsonb_typeof(o) is distinct from 'object' or (o-array['id','label','color'])<>'{}'::jsonb or jsonb_typeof(o->'id') is distinct from 'string' or str !~ '^[A-Za-z0-9_-]{1,128}$' or str in ('__proto__','prototype','constructor') or str=any(option_ids)
     or jsonb_typeof(o->'label') is distinct from 'string' or length(btrim(o->>'label'))=0 or length(o->>'label')>80
     or o->>'color' is null or o->>'color' not in ('#58856b','#527a9b','#926796','#a17a42','#b36f59','#718392','#558c8d','#b87587','#93938b') then raise exception 'Invalid option' using errcode='22023'; end if;
    option_ids:=array_append(option_ids,str);
   end loop;
   options_by_field:=options_by_field||jsonb_build_object(field_id,to_jsonb(option_ids));
  elsif f ? 'options' then raise exception 'Unexpected options' using errcode='22023'; end if;
 end loop;
 ids:=array[]::text[];
 for r in select value from jsonb_array_elements(t->'rows') loop
  str:=r->>'id';
  if jsonb_typeof(r) is distinct from 'object' or (r-array['id','title','done','values'])<>'{}'::jsonb or jsonb_typeof(r->'id') is distinct from 'string' or str !~ '^[A-Za-z0-9_-]{1,128}$' or str in ('__proto__','prototype','constructor') or str=any(ids)
   or jsonb_typeof(r->'title') is distinct from 'string' or length(r->>'title')>300 or jsonb_typeof(r->'done') is distinct from 'boolean' or jsonb_typeof(r->'values') is distinct from 'object' then raise exception 'Invalid table row' using errcode='22023'; end if;
  ids:=array_append(ids,str);
  for val_key,v in select key,value from jsonb_each(r->'values') loop
   field_type:=field_types->>val_key;
   if field_type is null then raise exception 'Unknown table property' using errcode='22023'; end if;
   if v='null'::jsonb then continue; end if;
   str:=v #>> '{}';valid:=false;
   case field_type
    when 'text' then valid:=jsonb_typeof(v)='string' and length(str)<=4000;
    when 'checkbox' then valid:=jsonb_typeof(v)='boolean';
    when 'number' then if jsonb_typeof(v)='number' then valid:=abs(str::numeric)<=1000000000000;end if;
    when 'rating' then if jsonb_typeof(v)='number' then valid:=str::numeric between 0 and 5 and trunc(str::numeric)=str::numeric;end if;
    when 'date' then if jsonb_typeof(v)='string' and str ~ '^(19|20|21)[0-9]{2}-[0-9]{2}-[0-9]{2}$' then begin valid:=to_char(str::date,'YYYY-MM-DD')=str;exception when datetime_field_overflow or invalid_datetime_format then valid:=false;end;end if;
    when 'url' then valid:=jsonb_typeof(v)='string' and length(str)<=2048 and str ~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$';
    when 'select' then valid:=jsonb_typeof(v)='string' and (options_by_field->val_key) ? str;
    else
     if jsonb_typeof(v)='array' then
      valid:=jsonb_array_length(v)<=(case field_type when 'relation' then 12 when 'checklist' then 30 else 32 end);
      own_ids:=array[]::text[];
      for el in select value from jsonb_array_elements(v) loop
       if field_type='checklist' then
        str:=el->>'id';
        valid:=valid and jsonb_typeof(el)='object' and (el-array['id','text','done'])='{}'::jsonb and jsonb_typeof(el->'id')='string' and jsonb_typeof(el->'text')='string' and length(btrim(el->>'text'))>0 and length(el->>'text')<=300 and jsonb_typeof(el->'done')='boolean';
       else
        str:=el #>> '{}';valid:=valid and jsonb_typeof(el)='string' and (field_type='relation' or (options_by_field->val_key) ? str);
       end if;
       valid:=valid and str ~ '^[A-Za-z0-9_-]{1,128}$' and str not in ('__proto__','prototype','constructor') and not(str=any(own_ids));
       own_ids:=array_append(own_ids,str);
      end loop;
     end if;
   end case;
   if valid is distinct from true then raise exception 'Invalid table cell' using errcode='22023';end if;
  end loop;
 end loop;
 vw:=t->'view';
 if (vw-array['layout','groupId','dateId','sortBy','sortDir','groupRows'])<>'{}'::jsonb or not(vw ?& array['layout','groupId','dateId','sortBy','sortDir','groupRows'])
 or vw->>'layout' is null or vw->>'layout' not in ('table','board','calendar') or vw->>'sortDir' is null or vw->>'sortDir' not in ('asc','desc') or jsonb_typeof(vw->'groupRows') is distinct from 'boolean'
 or (vw->'groupId'<>'null'::jsonb and (field_types->>(vw->>'groupId')) is distinct from 'select')
 or (vw->'dateId'<>'null'::jsonb and (field_types->>(vw->>'dateId')) is distinct from 'date')
 or (vw->'sortBy'<>'null'::jsonb and vw->>'sortBy'<>'title' and not(field_types ? (vw->>'sortBy'))) then raise exception 'Invalid table view' using errcode='22023'; end if;
 return new;
end;
$$;
revoke all on function public.kano_preserve_museum_tables() from public, anon, authenticated;
drop trigger if exists kano_preserve_museum_tables on public.kano_sync_records;
create trigger kano_preserve_museum_tables before insert or update on public.kano_sync_records for each row execute function public.kano_preserve_museum_tables();
create temporary table kano_table_probe(kind text,payload jsonb) on commit drop;
create trigger kano_table_probe_trigger before insert or update on kano_table_probe for each row execute function public.kano_preserve_museum_tables();
do $$
begin
 insert into kano_table_probe values('note','{"id":"a","daily":null,"museumTable":{"version":1,"fields":[],"rows":[],"view":{"layout":"table","groupId":null,"dateId":null,"sortBy":null,"sortDir":"asc","groupRows":false}}}');
 update kano_table_probe set payload='{"id":"a","title":"Old client"}';
 if not (select payload ? 'museumTable' from kano_table_probe) then raise exception 'Table preservation failed';end if;
 begin
  update kano_table_probe set payload='{"id":"a","museumTable":{"version":1,"fields":[],"rows":[{"id":"r","title":"a","done":false,"values":{"unknown":"bad"}}],"view":{"layout":"table","groupId":null,"dateId":null,"sortBy":null,"sortDir":"asc","groupRows":false}}}';
  raise exception 'Invalid row accepted';
 exception when invalid_parameter_value then null;end;
 update kano_table_probe set payload='{"id":"a","deleted":true}';
 if (select payload ? 'museumTable' from kano_table_probe) then raise exception 'Tombstone failed';end if;
end;
$$;
commit;
select 'Kano 1.6 table migration and smoke tests passed' as result;
