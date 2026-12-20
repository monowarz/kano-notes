-- Kano 1.3: additive, repeatable migration. No rows are rewritten.
-- All items remain account-owned note records; old app builds can edit card text.
-- When older builds omit itemType, retain the last explicit type on the server.
begin;
create or replace function public.kano_preserve_library_item_type()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.kind <> 'note' then
    return new;
  end if;
  if new.payload->'deleted' = 'true'::jsonb then
    new.payload := new.payload - 'itemType';
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.kind = 'note' and not (new.payload ? 'itemType') and old.payload ? 'itemType' then
      new.payload := new.payload || jsonb_build_object('itemType', old.payload->'itemType');
    end if;
  end if;
  if new.payload ? 'itemType' then
    if new.payload->'itemType' not in ('"document"'::jsonb, '"card"'::jsonb) then
      raise exception 'Invalid library item type' using errcode = '22023';
    end if;
    if new.payload->'itemType' = '"card"'::jsonb and new.payload->'daily' is distinct from 'null'::jsonb then
      raise exception 'Daily notes must remain documents' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.kano_preserve_library_item_type() from public, anon, authenticated;
drop trigger if exists kano_preserve_library_item_type on public.kano_sync_records;
create trigger kano_preserve_library_item_type
before insert or update on public.kano_sync_records
for each row execute function public.kano_preserve_library_item_type();
-- Run transactional checks on a throwaway temporary table before committing
-- the production trigger. No real account records are read or modified.
create temporary table kano_museum_type_probe (kind text, payload jsonb) on commit drop;
create trigger kano_museum_type_probe_trigger
before insert or update on kano_museum_type_probe
for each row execute function public.kano_preserve_library_item_type();
do $$
begin
  insert into kano_museum_type_probe values ('note','{"itemType":"card","daily":null}'::jsonb);
  update kano_museum_type_probe set payload='{"daily":null,"title":"Legacy edit"}'::jsonb;
  if (select payload->>'itemType' from kano_museum_type_probe) is distinct from 'card' then
    raise exception 'Museum migration test failed: legacy write';
  end if;
  update kano_museum_type_probe set payload='{"itemType":"document","daily":null}'::jsonb;
  if (select payload->>'itemType' from kano_museum_type_probe) is distinct from 'document' then
    raise exception 'Museum migration test failed: conversion';
  end if;
  begin
    update kano_museum_type_probe set payload='{"itemType":"invalid","daily":null}'::jsonb;
    raise exception 'Museum migration test failed: invalid type accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    update kano_museum_type_probe set payload='{"itemType":"card","daily":"2026-12-20"}'::jsonb;
    raise exception 'Museum migration test failed: daily card accepted';
  exception when invalid_parameter_value then null;
  end;
  update kano_museum_type_probe set payload='{"itemType":"card","daily":null,"deleted":true}'::jsonb;
  if (select payload ? 'itemType' from kano_museum_type_probe) then
    raise exception 'Museum migration test failed: deleted type was not scrubbed';
  end if;
end;
$$;
commit;
select 'Kano Museum item type migration and temporary-table tests passed' as result;
