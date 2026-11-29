begin;
drop function if exists public.viver_widget_read(text);
drop function if exists public.viver_widget_revoke();
drop function if exists public.viver_widget_status();
drop function if exists public.viver_widget_publish(jsonb,bigint);
drop function if exists public.viver_widget_pair(text,jsonb,bigint);
drop table if exists viver_widgets.connections;
drop schema if exists viver_widgets;
commit;
