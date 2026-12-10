-- Run only in CI's newly created PostgreSQL service (no application data).
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE TABLE public.fixture_acl(id integer);
GRANT ALL ON public.fixture_acl TO anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated;
\ir ../migrations/20261210060000_api_role_privileges.sql
CREATE TABLE public.fixture_future(id integer);
DO $$
DECLARE rel regclass; api name; priv text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['public.fixture_acl'::regclass,'public.fixture_future'::regclass] LOOP
  FOREACH api IN ARRAY ARRAY['anon'::name,'authenticated'::name] LOOP
   FOREACH priv IN ARRAY ARRAY['TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'] LOOP
    IF has_table_privilege(api,rel,priv) THEN RAISE EXCEPTION 'Unexpected table-maintenance privilege'; END IF;
   END LOOP;
   FOREACH priv IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
    IF NOT has_table_privilege(api,rel,priv) THEN RAISE EXCEPTION 'Row API privilege changed'; END IF;
   END LOOP;
  END LOOP;
 END LOOP;
END $$;
