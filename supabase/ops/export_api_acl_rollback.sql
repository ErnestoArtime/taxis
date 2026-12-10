-- Pipe unaligned, tuples-only output to a protected file BEFORE applying the
-- migration. Captures only privileges the migration can revoke, not any rows.
SELECT 'BEGIN;';
SELECT format('GRANT %s ON TABLE %I.%I TO %I%s;',a.privilege_type,n.nspname,c.relname,r.rolname,
  CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END)
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN LATERAL aclexplode(c.relacl) a JOIN pg_roles r ON r.oid=a.grantee
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')
 AND r.rolname IN ('anon','authenticated') AND a.privilege_type IN ('TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')
ORDER BY c.relname,r.rolname,a.privilege_type;
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I GRANT %s ON TABLES TO %I%s;',owner.rolname,n.nspname,
  a.privilege_type,r.rolname,CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END)
FROM pg_default_acl d JOIN pg_namespace n ON n.oid=d.defaclnamespace
JOIN pg_roles owner ON owner.oid=d.defaclrole
CROSS JOIN LATERAL aclexplode(d.defaclacl) a JOIN pg_roles r ON r.oid=a.grantee
WHERE n.nspname='public' AND d.defaclobjtype='r' AND owner.rolname='postgres'
 AND r.rolname IN ('anon','authenticated') AND a.privilege_type IN ('TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')
ORDER BY owner.rolname,r.rolname,a.privilege_type;
SELECT 'COMMIT;';
