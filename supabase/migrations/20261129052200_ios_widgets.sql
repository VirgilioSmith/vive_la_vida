-- Private widget projections; no changes to financial tables or the sync engine.
begin;
create schema viver_widgets;
revoke all on schema viver_widgets from public, anon, authenticated;
create table viver_widgets.connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  snapshot jsonb not null,
  revision bigint not null check (revision >= 0),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  check (jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=24576)
);
alter table viver_widgets.connections enable row level security;
revoke all on viver_widgets.connections from public, anon, authenticated;

create function public.viver_widget_pair(p_hash text,p_snapshot jsonb,p_revision bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_revision is null or p_revision<0 or p_snapshot is null
    or pg_catalog.jsonb_typeof(p_snapshot)<>'object' or pg_catalog.octet_length(p_snapshot::text)>24576 then
   raise exception 'Invalid widget pairing' using errcode='22023';
 end if;
 insert into viver_widgets.connections(user_id,token_hash,snapshot,revision,updated_at,expires_at)
 values(u,p_hash,p_snapshot,p_revision,pg_catalog.now(),pg_catalog.now()+interval '90 days')
 on conflict(user_id) do update set token_hash=excluded.token_hash,snapshot=excluded.snapshot,revision=excluded.revision,
 updated_at=excluded.updated_at,expires_at=excluded.expires_at;
 return true;
end $$;

create function public.viver_widget_publish(p_snapshot jsonb,p_revision bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n integer;
begin
 if u is null or p_revision is null or p_revision<0 or p_snapshot is null
    or pg_catalog.jsonb_typeof(p_snapshot)<>'object' or pg_catalog.octet_length(p_snapshot::text)>24576 then
   raise exception 'Invalid widget projection' using errcode='22023';
 end if;
 update viver_widgets.connections set snapshot=p_snapshot, revision=p_revision, updated_at=pg_catalog.now()
 where user_id=u and expires_at>pg_catalog.now() and revision<=p_revision;
 get diagnostics n=row_count;
 return n=1;
end $$;

create function public.viver_widget_status()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from viver_widgets.connections where user_id=auth.uid() and expires_at>pg_catalog.now());
$$;

create function public.viver_widget_revoke()
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from viver_widgets.connections where user_id=auth.uid();
 return true;
end $$;

-- Read-only bearer capability: no user ID input, no finance table access, no write privileges.
-- Raw token is sent in the HTTPS request body; only SHA-256 hash is stored.
create function public.viver_widget_read(p_token text)
returns jsonb language sql stable security definer set search_path='' as $$
 select pg_catalog.jsonb_build_object('version',1,'snapshot',c.snapshot,'updated_at',c.updated_at,'expires_at',c.expires_at)
 from viver_widgets.connections c
 where p_token ~ '^[a-f0-9]{64}$'
   and c.token_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8')),'hex')
   and c.expires_at>pg_catalog.now();
$$;

revoke all on function public.viver_widget_pair(text,jsonb,bigint), public.viver_widget_publish(jsonb,bigint),public.viver_widget_status(),public.viver_widget_revoke(),public.viver_widget_read(text) from public,anon,authenticated;
grant execute on function public.viver_widget_pair(text,jsonb,bigint),public.viver_widget_publish(jsonb,bigint),public.viver_widget_status(),public.viver_widget_revoke() to authenticated;
grant execute on function public.viver_widget_read(text) to anon;
commit;
