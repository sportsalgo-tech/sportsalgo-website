-- Read-Only Verification Queries for 202612290001_admin_pwa_push.sql
-- Run in Supabase Dashboard -> SQL Editor before and after migration.

-- 1. Verify tables exist
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('admin_push_subscriptions', 'notification_events', 'notification_deliveries')
order by tablename;

-- 2. Verify grants (only service_role should have access)
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('admin_push_subscriptions', 'notification_events', 'notification_deliveries')
order by table_name, grantee, privilege_type;

-- 3. Verify booking trigger and claiming RPC exist
select event_object_table, trigger_name, event_manipulation
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table = 'bookings'
  and trigger_name = 'bookings_enqueue_notification';

select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('enqueue_booking_created_notification', 'claim_due_notification_events')
order by routine_name;
