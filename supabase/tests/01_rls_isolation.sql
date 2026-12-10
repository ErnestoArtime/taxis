-- For a freshly bootstrapped disposable database ONLY. No production or demo seed.
-- This is a self-contained transaction with invented identities; assertions enabled.
BEGIN;
SET LOCAL plpgsql.check_asserts = on;
DO $$ BEGIN
  IF current_database() <> 'taxi_acceptance' THEN
    RAISE EXCEPTION 'This suite only runs on a temporary taxi_acceptance database';
  END IF;
END $$;
INSERT INTO auth.users(id) SELECT ('10000000-0000-4000-a000-00000000000' || n)::uuid FROM generate_series(1,7) n;
INSERT INTO public.tenants(id,slug,name) VALUES
 ('20000000-0000-4000-a000-000000000001','qa-a','QA A'),
 ('20000000-0000-4000-a000-000000000002','qa-b','QA B');
INSERT INTO public.profiles(id, tenant_id, role, display_name)
 SELECT ('10000000-0000-4000-a000-00000000000' || n)::uuid,
        ('20000000-0000-4000-a000-00000000000' || CASE WHEN n <= 3 THEN 1 ELSE 2 END)::uuid,
        (ARRAY['customer','tenant_admin','driver'])[(n-1)%3+1]::public.user_role,
        'Fixture ' || n FROM generate_series(1,6) n;
INSERT INTO public.tenant_plans(id,name,slug) VALUES ('40000000-0000-4000-a000-000000000001','Fixture','fixture');
INSERT INTO public.tenant_subscriptions(tenant_id,plan_id,current_period_start,current_period_end)
 SELECT id,'40000000-0000-4000-a000-000000000001',current_date,current_date+30 FROM public.tenants;
INSERT INTO public.drivers(id,tenant_id,profile_id,status)
 SELECT ('30000000-0000-4000-a000-00000000000' || n)::uuid,
        ('20000000-0000-4000-a000-00000000000' || n)::uuid,
        ('10000000-0000-4000-a000-00000000000' || n*3)::uuid,'active'
 FROM generate_series(1,2) n;
INSERT INTO public.vehicles(tenant_id,driver_id,plate) SELECT tenant_id,id,'QA-'||right(id::text,1) FROM public.drivers;
INSERT INTO public.driver_presence(tenant_id,driver_id,is_online) SELECT tenant_id,id,true FROM public.drivers;
CREATE FUNCTION pg_temp.sign_in(n int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE uid text := '10000000-0000-4000-a000-00000000000' || n;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',uid,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
END $$;
CREATE TABLE public.qa_default_acl_probe(id int);
DO $$ BEGIN
 ASSERT NOT EXISTS (
   SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   CROSS JOIN (VALUES ('anon'::name),('authenticated'::name)) role_name(name)
   WHERE n.nspname='public' AND c.relkind IN ('r','p') AND
    (has_table_privilege(role_name.name,c.oid,'TRUNCATE') OR has_table_privilege(role_name.name,c.oid,'TRIGGER')
      OR has_table_privilege(role_name.name,c.oid,'REFERENCES') OR has_table_privilege(role_name.name,c.oid,'MAINTAIN'))
 ), 'Public API roles must not have table-maintenance grants';
END $$;
SET LOCAL ROLE authenticated;
DO $$
DECLARE registered public.profiles; rejected boolean := false; tenant uuid; customer uuid; ride public.ride_requests; retry public.ride_requests; key uuid; n int;
BEGIN
 PERFORM pg_temp.sign_in(7);
 BEGIN
   PERFORM public.register_customer_for_tenant('missing-fixture','Fixture',null);
 EXCEPTION WHEN SQLSTATE 'P0001' THEN
   IF SQLERRM <> 'agency_subscription_inactive' THEN RAISE; END IF;
   rejected := true;
 END;
 ASSERT rejected,'An unknown agency must not register a customer';
 registered := public.register_customer_for_tenant('qa-a','Fixture',null);
 ASSERT registered.tenant_id='20000000-0000-4000-a000-000000000001' AND registered.role='customer','Customer onboarding did not bind the agency';
 FOR n IN 1..2 LOOP
   tenant := ('20000000-0000-4000-a000-00000000000'||n)::uuid;
   customer := ('10000000-0000-4000-a000-00000000000'||(n*3-2))::uuid;
   key := ('50000000-0000-4000-a000-00000000000'||n)::uuid;
   PERFORM pg_temp.sign_in(n*3-2);
   ride := public.create_ride_request(p_tenant_id=>tenant,p_customer_id=>customer,
      p_pickup_address=>'Origen QA',p_dropoff_address=>'Destino QA',p_pickup_at=>now()+interval '1 day',p_request_key=>key);
   retry := public.create_ride_request(p_tenant_id=>tenant,p_customer_id=>customer,
      p_pickup_address=>'Origen QA',p_dropoff_address=>'Destino QA',p_pickup_at=>now()+interval '1 day',p_request_key=>key);
   ASSERT ride.id IS NOT NULL AND retry.id = ride.id, 'Same request must return the original ride';
 END LOOP;
 FOR n IN 1..6 LOOP
   PERFORM pg_temp.sign_in(n);
   tenant := ('20000000-0000-4000-a000-00000000000'|| CASE WHEN n<=3 THEN 1 ELSE 2 END)::uuid;
   ASSERT NOT EXISTS(SELECT FROM public.ride_requests WHERE tenant_id<>tenant),'Foreign agency rides must stay private';
   IF n NOT IN (3,6) THEN
     ASSERT (SELECT count(*)=1 FROM public.ride_requests WHERE tenant_id=tenant),'Passenger/operator must see own agency fixture';
   END IF;
 END LOOP;
 -- Real RPC and payload used by the operator dispatch screen.
 PERFORM pg_temp.sign_in(2);
 SELECT * INTO STRICT ride FROM public.ride_requests;
 retry := public.transition_ride_state(ride.id,'driver_assigned',null,'{"driver_id":"30000000-0000-4000-a000-000000000001"}');
 ASSERT retry.status='driver_assigned' AND retry.driver_id='30000000-0000-4000-a000-000000000001','Assignment was not persisted';
 retry := public.transition_ride_state(ride.id,'driver_assigned',null,'{"driver_id":"30000000-0000-4000-a000-000000000001"}');
 PERFORM pg_temp.sign_in(3);
 retry := public.transition_ride_state(ride.id,'arriving',null,'{}');
 ASSERT retry.status='arriving','Driver must be able to start an assigned pickup';
 PERFORM pg_temp.sign_in(1);
 ASSERT (SELECT status='arriving' FROM public.ride_requests WHERE id=ride.id),'Passenger must see latest driver status';
 ASSERT NOT has_column_privilege(current_user,'public.profiles','role','UPDATE'),'Role is not a self-service profile field';
 ASSERT NOT has_column_privilege(current_user,'public.profiles','tenant_id','UPDATE'),'Agency is not a self-service profile field';
END $$;
RESET ROLE;
DO $$ BEGIN
 ASSERT (SELECT count(*)=2 FROM public.ride_requests),'Retries must not duplicate rides';
 ASSERT (SELECT count(*)=1 FROM public.ride_assignments),'Retrying dispatch must not duplicate an assignment';
END $$;
ROLLBACK;
