\set ON_ERROR_STOP on
-- Dedicated, disposable CI database. No production credentials or data.
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
\ir ../migrations/20261129052200_ios_widgets.sql
do $$begin
 assert not has_schema_privilege('anon','viver_widgets','USAGE');
 assert not has_table_privilege('authenticated','viver_widgets.connections','SELECT');
 assert not has_function_privilege('anon','public.viver_widget_pair(text,jsonb,bigint)','EXECUTE');
 assert not has_function_privilege('anon','public.viver_widget_publish(jsonb,bigint)','EXECUTE');
 assert not has_function_privilege('anon','public.viver_widget_revoke()','EXECUTE');
end$$;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$begin
 assert public.viver_widget_pair(encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex'),'{"patrimonio":{"net":125000}}',1);
 assert public.viver_widget_status();
 assert public.viver_widget_publish('{"patrimonio":{"net":125100}}',2);
 assert not public.viver_widget_publish('{"patrimonio":{"net":1}}',1);
end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$begin
 assert not public.viver_widget_status();
 assert not public.viver_widget_publish('{"patrimonio":{"net":1}}',3);
 assert public.viver_widget_revoke();
end$$;
reset role;
set role anon;
do $$begin
 assert public.viver_widget_read(repeat('a',64))->'snapshot'->'patrimonio'->>'net'='125100';
 assert public.viver_widget_read(repeat('b',64)) is null;
 assert public.viver_widget_read('bad') is null;
end$$;
reset role;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$begin assert public.viver_widget_revoke(); end$$;
reset role;
set role anon;
do $$begin assert public.viver_widget_read(repeat('a',64)) is null; end$$;
reset role;
\ir ../rollback/20261129052200_ios_widgets.down.sql
