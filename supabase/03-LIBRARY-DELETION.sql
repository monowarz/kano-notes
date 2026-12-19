-- Kano 1.2: non-destructive, idempotent migration.
-- Keep a scrubbed record ID after permanent deletion so older clients cannot resurrect it.
begin;
create or replace function public.kano_prevent_deleted_record_resurrection()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if tg_op = 'UPDATE' then
    if old.kind in ('note','space') and old.payload->'deleted' = 'true'::jsonb
       and new.payload->'deleted' is distinct from 'true'::jsonb then
      raise exception 'Deleted record cannot be restored. Update Kano on all devices.' using errcode = '22023';
    end if;
  end if;
  if new.payload->'deleted' = 'true'::jsonb then
    if new.kind = 'note' then
      if new.payload->>'title' is distinct from ''
        or new.payload->>'body' is distinct from ''
        or new.payload->>'plain' is distinct from ''
        or new.payload->'document' is distinct from '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb
        or new.payload->'tags' is distinct from '[]'::jsonb
        or new.payload->>'space' is distinct from 'inbox'
        or new.payload->'trashed' is distinct from 'true'::jsonb
        or new.payload->'archived' is distinct from 'false'::jsonb
        or new.payload->'favorite' is distinct from 'false'::jsonb
        or new.payload->'daily' is distinct from 'null'::jsonb then
        raise exception 'Invalid permanently deleted note' using errcode = '22023';
      end if;
    elsif new.kind = 'space' then
      if new.payload->>'name' is distinct from 'Deleted space'
         or new.payload->>'color' is distinct from '#808080' then
        raise exception 'Invalid deleted space' using errcode = '22023';
      end if;
    else
      raise exception 'Invalid deletion record kind' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.kano_prevent_deleted_record_resurrection() from public, anon, authenticated;
drop trigger if exists kano_prevent_deleted_record_resurrection on public.kano_sync_records;
create trigger kano_prevent_deleted_record_resurrection
before insert or update on public.kano_sync_records
for each row execute function public.kano_prevent_deleted_record_resurrection();
commit;
