-- Kano 2.2.0: extend the existing preview guard for the public portfolio origin.
-- No new tables, privileges, storage buckets, user edits, or paid services.
begin;
create or replace function public.kano_preserve_source_preview()
returns trigger language plpgsql set search_path=pg_catalog as $$
declare p jsonb; s jsonb; k text; max_length integer; max_num numeric;
begin
 if new.kind <> 'note' then return new; end if;
 if new.payload->'deleted' = 'true'::jsonb then
  new.payload := new.payload - 'museumPreview'; return new;
 end if;
 s := new.payload->'museumSource';
 if tg_op='UPDATE' then
  if not(new.payload ? 'museumPreview') and old.payload ? 'museumPreview'
   and s->>'type'='link' and old.payload->'museumPreview'->>'url'=s->>'url' then
   new.payload := new.payload || jsonb_build_object('museumPreview',old.payload->'museumPreview');
  end if;
 end if;
 if not(new.payload ? 'museumPreview') then return new; end if;
 p := new.payload->'museumPreview';
 if jsonb_typeof(p) is distinct from 'object' or p->'version' is distinct from '1'::jsonb
  or (p-array['version','url','status','titlePolicy','title','author','description','thumbnail','attempts','retryAt','checkedAt']) <> '{}'::jsonb
  or s->>'type' is distinct from 'link' or new.payload->'daily' is distinct from 'null'::jsonb
  or new.payload->>'itemType'='card' or jsonb_typeof(p->'url') is distinct from 'string'
  or p->>'url' is distinct from s->>'url' or length(p->>'url')>2048
  or jsonb_typeof(p->'status') is distinct from 'string' or p->>'status' not in ('pending','ready','unavailable','disabled')
  or jsonb_typeof(p->'titlePolicy') is distinct from 'string' or p->>'titlePolicy' not in ('auto','manual')
  or (p->>'status'='ready' and not(p ? 'title'))
  or (p->>'status'='disabled' and p ?| array['title','author','description','thumbnail']) then
  raise exception 'Invalid source preview' using errcode='22023';
 end if;
 foreach k in array array['title','author','description','thumbnail'] loop
  max_length := case k when 'description' then 1000 when 'thumbnail' then 2048 else 200 end;
  if p ? k and (jsonb_typeof(p->k) is distinct from 'string' or length(p->>k) not between 1 and max_length) then
   raise exception 'Invalid source preview text' using errcode='22023';
  end if;
 end loop;
 if p ? 'thumbnail' and ((p->>'thumbnail') !~ '^https://(monowar\.eu\.org|i\.ytimg\.com|i\.vimeocdn\.com|pbs\.twimg\.com|media\.licdn\.com|upload\.wikimedia\.org|opengraph\.githubassets\.com|avatars\.githubusercontent\.com|images\.unsplash\.com|miro\.medium\.com|i\.redd\.it|preview\.redd\.it|static01\.nyt\.com|ichef\.bbci\.co\.uk|cdn\.bsky\.app|p16-sign\.tiktokcdn-us\.com|p16-sign-va\.tiktokcdn\.com|p16-sign-sg\.tiktokcdn\.com|p16-sign\.tiktokcdn\.com)/'
   or (p->>'thumbnail') ~ '[[:space:][:cntrl:]]|#' or (p->>'thumbnail') ~* '\.svgz?([/?]|$)') then
  raise exception 'Invalid source thumbnail' using errcode='22023';
 end if;
 foreach k in array array['attempts','retryAt','checkedAt'] loop
  max_num:=case k when 'attempts' then 3 else 8640000000000000 end;
  if p ? k then
   if jsonb_typeof(p->k) is distinct from 'number' or (p->>k) !~ '^[0-9]{1,16}$' then raise exception 'Invalid preview timestamp' using errcode='22023'; end if;
   if (p->>k)::numeric>max_num then raise exception 'Invalid preview timestamp' using errcode='22023'; end if;
  end if;
 end loop;
 if octet_length(p::text)>16000 or octet_length(new.payload::text)+128>4194304 then raise exception 'Source preview record too large' using errcode='22023'; end if;
 return new;
end;
$$;
revoke all on function public.kano_preserve_source_preview() from public, anon, authenticated;
drop trigger if exists kano_preserve_source_preview on public.kano_sync_records;
create trigger kano_preserve_source_preview before insert or update on public.kano_sync_records
for each row execute function public.kano_preserve_source_preview();
-- Probe the actual trigger in an isolated disposable table, including older client.
create temporary table kano_preview_probe(kind text,payload jsonb) on commit drop;
create trigger kano_preserve_museum_source before insert or update on kano_preview_probe for each row execute function public.kano_preserve_museum_source();
create trigger kano_preserve_source_preview before insert or update on kano_preview_probe for each row execute function public.kano_preserve_source_preview();
do $$
begin
 insert into kano_preview_probe values ('note','{"daily":null,"itemType":"document","museumSource":{"version":1,"type":"link","url":"https://vimeo.com/12345","preview":"manual","moments":[]},"museumPreview":{"version":1,"url":"https://vimeo.com/12345","status":"ready","titlePolicy":"auto","title":"Preview"}}');
 update kano_preview_probe set payload='{"daily":null,"title":"Older client edit"}';
 if (select payload->'museumPreview'->>'title' from kano_preview_probe) is distinct from 'Preview' then raise exception 'Preview preservation failed'; end if;
 begin
  update kano_preview_probe set payload=jsonb_set(payload,'{museumPreview,thumbnail}','"https://127.0.0.1/private"');
  raise exception 'Unsafe thumbnail accepted';
 exception when invalid_parameter_value then null;
 end;
 begin
  update kano_preview_probe set payload=jsonb_set(payload,'{museumPreview,url}','"https://vimeo.com/54321"');
  raise exception 'Mismatched preview accepted';
 exception when invalid_parameter_value then null;
 end;
 update kano_preview_probe set payload=jsonb_set(payload,'{museumPreview,thumbnail}','"https://monowar.eu.org/images/social-card.jpg"');
 if (select payload->'museumPreview'->>'thumbnail' from kano_preview_probe) is distinct from 'https://monowar.eu.org/images/social-card.jpg' then raise exception 'Allowed portfolio thumbnail rejected'; end if;
 update kano_preview_probe set payload='{"daily":null,"deleted":true}';
 if (select payload ? 'museumPreview' from kano_preview_probe) then raise exception 'Deleted preview not scrubbed'; end if;
end $$;
commit;
select 'Kano 2.2 source preview guard ready' as result;
