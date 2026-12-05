-- Control de integridad financiera del servidor. SOLO LECTURA: no modifica nada ni lee valores personales (solo recuentos).
-- Uso: ejecutar en el editor SQL de Supabase o con psql. Resultado esperado: n = 0 en cada fila (excepto «usuarios»).
select 'importes_con_mas_de_2_decimales' as control, count(*) as n from public.finance_values
 where kind='number' and scale(number_value)>2
   and path ~* '/(amount|balance|principal|interest|fee|insurance|limit\w*|value|total|net|gross|afp|sfs|isr|sourceAmount|targetAmount|paymentTax|paymentFee|transferFee|advanceFee|opening\w*|initial\w*)$'
union all select 'valores_sin_registro', count(*) from public.finance_values v
 where not exists (select 1 from public.finance_items i where i.user_id=v.user_id and i.collection=v.collection and i.record_id=v.record_id)
union all select 'registros_sin_valores', count(*) from public.finance_items i
 where not exists (select 1 from public.finance_values v where v.user_id=i.user_id and v.collection=i.collection and v.record_id=i.record_id)
union all select 'estado_de_coleccion_posterior_a_la_revision', count(*) from public.finance_collection_state s
 join public.finance_revision r using(user_id) where s.revision>r.revision
union all select 'posiciones_duplicadas_en_coleccion', count(*) from (select 1 from public.finance_items where collection<>'settings' group by user_id,collection,position having count(*)>1) x
union all select 'importes_fuera_de_rango_1e13', count(*) from public.finance_values where kind='number' and abs(number_value)>1e13
union all select 'tablas_publicas_sin_rls', count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind='r' and not c.relrowsecurity
union all select 'usuarios (informativo)', count(*) from public.finance_revision;
